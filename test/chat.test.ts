import { describe, expect, test } from 'bun:test'
import {
    billedTokens,
    buildRequest,
    chatApiError,
    contextTokens,
    parseResponse,
    requestHeaders,
    type ApiMessage,
    type ApiResponse,
    type ContentBlock,
    type ToolResultBlock,
} from '../src/server/chat/anthropic.ts'
import { CUT_OFF, DECLINED, NOT_RUN, clip, runTurn, userTurn, type ToolCall, type ToolRunRecord, type TurnHooks, type TurnState } from '../src/server/chat/loop.ts'
import { apiTools, fingerprint, needsApproval, setupFingerprint, systemPrompt } from '../src/server/chat/tools.ts'
import { chatProfileRefusal, messageParts, parseDecision, parseNewChat, parseUserText, targetChoice, titleFrom } from '../src/server/chat/view.ts'
import { jsonBody } from '../src/server/outbound.ts'
import { parseTarget, resolveTarget } from '../src/server/config.ts'
import type { RegisteredTool } from '../src/server/mcp/registry.ts'
import { buildServer } from '../src/server/mcp/server.ts'
import { PROFILE_NAMES } from '../src/server/profiles.ts'
import { obj, str } from '../src/server/schema.ts'
import type { SnClient } from '../src/server/types.ts'
import { baseRow } from './mock-servicenow.ts'

// ---------------------------------------------------------------------------
// Fixtures

const readTool: RegisteredTool = {
    name: 'sn_read',
    title: 'Read',
    description: 'Reads a record',
    inputSchema: obj({ number: str({ pattern: '^[A-Za-z]+\\d+$', $message: 'must look like INC0010001', $upper: true }) }, ['number']),
    annotations: { readOnlyHint: true },
    handler: (args: { number: string }) => ({ number: args.number, state: 'New' }),
}

const writes: unknown[] = []
const writeTool: RegisteredTool = {
    name: 'sn_write',
    title: 'Write',
    description: 'Updates a record',
    inputSchema: obj({ number: str(), state: str() }, ['number', 'state']),
    annotations: { readOnlyHint: false, destructiveHint: true },
    handler: (args: unknown, call) => {
        writes.push(args)
        call.audit({ sys_id: 'rec1', fields: ['state'] })
        return { ok: true }
    },
}

const failingTool: RegisteredTool = {
    name: 'sn_fail',
    title: 'Fail',
    description: 'Always fails',
    inputSchema: obj({}),
    annotations: { readOnlyHint: true },
    handler: () => {
        throw new Error('boom')
    },
}

const tools = [readTool, writeTool, failingTool]
const usage = { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 10, cache_read_input_tokens: 1000 }

let ids = 0
function reply(stop_reason: string, content: ContentBlock[], extra: Partial<ApiResponse> = {}): ApiResponse {
    return { id: `msg_${++ids}`, model: 'claude-opus-5-5', content, stop_reason, stop_details: null, usage, ...extra }
}
const text = (t: string): ContentBlock => ({ type: 'text', text: t })
const use = (id: string, name: string, input: unknown): ContentBlock => ({ type: 'tool_use', id, name, input })
const thinking: ContentBlock = { type: 'thinking', thinking: '', signature: 'sig-abc' }

/** A scripted model plus hooks that record everything the loop persists. */
function harness(script: Array<ApiResponse | Error>, opts: { owns?: () => boolean; budget?: () => string | null } = {}) {
    const sent: ApiMessage[][] = []
    const saved = { assistant: [] as ApiResponse[], results: [] as ToolResultBlock[][], calls: [] as ToolCall[], runs: [] as ToolRunRecord[] }
    const hooks: TurnHooks = {
        tools,
        callModel: (messages) => {
            sent.push(JSON.parse(JSON.stringify(messages)))
            const next = script.shift()
            if (!next) throw new Error('model called more often than scripted')
            if (next instanceof Error) throw next
            return next
        },
        owns: opts.owns ?? (() => true),
        budgetRefusal: opts.budget ?? (() => null),
        saveAssistant: (r) => saved.assistant.push(r),
        saveToolResults: (c) => saved.results.push(c),
        saveCalls: (calls) => {
            for (const c of calls) {
                const i = saved.calls.findIndex((s) => s.id === c.id)
                if (i >= 0) saved.calls[i] = { ...c }
                else saved.calls.push({ ...c })
            }
        },
        onToolRun: (r) => saved.runs.push(r),
        now: () => 0,
    }
    return { hooks, sent, saved }
}

