/**
 * The chat's agent loop as a state machine with no platform code: McpChatWorker loads a chat's state, runs one
 * turn with runTurn() and persists what the hooks report. Tests drive it with a mocked Messages API.
 *
 * One turn: call the model; run the tool calls it asks for; send all their results back in one user message;
 * repeat until the model ends its turn. A call that can change the target waits for the user's decision: the turn
 * stops in `awaiting_approval`, and the worker runs the turn again once every call has been decided.
 *
 * Rules the API sets that this enforces:
 *   - every tool_use block gets exactly one tool_result, and all results for one assistant message go in ONE user
 *     message, in the order the calls were made;
 *   - assistant content is appended exactly as returned, never edited;
 *   - `pause_turn` is resumed by sending the history again, with no extra user message.
 */
import { runTool, type CallAudit, type RegisteredTool } from '../mcp/registry.ts'
import { validate } from '../schema.ts'
import {
    contextTokens,
    isChatApiError,
    toolUses,
    type ApiMessage,
    type ApiResponse,
    type ContentBlock,
    type ToolResultBlock,
} from './anthropic.ts'
import { needsApproval } from './tools.ts'

/**
 * auto: runs without asking (read-only tool, or settled without running); pending: waits for the user;
 * approved / rejected: the user decided; cancelled: the turn was cancelled or cut off before it ran.
 */
export const DECISIONS = ['auto', 'pending', 'approved', 'rejected', 'cancelled'] as const
export type Decision = (typeof DECISIONS)[number]

export interface CallResult {
    content: string
    isError: boolean
}

/** One tool_use block of an assistant message and what became of it. */
export interface ToolCall {
    id: string
    name: string
    input: unknown
    needsApproval: boolean
    decision: Decision
    /** Set once the call has run or has been settled without running. */
    result?: CallResult
}

/** A chat's history and where its last turn stopped, as the worker loads it. */
export interface TurnState {
    /** Every API message so far, in order. */
    messages: ApiMessage[]
    /** The calls of the last assistant message while its results haven't been sent; otherwise empty. */
    calls: ToolCall[]
    /** The last response stopped with pause_turn: send the history again as-is. */
    resume: boolean
    /** Prompt size of the last response, to stop before the context limit. */
    lastContextTokens: number
}

export interface TurnLimits {
    /** Model calls allowed in one turn. */
    maxModelCalls: number
    /** Stop when the last prompt was at least this many tokens. */
    maxContextTokens: number
    /** Longest tool result sent to the model, in characters. */
    maxToolResultChars: number
}

/** One tool run or declined, for the audit and transaction logs (same shape as the MCP dispatcher's CallRecord). */
export interface ToolRunRecord {
    id: string
    tool: string
    args: Record<string, unknown>
    isError: boolean
    audit: Omit<CallAudit, 'error_kind'> & { error_kind?: string }
}

export interface TurnHooks {
    /** The tools this chat serves (buildServer's tools for its target and profile). */
    tools: readonly RegisteredTool[]
    /** Sends the history to the Messages API. Throws a ChatApiError on failure. */
    callModel(messages: readonly ApiMessage[]): ApiResponse
    /** False once this run no longer owns the chat (cancelled, or another run took over): stop without writing. */
    owns(): boolean
    /** Null to go ahead, or why no more model calls may be made (e.g. the daily token cap). */
    budgetRefusal(): string | null
    saveAssistant(response: ApiResponse): void
    saveToolResults(content: ToolResultBlock[]): void
    /** Insert or update these calls (the UI shows them, the approval API decides them). */
    saveCalls(calls: readonly ToolCall[]): void
    /** After each call that ran or was declined: write its audit row and the target traffic it caused. */
    onToolRun(record: ToolRunRecord): void
    now?: () => number
}

export type TurnOutcome =
    | { state: 'idle'; reason: 'end_turn' | 'nothing_to_do'; notice?: undefined }
    | { state: 'idle'; reason: 'max_tokens' | 'refusal' | 'iteration_cap' | 'budget' | 'context_full' | 'stop_reason'; notice: string }
    | { state: 'awaiting_approval' }
    /** This run lost the chat (cancel or a newer run): leave the chat's state alone. */
    | { state: 'stopped' }
    | { state: 'error'; notice: string; retryable: boolean }

