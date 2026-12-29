/** Calls /api/x_1040823_mcp_now/chat with the browser session. Shapes match McpChat / McpChatStore. */
const BASE = '/api/x_1040823_mcp_now/chat'

export type ChatState = 'idle' | 'running' | 'awaiting_approval' | 'error'
export type Decision = 'auto' | 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface ProfileChoice {
    name: string
    description: string
    writes: boolean
    tools: number
}
export interface TargetChoice {
    name: string
    environment: string
    production: boolean
    readOnly: boolean
    profiles: ProfileChoice[]
    /** Why this target can't be chatted with yet, or ''. */
    problem: string
}
export interface ChatSummary {
    sys_id: string
    title: string
    target: string
    environment: string
    readOnly: boolean
    profile: string
    state: ChatState
    notice: string
    model: string
    updated: string
    correlationId: string
    tokens: { input: number; output: number; cacheRead: number; cacheWrite: number; lastPrompt: number }
}
export type Part = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string } | { type: 'note'; text: string }
export interface MessageView {
    sequence: number
    role: 'user' | 'assistant' | 'notice'
    parts: Part[]
    created: string
}
export interface CallView {
    id: string
    name: string
    input: unknown
    needsApproval: boolean
    decision: Decision
    done: boolean
    isError: boolean
    preview: string
    decidedBy: string
    decidedAt: string
}
export interface ChatPoll {
    chat: ChatSummary
    messages: MessageView[]
    lastSequence: number
    calls: CallView[]
    now: string
}

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message)
    }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json', 'X-UserToken': (window as any).g_ck ?? '' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(BASE + path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await res.text()
    let json: any
    try {
        json = text ? JSON.parse(text) : {}
    } catch {
        throw new ApiError(`Unexpected response (HTTP ${res.status})`, res.status)
    }
    // Scripted REST wraps errors thrown by the platform (ACL, session) in { error: { message } } too.
    if (!res.ok) throw new ApiError(json?.error?.message || `HTTP ${res.status}`, res.status)
    return (json?.result ?? json) as T
}

const enc = encodeURIComponent

export const api = {
    targets: () => call<{ targets: TargetChoice[] }>('GET', '/targets'),
    chats: () => call<{ chats: ChatSummary[] }>('GET', '/chats'),
    create: (target: string, profile: string) => call<{ chat: ChatSummary }>('POST', '/chats', { target, profile }),
    poll: (id: string, after: number, since: string) =>
        call<ChatPoll>('GET', `/chats/${enc(id)}?after=${after}${since ? `&since=${enc(since)}` : ''}`),
    send: (id: string, text: string) => call<{ chat: ChatSummary }>('POST', `/chats/${enc(id)}/messages`, { text }),
    decide: (id: string, callId: string, decision: 'approve' | 'reject') =>
        call<{ chat: ChatSummary }>('POST', `/chats/${enc(id)}/approvals/${enc(callId)}`, { decision }),
    cancel: (id: string) => call<{ chat: ChatSummary }>('POST', `/chats/${enc(id)}/cancel`, {}),
    retry: (id: string) => call<{ chat: ChatSummary }>('POST', `/chats/${enc(id)}/retry`, {}),
    rename: (id: string, title: string) => call<{ chat: ChatSummary }>('POST', `/chats/${enc(id)}/title`, { title }),
}