const limits = { maxModelCalls: 25, maxContextTokens: 400000, maxToolResultChars: 100000 }
const fresh = (text: string): TurnState => ({ messages: [{ role: 'user', content: [{ type: 'text', text }] }], calls: [], resume: false, lastContextTokens: 0 })

// ---------------------------------------------------------------------------

describe('Messages API request and response', () => {
    test('the request has the fixed shape: no thinking field, effort, top-level cache control, default fallbacks', () => {
        const body = buildRequest({ model: 'claude-opus-5-5', effort: 'medium', maxTokens: 16000, system: 'S', tools: [], messages: [] })
        expect(Object.keys(body)).toEqual(['model', 'max_tokens', 'system', 'tools', 'messages', 'output_config', 'cache_control', 'fallbacks'])
        expect(body).not.toHaveProperty('thinking')
        expect(body).not.toHaveProperty('tool_choice')
        expect(body.output_config).toEqual({ effort: 'medium' })
        expect(body.cache_control).toEqual({ type: 'ephemeral' })
        expect(body.fallbacks).toBe('default')
        expect(requestHeaders()['anthropic-beta']).toBe('server-side-fallback-2026-07-01')
        expect(requestHeaders()).not.toHaveProperty('x-api-key')
    })

    test('${…} in history survives jsonBody, which RESTMessageV2 would otherwise strip', () => {
        const body = buildRequest({
            model: 'm',
            effort: 'low',
            maxTokens: 1,
            system: 's',
            tools: [],
            messages: [{ role: 'user', content: 'template ${Chess} and ${data.x}' }],
        })
        const wire = jsonBody(body)
        expect(wire).not.toContain('${')
        expect(JSON.parse(wire).messages[0].content).toBe('template ${Chess} and ${data.x}')
    })

    test('a 200 message parses, keeping every content block', () => {
        const r = parseResponse(
            200,
            JSON.stringify({ id: 'msg_1', type: 'message', model: 'claude-opus-5-5', content: [thinking, text('hi')], stop_reason: 'end_turn', usage }),
        )
        expect(r.content).toEqual([thinking, text('hi')])
        expect(r.stop_reason).toBe('end_turn')
        expect(billedTokens(r.usage)).toBe(130)
        expect(contextTokens(r.usage)).toBe(1110)
    })

    test('errors map to kinds, with the API message and a hint', () => {
        const err = (status: number, body = '') => {
            try {
                parseResponse(status, body)
            } catch (e) {
                return e as ReturnType<typeof chatApiError>
            }
            throw new Error('no error')
        }
        const auth = err(401, JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }))
        expect(auth.chatApiKind).toBe('auth')
        expect(auth.retryable).toBe(false)
        expect(auth.message).toContain('invalid x-api-key')
        expect(auth.message).toContain('chat credential')
        expect(err(429).chatApiKind).toBe('rate_limit')
        expect(err(529).retryable).toBe(true)
        expect(err(400, '{"error":{"message":"bad"}}').chatApiKind).toBe('invalid_request')
        expect(err(500).chatApiKind).toBe('api_error')
        expect(err(200, '{"type":"error"}').chatApiKind).toBe('api_error')
    })
})