export const DECLINED = 'The user declined this change. Do not retry it unless they ask.'
export const NOT_RUN = 'Not run: the turn was cancelled before this call ran.'
export const CUT_OFF = 'Not run: the response was cut off before this call was complete.'

/** A tool result no longer than `max` characters, saying how much was cut. */
export function clip(text: string, max: number): string {
    if (text.length <= max) return text
    return `${text.slice(0, max)}\n…[truncated: ${text.length - max} more characters. Ask for fewer records or fields.]`
}

/** The calls for an assistant message's tool_use blocks. Unknown tools and invalid arguments fail without asking. */
export function classifyCalls(content: readonly ContentBlock[], tools: readonly RegisteredTool[]): ToolCall[] {
    return toolUses(content).map((use) => {
        const tool = tools.find((t) => t.name === use.name)
        const base = { id: use.id, name: use.name, input: use.input }
        if (!tool) return { ...base, needsApproval: false, decision: 'auto', result: { isError: true, content: `Unknown tool: ${use.name}` } }
        const approval = needsApproval(tool)
        const checked = validate(tool.inputSchema, use.input ?? {})
        if (checked.errors.length) {
            // Nothing to approve: the call can't run as written. The model sees why and can try again.
            return {
                ...base,
                needsApproval: approval,
                decision: 'auto',
                result: { isError: true, content: `Invalid arguments for ${use.name}: ${checked.errors.join('; ')}` },
            }
        }
        return { ...base, needsApproval: approval, decision: approval ? 'pending' : 'auto' }
    })
}

const resultBlock = (call: ToolCall): ToolResultBlock => {
    const r = call.result ?? { isError: true, content: NOT_RUN }
    return r.isError ? { type: 'tool_result', tool_use_id: call.id, content: r.content, is_error: true } : { type: 'tool_result', tool_use_id: call.id, content: r.content }
}

const asArgs = (input: unknown): Record<string, unknown> => (input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {})

/**
 * The content of a new user message: results for any calls still open (a cancelled or cut-off turn), then the
 * user's text. Calls still waiting are settled as cancelled; save the returned calls.
 */
export function userTurn(open: readonly ToolCall[], text: string): { content: ContentBlock[]; calls: ToolCall[] } {
    const calls = open.map((c) => (c.result ? c : { ...c, decision: c.decision === 'pending' ? ('cancelled' as const) : c.decision, result: { isError: true, content: NOT_RUN } }))
    return { content: [...calls.map(resultBlock), { type: 'text', text }], calls }
}

/** Runs the calls that may run, settles declined ones, and reports each for the audit log. */
function settleCalls(calls: ToolCall[], hooks: TurnHooks, limits: TurnLimits): 'done' | 'waiting' | 'stopped' {
    for (const call of calls) {
        if (call.result) continue
        if (call.decision === 'pending') continue
        if (call.decision === 'rejected' || call.decision === 'cancelled') {
            call.result = { isError: true, content: call.decision === 'rejected' ? DECLINED : NOT_RUN }
            if (call.decision === 'rejected') {
                hooks.onToolRun({ id: call.id, tool: call.name, args: asArgs(call.input), isError: true, audit: { ms: 0, error_kind: 'declined' } })
            }
            hooks.saveCalls([call])
            continue
        }
        if (!hooks.owns()) return 'stopped'
        const tool = hooks.tools.find((t) => t.name === call.name)
        if (!tool) {
            call.result = { isError: true, content: `Unknown tool: ${call.name}` }
        } else {
            const { result, audit } = runTool(tool, call.input, hooks.now)
            const text = result.content.map((c) => c.text).join('\n')
            call.result = { isError: Boolean(result.isError), content: clip(text, limits.maxToolResultChars) }
            hooks.onToolRun({ id: call.id, tool: call.name, args: asArgs(call.input), isError: Boolean(result.isError), audit })
        }
        hooks.saveCalls([call])
    }
    return calls.every((c) => c.result) ? 'done' : 'waiting'
}

