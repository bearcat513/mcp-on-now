/**
 * The Claude Messages API, as raw JSON: the instance has no fetch and no npm SDK, so McpAnthropicClient sends what
 * this module builds with RESTMessageV2 and hands the status and body back here to parse. Pure, so it's testable.
 *
 * Request rules for the models this app uses (claude-sonnet-5-6 by default; claude-opus-5-5 follows the same rules):
 *   - no `thinking` field: adaptive thinking is always on, and `disabled` / `budget_tokens` return a 400;
 *   - depth is set with `output_config.effort`; `tool_choice` stays auto (forced `any` / `tool` return a 400);
 *   - top-level `cache_control` caches the request prefix: tools and system must stay byte-identical within a chat;
 *   - server-side refusal fallbacks (`fallbacks: "default"`, beta header below) retry a declined turn on a fallback
 *     model inside the same call.
 * Assistant content is stored and replayed exactly as returned (thinking and fallback blocks included): the API
 * checks that history is append-only.
 */

export const MESSAGES_URL = 'https://api.anthropic.com/v1/messages'
export const ANTHROPIC_VERSION = '2023-06-01'
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

export const DEFAULT_MODEL = 'claude-sonnet-5-6'
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof EFFORTS)[number]
export const DEFAULT_EFFORT: Effort = 'medium'
export const DEFAULT_MAX_TOKENS = 16000

/** A content block as the API returns or accepts it. Read by `type`; unknown types are kept and replayed as-is. */
export type ContentBlock = { type: string; [key: string]: unknown }

export type TextBlock = {
    type: 'text'
    text: string
}

export type ToolUseBlock = {
    type: 'tool_use'
    id: string
    name: string
    input: unknown
}

export type ToolResultBlock = {
    type: 'tool_result'
    tool_use_id: string
    content: string
    is_error?: boolean
}

export interface ApiMessage {
    role: 'user' | 'assistant'
    content: string | ContentBlock[]
}

export interface ApiTool {
    name: string
    description: string
    input_schema: unknown
}

export interface Usage {
    input_tokens: number
    output_tokens: number
    cache_creation_input_tokens: number
    cache_read_input_tokens: number
}

/** The parts of a Messages API response the loop uses. `raw` keeps every field for storage. */
export interface ApiResponse {
    id: string
    model: string
    content: ContentBlock[]
    stop_reason: string
    stop_details: { category?: string | null; explanation?: string | null } | null
    usage: Usage
}

export interface ModelSettings {
    model: string
    effort: Effort
    maxTokens: number
}

export interface RequestParts extends ModelSettings {
    system: string
    tools: readonly ApiTool[]
    messages: readonly ApiMessage[]
}

/** The request headers, without the API key (McpAnthropicClient adds x-api-key). */
export function requestHeaders(): Record<string, string> {
    return {
        'anthropic-version': ANTHROPIC_VERSION,
        'anthropic-beta': FALLBACK_BETA,
        'content-type': 'application/json',
        accept: 'application/json',
    }
}

/** The request body. Field order is fixed so the same chat produces the same bytes (prompt caching). */
export function buildRequest(p: RequestParts): Record<string, unknown> {
    return {
        model: p.model,
        max_tokens: p.maxTokens,
        system: [{ type: 'text', text: p.system }],
        tools: p.tools,
        messages: p.messages,
        output_config: { effort: p.effort },
        cache_control: { type: 'ephemeral' },
        fallbacks: 'default',
    }
}

/** Why a Messages API call failed, in terms the chat can act on. */
export type ApiErrorKind = 'auth' | 'permission' | 'invalid_request' | 'too_large' | 'rate_limit' | 'overloaded' | 'api_error' | 'transport'

export interface ChatApiError extends Error {
    chatApiKind: ApiErrorKind
    status: number
    /** Worth sending again as-is. */
    retryable: boolean
}

export function chatApiError(kind: ApiErrorKind, status: number, message: string): ChatApiError {
    const err = new Error(message) as ChatApiError
    err.chatApiKind = kind
    err.status = status
    err.retryable = kind === 'rate_limit' || kind === 'overloaded' || kind === 'api_error' || kind === 'transport'
    return err
}

export const isChatApiError = (err: unknown): err is ChatApiError => Boolean(err) && typeof (err as ChatApiError).chatApiKind === 'string'

function kindForStatus(status: number): ApiErrorKind {
    if (status === 401) return 'auth'
    if (status === 403) return 'permission'
    if (status === 413) return 'too_large'
    if (status === 429) return 'rate_limit'
    if (status === 529) return 'overloaded'
    if (status >= 400 && status < 500) return 'invalid_request'
    return 'api_error'
}

const HINTS: Partial<Record<ApiErrorKind, string>> = {
    auth: 'The Anthropic API key was rejected. Ask an MCP admin to check the chat credential.',
    permission: 'The Anthropic API key may not use this model or feature. Ask an MCP admin to check the chat model property and the key.',
    rate_limit: 'The Anthropic API rate limit was reached. Wait a minute, then retry.',
    overloaded: 'The Anthropic API is overloaded. Retry in a moment.',
    too_large: 'This chat is too large to send. Start a new chat.',
}

const num = (v: unknown): number => (typeof v === 'number' && isFinite(v) ? v : 0)

/** Parses a Messages API reply. Throws a ChatApiError for anything but a well-formed 200. */
export function parseResponse(status: number, text: string): ApiResponse {
    let body: any
    try {
        body = text ? JSON.parse(text) : null
    } catch {
        body = null
    }
    if (status < 200 || status >= 300) {
        const kind = kindForStatus(status)
        const apiMessage = body?.error?.message ? String(body.error.message) : text.slice(0, 300)
        const hint = HINTS[kind]
        throw chatApiError(kind, status, `Anthropic API ${status}${apiMessage ? `: ${apiMessage}` : ''}${hint ? ` ${hint}` : ''}`)
    }
    if (!body || body.type !== 'message' || !Array.isArray(body.content)) {
        throw chatApiError('api_error', status, 'The Anthropic API returned a response that is not a message.')
    }
    const u = body.usage ?? {}
    return {
        id: String(body.id ?? ''),
        model: String(body.model ?? ''),
        content: body.content as ContentBlock[],
        stop_reason: String(body.stop_reason ?? ''),
        stop_details: body.stop_details ?? null,
        usage: {
            input_tokens: num(u.input_tokens),
            output_tokens: num(u.output_tokens),
            cache_creation_input_tokens: num(u.cache_creation_input_tokens),
            cache_read_input_tokens: num(u.cache_read_input_tokens),
        },
    }
}

/** Tokens counted against the daily cap: everything billed at or above the base input rate (cache reads excluded). */
export const billedTokens = (u: Usage): number => u.input_tokens + u.cache_creation_input_tokens + u.output_tokens

/** The whole prompt the model saw: what the next request will be at least as large as. */
export const contextTokens = (u: Usage): number => u.input_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens

export const toolUses = (content: readonly ContentBlock[]): ToolUseBlock[] =>
    content.filter((b): b is ContentBlock & ToolUseBlock => b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string')

export const textOf = (content: string | readonly ContentBlock[]): string =>
    typeof content === 'string'
        ? content
        : content
              .filter((b) => b.type === 'text' && typeof b.text === 'string')
              .map((b) => b.text as string)
              .join('\n\n')