describe('chat tools', () => {
    test('read-only tools run without asking; everything else needs approval', () => {
        expect(needsApproval(readTool)).toBe(false)
        expect(needsApproval(writeTool)).toBe(true)
        expect(needsApproval({ annotations: {} })).toBe(true)
    })

    test('every tool of every profile has a schema of standard JSON Schema keywords only', () => {
        const allowed = new Set([
            'type', 'description', 'enum', 'pattern', 'minLength', 'maxLength', 'minimum', 'maximum', 'items', 'minItems',
            'maxItems', 'properties', 'required', 'additionalProperties', 'propertyNames', 'minProperties', 'anyOf', 'default',
        ])
        const walk = (schema: unknown, path: string) => {
            if (!schema || typeof schema !== 'object') return
            for (const [k, v] of Object.entries(schema)) {
                expect(allowed.has(k) ? k : `${path}.${k}`).toBe(k)
                if (k === 'properties') for (const [n, p] of Object.entries(v as object)) walk(p, `${path}.${n}`)
                else if (k === 'items' || k === 'propertyNames' || k === 'additionalProperties') walk(v, `${path}.${k}`)
                else if (k === 'anyOf') (v as unknown[]).forEach((a, i) => walk(a, `${path}.anyOf[${i}]`))
            }
        }
        const target = parseTarget({ ...baseRow, read_only: false, writable_tables: 'incident', write_tools: 'generic,comments,approvals,development' })
        const offline = (() => {
            throw new Error('offline')
        }) as SnClient
        let count = 0
        for (const profile of PROFILE_NAMES) {
            for (const t of apiTools(buildServer(offline, target.config, profile).tools)) {
                expect(t.name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/)
                expect(t.description.length).toBeGreaterThan(0)
                walk(t.input_schema, t.name)
                count++
            }
        }
        expect(count).toBeGreaterThan(30)
    })

    test('the system prompt is stable and says what the target is', () => {
        const target = { name: 'prod1', environment: 'production', baseUrl: 'https://prod1.service-now.com', readOnly: false }
        const a = systemPrompt('Profile rules.', target, 'itsm')
        expect(a).toBe(systemPrompt('Profile rules.', target, 'itsm'))
        expect(a.startsWith('Profile rules.')).toBe(true)
        expect(a).toContain('PRODUCTION')
        expect(a).toContain('paused until the user approves')
        expect(systemPrompt('x', { ...target, readOnly: true }, 'itsm')).toContain('read-only')
        expect(setupFingerprint(a, [])).not.toBe(setupFingerprint(a, apiTools([readTool])))
        expect(fingerprint('abc')).toMatch(/^[0-9a-f]{8}$/)
    })
})