/** Runs the chat until the model ends its turn, a call needs the user, or a limit is reached. */
export function runTurn(state: TurnState, hooks: TurnHooks, limits: TurnLimits): TurnOutcome {
    let modelCalls = 0
    for (;;) {
        if (!hooks.owns()) return { state: 'stopped' }

        if (state.calls.length) {
            const settled = settleCalls(state.calls, hooks, limits)
            if (settled === 'stopped') return { state: 'stopped' }
            if (settled === 'waiting') return { state: 'awaiting_approval' }
            const results = state.calls.map(resultBlock)
            state.messages.push({ role: 'user', content: results })
            hooks.saveToolResults(results)
            state.calls = []
        }

        const last = state.messages[state.messages.length - 1]
        if (!last || (last.role === 'assistant' && !state.resume)) return { state: 'idle', reason: 'nothing_to_do' }

        if (state.lastContextTokens >= limits.maxContextTokens) {
            return { state: 'idle', reason: 'context_full', notice: 'This chat has grown too long to continue. Start a new chat.' }
        }
        if (modelCalls >= limits.maxModelCalls) {
            return {
                state: 'idle',
                reason: 'iteration_cap',
                notice: `Stopped after ${modelCalls} model calls in one turn. Send a message to continue.`,
            }
        }
        const refusal = hooks.budgetRefusal()
        if (refusal) return { state: 'idle', reason: 'budget', notice: refusal }

        let response: ApiResponse
        try {
            response = callWithOneRetry(hooks, state.messages)
        } catch (err) {
            if (!isChatApiError(err)) throw err
            return { state: 'error', notice: err.message, retryable: err.retryable }
        }
        modelCalls++
        // Cancelled (or superseded by a newer run) while the model was answering: drop the answer, so a message the
        // user sent in the meantime isn't followed by a reply to the old history.
        if (!hooks.owns()) return { state: 'stopped' }

        state.messages.push({ role: 'assistant', content: response.content })
        state.resume = response.stop_reason === 'pause_turn'
        state.lastContextTokens = contextTokens(response.usage)
        hooks.saveAssistant(response)

        // Record the calls straight away, so a turn cancelled from here on can still answer them later.
        const calls = classifyCalls(response.content, hooks.tools)
        switch (response.stop_reason) {
            case 'tool_use':
                state.calls = calls
                hooks.saveCalls(calls)
                continue
            case 'pause_turn':
                continue
            case 'end_turn':
            case 'stop_sequence':
                return { state: 'idle', reason: 'end_turn' }
        }

        // Any other stop ends the turn; tool calls it left behind are answered as not run.
        if (calls.length) {
            state.calls = calls.map((c) => ({ ...c, decision: 'cancelled' as const, result: { isError: true, content: CUT_OFF } }))
            hooks.saveCalls(state.calls)
        }
        switch (response.stop_reason) {
            case 'max_tokens':
                return { state: 'idle', reason: 'max_tokens', notice: 'The answer was cut off because it reached the length limit. Ask for a shorter answer or continue.' }
            case 'refusal': {
                const d = response.stop_details
                const why = d?.explanation ? ` ${d.explanation}` : ''
                return { state: 'idle', reason: 'refusal', notice: `The model declined this request${d?.category ? ` (${d.category})` : ''}.${why}` }
            }
            case 'model_context_window_exceeded':
                return { state: 'idle', reason: 'context_full', notice: 'This chat has reached the model context limit. Start a new chat.' }
            default:
                return { state: 'idle', reason: 'stop_reason', notice: `The model stopped unexpectedly (${response.stop_reason || 'no stop reason'}).` }
        }
    }
}

/** RESTMessageV2 can't wait between attempts, so a retryable failure is retried once, straight away. */
function callWithOneRetry(hooks: TurnHooks, messages: readonly ApiMessage[]): ApiResponse {
    try {
        return hooks.callModel(messages)
    } catch (err) {
        if (!isChatApiError(err) || !err.retryable || err.chatApiKind === 'rate_limit') throw err
        return hooks.callModel(messages)
    }
}