describe('runTurn', () => {
    test('read tool → result → end_turn: one user message with the result, assistant content kept verbatim', () => {
        const { hooks, sent, saved } = harness([
            reply('tool_use', [thinking, text('Looking.'), use('tu1', 'sn_read', { number: 'inc0001' })]),
            reply('end_turn', [text('It is New.')]),
        ])
        const state = fresh('status of INC0001?')
        const out = runTurn(state, hooks, limits)
        expect(out).toEqual({ state: 'idle', reason: 'end_turn' })
        expect(sent).toHaveLength(2)
        // The second request replays the first answer unchanged (thinking included), then the result.
        expect(sent[1]![1]).toEqual({ role: 'assistant', content: [thinking, text('Looking.'), use('tu1', 'sn_read', { number: 'inc0001' })] })
        expect(sent[1]![2]).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu1', content: '{"number":"INC0001","state":"New"}' }] })
        expect(saved.runs).toHaveLength(1)
        expect(saved.runs[0]!.tool).toBe('sn_read')
        expect(saved.calls[0]!.decision).toBe('auto')
        expect(state.messages).toHaveLength(4)
    })

    test('parallel calls get all their results in ONE user message, in call order; failures are is_error', () => {
        const { hooks, sent } = harness([
            reply('tool_use', [use('a', 'sn_fail', {}), use('b', 'sn_read', { number: 'INC1' }), use('c', 'nope', {}), use('d', 'sn_read', { number: 'bad' })]),
            reply('end_turn', [text('done')]),
        ])
        runTurn(fresh('go'), hooks, limits)
        const results = sent[1]![2]!.content as ToolResultBlock[]
        expect(results.map((r) => r.tool_use_id)).toEqual(['a', 'b', 'c', 'd'])
        expect(results.map((r) => Boolean(r.is_error))).toEqual([true, false, true, true])
        expect(results[0]!.content).toContain('boom')
        expect(results[2]!.content).toBe('Unknown tool: nope')
        expect(results[3]!.content).toContain('must look like INC0010001')
    })

    test('a write pauses for approval; reads in the same message run first; approve resumes with all results', () => {
        writes.length = 0
        const { hooks, saved, sent } = harness([
            reply('tool_use', [use('r', 'sn_read', { number: 'INC1' }), use('w', 'sn_write', { number: 'INC1', state: '2' })]),
            reply('end_turn', [text('Updated.')]),
        ])
        const state = fresh('set INC1 to in progress')
        expect(runTurn(state, hooks, limits)).toEqual({ state: 'awaiting_approval' })
        expect(writes).toHaveLength(0)
        expect(saved.runs.map((r) => r.tool)).toEqual(['sn_read'])
        expect(saved.calls.find((c) => c.id === 'w')!.decision).toBe('pending')
        expect(saved.results).toHaveLength(0)

        // The worker reloads the state and the user's decision, then runs the turn again.
        const reloaded: TurnState = { ...state, calls: saved.calls.map((c) => (c.id === 'w' ? { ...c, decision: 'approved' } : c)) }
        expect(runTurn(reloaded, hooks, limits)).toEqual({ state: 'idle', reason: 'end_turn' })
        expect(writes).toEqual([{ number: 'INC1', state: '2' }])
        expect(saved.runs.map((r) => r.tool)).toEqual(['sn_read', 'sn_write'])
        expect(saved.runs[1]!.audit.fields).toEqual(['state'])
        expect(sent).toHaveLength(2)
        expect((sent[1]![2]!.content as ToolResultBlock[]).map((r) => r.tool_use_id)).toEqual(['r', 'w'])
    })

    test('a rejected write becomes an is_error result the model sees, and is audited as declined', () => {
        writes.length = 0
        const { hooks, saved, sent } = harness([reply('tool_use', [use('w', 'sn_write', { number: 'INC1', state: '7' })]), reply('end_turn', [text('OK, left it.')])])
        const state = fresh('close INC1')
        runTurn(state, hooks, limits)
        const out = runTurn({ ...state, calls: [{ ...saved.calls[0]!, decision: 'rejected' }] }, hooks, limits)
        expect(out.state).toBe('idle')
        expect(writes).toHaveLength(0)
        expect(sent[1]![2]!.content).toEqual([{ type: 'tool_result', tool_use_id: 'w', content: DECLINED, is_error: true }])
        expect(saved.runs).toEqual([{ id: 'w', tool: 'sn_write', args: { number: 'INC1', state: '7' }, isError: true, audit: { ms: 0, error_kind: 'declined' } }])
    })

    test('a write with invalid arguments fails straight away instead of asking for approval', () => {
        const { hooks, sent } = harness([reply('tool_use', [use('w', 'sn_write', { number: 'INC1' })]), reply('end_turn', [text('oops')])])
        expect(runTurn(fresh('x'), hooks, limits).state).toBe('idle')
        expect((sent[1]![2]!.content as ToolResultBlock[])[0]!.content).toContain('"state" is required')
    })

    test('pause_turn sends the history again with no extra user message', () => {
        const { hooks, sent } = harness([reply('pause_turn', [text('partial')]), reply('end_turn', [text('rest')])])
        expect(runTurn(fresh('x'), hooks, limits).state).toBe('idle')
        expect(sent[1]).toHaveLength(2)
        expect(sent[1]![1]!.role).toBe('assistant')
    })

    test('the iteration cap stops a turn that keeps calling tools', () => {
        const script = Array.from({ length: 3 }, (_, i) => reply('tool_use', [use(`t${i}`, 'sn_read', { number: 'INC1' })]))
        const { hooks, sent } = harness(script)
        const out = runTurn(fresh('loop'), hooks, { ...limits, maxModelCalls: 3 })
        expect(out).toMatchObject({ state: 'idle', reason: 'iteration_cap' })
        expect(sent).toHaveLength(3)
    })

    test('refusal ends the turn with a notice naming the category', () => {
        const { hooks } = harness([reply('refusal', [], { stop_details: { category: 'cyber', explanation: 'Not allowed.' } })])
        const out = runTurn(fresh('x'), hooks, limits)
        expect(out).toMatchObject({ state: 'idle', reason: 'refusal' })
        if (out.state === 'idle') expect(out.notice).toContain('cyber')
    })

    test('max_tokens with a tool call answers the call as not run on the next message', () => {
        const { hooks, saved } = harness([reply('max_tokens', [use('w', 'sn_write', { number: 'INC1' })])])
        const state = fresh('x')
        expect(runTurn(state, hooks, limits)).toMatchObject({ state: 'idle', reason: 'max_tokens' })
        expect(saved.calls[0]!.result!.content).toBe(CUT_OFF)
        const next = userTurn(state.calls, 'continue')
        expect(next.content).toEqual([{ type: 'tool_result', tool_use_id: 'w', content: CUT_OFF, is_error: true }, { type: 'text', text: 'continue' }])
    })

    test('a retryable API error is retried once; a second failure ends in error; rate limits are not retried', () => {
        const overloaded = () => chatApiError('overloaded', 529, 'overloaded')
        const ok = harness([overloaded(), reply('end_turn', [text('hi')])])
        expect(runTurn(fresh('x'), ok.hooks, limits).state).toBe('idle')

        const twice = harness([overloaded(), overloaded()])
        expect(runTurn(fresh('x'), twice.hooks, limits)).toEqual({ state: 'error', notice: 'overloaded', retryable: true })

        const limited = harness([chatApiError('rate_limit', 429, 'slow down'), reply('end_turn', [])])
        expect(runTurn(fresh('x'), limited.hooks, limits)).toMatchObject({ state: 'error', retryable: true })
        expect(limited.sent).toHaveLength(1)
    })

    test('losing ownership (cancel) during a model call drops the answer and stops', () => {
        let owned = true
        const { hooks, sent, saved } = harness([reply('tool_use', [use('r', 'sn_read', { number: 'INC1' })])], { owns: () => owned })
        const call = hooks.callModel
        hooks.callModel = (m) => {
            owned = false
            return call(m)
        }
        expect(runTurn(fresh('x'), hooks, limits)).toEqual({ state: 'stopped' })
        expect(sent).toHaveLength(1)
        expect(saved.assistant).toHaveLength(0)
        expect(saved.calls).toHaveLength(0)
    })

    test('losing ownership after the answer is saved stops before running its tools', () => {
        let owned = true
        const { hooks, saved } = harness([reply('tool_use', [use('r', 'sn_read', { number: 'INC1' })])], { owns: () => owned })
        hooks.saveCalls = (calls) => {
            saved.calls.push(...calls)
            owned = false
        }
        expect(runTurn(fresh('x'), hooks, limits)).toEqual({ state: 'stopped' })
        expect(saved.runs).toHaveLength(0)
        // The call was recorded, so the next message can answer it.
        expect(saved.calls).toHaveLength(1)
    })

    test('the budget and context limits stop before calling the model', () => {
        const budget = harness([], { budget: () => 'Daily cap reached.' })
        expect(runTurn(fresh('x'), budget.hooks, limits)).toEqual({ state: 'idle', reason: 'budget', notice: 'Daily cap reached.' })
        const full = harness([])
        expect(runTurn({ ...fresh('x'), lastContextTokens: 500000 }, full.hooks, limits)).toMatchObject({ reason: 'context_full' })
    })

    test('nothing to do when the last message is a finished assistant turn', () => {
        const { hooks, sent } = harness([])
        const state: TurnState = { messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: [text('y')] }], calls: [], resume: false, lastContextTokens: 0 }
        expect(runTurn(state, hooks, limits)).toEqual({ state: 'idle', reason: 'nothing_to_do' })
        expect(sent).toHaveLength(0)
    })

    test('userTurn answers calls left open by a cancel before the new text', () => {
        const open: ToolCall[] = [
            { id: 'r', name: 'sn_read', input: {}, needsApproval: false, decision: 'auto', result: { content: 'data', isError: false } },
            { id: 'w', name: 'sn_write', input: {}, needsApproval: true, decision: 'pending' },
        ]
        const { content, calls } = userTurn(open, 'never mind')
        expect(content).toEqual([
            { type: 'tool_result', tool_use_id: 'r', content: 'data' },
            { type: 'tool_result', tool_use_id: 'w', content: NOT_RUN, is_error: true },
            { type: 'text', text: 'never mind' },
        ])
        expect(calls[1]!.decision).toBe('cancelled')
        expect(userTurn([], 'hi').content).toEqual([{ type: 'text', text: 'hi' }])
    })

    test('long tool results are clipped with a note', () => {
        expect(clip('abcdef', 10)).toBe('abcdef')
        expect(clip('abcdefghij', 4)).toBe('abcd\n…[truncated: 6 more characters. Ask for fewer records or fields.]')
    })
})

describe('chat API views', () => {
    test('request checks', () => {
        expect(parseNewChat({ target: ' Dev1 ', profile: 'ITSM' })).toEqual({ value: { target: 'dev1', profile: 'itsm' } })
        expect(parseNewChat('x').error).toBeDefined()
        expect(parseUserText({ text: '  hi ' })).toEqual({ value: 'hi' })
        expect(parseUserText({ text: 'x'.repeat(20001) }).error).toContain('longer')
        expect(parseDecision({ decision: 'approve' })).toEqual({ value: 'approved' })
        expect(parseDecision({ decision: 'maybe' }).error).toBeDefined()
        expect(titleFrom('\n  Find P1 incidents for the network team please, all of them from last week\nmore')).toBe(
            'Find P1 incidents for the network team please, all of the…',
        )
    })

    test('message parts hide thinking and tool results, keep tool_use markers and fallback notes', () => {
        expect(
            messageParts('assistant', [
                thinking,
                { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-opus-4-8' } },
                text('Answer'),
                use('t1', 'sn_query', {}),
            ]),
        ).toEqual([
            { type: 'note', text: 'Answered by claude-opus-4-8.' },
            { type: 'text', text: 'Answer' },
            { type: 'tool_use', id: 't1', name: 'sn_query' },
        ])
        expect(messageParts('user', [{ type: 'tool_result', tool_use_id: 't1', content: 'x' }, text('hi')])).toEqual([{ type: 'text', text: 'hi' }])
        expect(messageParts('notice', 'Cancelled.')).toEqual([{ type: 'text', text: 'Cancelled.' }])
    })

    test('target choices say which profiles can write; dev is never offered on production', () => {
        const writable = parseTarget({ ...baseRow, read_only: false, writable_tables: 'incident', write_tools: 'generic,comments' })
        const choice = targetChoice(writable)
        expect(choice.profiles.find((p) => p.name === 'itsm')!.writes).toBe(true)
        expect(choice.profiles.find((p) => p.name === 'cmdb')!.writes).toBe(false)
        expect(targetChoice(parseTarget(baseRow)).profiles.every((p) => !p.writes)).toBe(true)

        const prod = parseTarget({ ...baseRow, environment: 'production' })
        expect(targetChoice(prod).profiles.map((p) => p.name)).not.toContain('dev')
        expect(targetChoice(prod).production).toBe(true)
        expect(chatProfileRefusal(prod, 'dev')).toMatch(/never served on a production target/)
        expect(chatProfileRefusal(parseTarget({ ...baseRow, profiles: 'itsm' }), 'csm')).toMatch(/does not serve/)
    })

    test('resolveTarget applies the endpoint rules', () => {
        const load = (fields = {}) => (name: string) => (name === 'dev1' ? { ...baseRow, ...fields } : null)
        expect(resolveTarget('DEV1', 'itsm', load())).toMatchObject({ profile: 'itsm' })
        expect(resolveTarget('dev1', 'nope', load())).toMatchObject({ status: 404 })
        expect(resolveTarget('other', 'itsm', load())).toMatchObject({ status: 404 })
        expect(resolveTarget('dev1', 'dev', load({ environment: 'production' }))).toMatchObject({ status: 403 })
        expect(resolveTarget('dev1', 'itsm', load({ auth_mode: 'per_user' }))).toMatchObject({ status: 500, misconfigured: true })
        expect(resolveTarget('dev1', 'csm', load({ profiles: 'itsm' }))).toMatchObject({ status: 404 })
    })
})
