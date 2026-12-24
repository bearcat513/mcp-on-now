/**
 * MCP over JSON-RPC 2.0 for the Streamable HTTP transport, stateless and JSON-only (no SSE):
 * initialize, ping, tools/list, tools/call and notifications. Replaces McpServer + StreamableHTTPTransport.
 */
import { listEntry, runTool, type CallAudit, type RegisteredTool, type ToolResult } from './registry.ts'
import { SERVER_NAME, VERSION } from './server.ts'

/** Newest first. An unknown requested version gets the newest. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'] as const

export const RPC = {
    PARSE_ERROR: -32700,
    INVALID_REQUEST: -32600,
    METHOD_NOT_FOUND: -32601,
    INVALID_PARAMS: -32602,
    INTERNAL_ERROR: -32603,
} as const

type Id = string | number | null

interface RpcError {
    jsonrpc: '2.0'
    id: Id
    error: { code: number; message: string }
}

interface RpcResult {
    jsonrpc: '2.0'
    id: Id
    result: unknown
}

export type RpcReply = RpcError | RpcResult

/** One tools/call, for the audit table. */
export interface CallRecord {
    id: Id
    tool: string
    args: Record<string, unknown>
    isError: boolean
    audit: CallAudit
}

export interface DispatchOptions {
    /** Loads the tools on first use, so initialize and ping cost no calls to the target. */
    server: () => { tools: RegisteredTool[]; instructions: string }
    onCall?: (call: CallRecord) => void
    now?: () => number
}

export interface HttpReply {
    status: number
    /** Undefined = no body (202 for notifications only). */
    body?: RpcReply | RpcReply[]
}

const error = (id: Id, code: number, message: string): RpcError => ({ jsonrpc: '2.0', id, error: { code, message } })
const result = (id: Id, value: unknown): RpcResult => ({ jsonrpc: '2.0', id, result: value })

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const validId = (v: unknown): v is string | number => typeof v === 'string' || typeof v === 'number'

/** Handles one POST body. */
export function handleRpc(text: string, opts: DispatchOptions): HttpReply {
    let parsed: unknown
    try {
        parsed = JSON.parse(text)
    } catch {
        return { status: 400, body: error(null, RPC.PARSE_ERROR, 'Parse error: the body is not valid JSON') }
    }

    const batch = Array.isArray(parsed)
    const messages = batch ? (parsed as unknown[]) : [parsed]
    if (!messages.length) return { status: 400, body: error(null, RPC.INVALID_REQUEST, 'Invalid request: empty batch') }

    let loaded: ReturnType<DispatchOptions['server']> | undefined
    const server = () => (loaded ??= opts.server())

    const replies: RpcReply[] = []
    for (const m of messages) {
        const reply = handleMessage(m, server, opts)
        if (reply) replies.push(reply)
    }
    if (!replies.length) return { status: 202 }
    return { status: 200, body: batch ? replies : replies[0] }
}

function handleMessage(m: unknown, server: DispatchOptions['server'], opts: DispatchOptions): RpcReply | undefined {
    if (!isObject(m) || m.jsonrpc !== '2.0') {
        return error(isObject(m) && validId(m.id) ? m.id : null, RPC.INVALID_REQUEST, 'Invalid request: expected a JSON-RPC 2.0 message')
    }
    // A response from the client (to a server request we never send): nothing to do.
    if (m.method === undefined && ('result' in m || 'error' in m)) return undefined
    if (typeof m.method !== 'string') return error(validId(m.id) ? m.id : null, RPC.INVALID_REQUEST, 'Invalid request: method must be a string')

    const isNotification = !('id' in m)
    if (isNotification) return undefined // notifications/initialized, notifications/cancelled, ...
    if (!validId(m.id)) return error(null, RPC.INVALID_REQUEST, 'Invalid request: id must be a string or number')
    const id = m.id
    const params = isObject(m.params) ? m.params : {}

    try {
        switch (m.method) {
            case 'initialize': {
                const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
                const protocolVersion = (PROTOCOL_VERSIONS as readonly string[]).includes(requested) ? requested : PROTOCOL_VERSIONS[0]
                return result(id, {
                    protocolVersion,
                    capabilities: { tools: { listChanged: false } },
                    serverInfo: { name: SERVER_NAME, version: VERSION },
                    instructions: server().instructions,
                })
            }
            case 'ping':
                return result(id, {})
            case 'tools/list':
                return result(id, { tools: server().tools.map(listEntry) })
            case 'tools/call':
                return callTool(id, params, server, opts)
            default:
                return error(id, RPC.METHOD_NOT_FOUND, `Method not found: ${m.method}`)
        }
    } catch (err) {
        return error(id, RPC.INTERNAL_ERROR, `Internal error: ${err instanceof Error ? err.message : String(err)}`)
    }
}

function callTool(id: string | number, params: Record<string, unknown>, server: DispatchOptions['server'], opts: DispatchOptions): RpcReply {
    const name = typeof params.name === 'string' ? params.name : ''
    const args = isObject(params.arguments) ? params.arguments : {}
    const tool = server().tools.find((t) => t.name === name)
    if (!tool) {
        opts.onCall?.({ id, tool: name, args, isError: true, audit: { error_kind: 'invalid_input', ms: 0 } })
        return error(id, RPC.INVALID_PARAMS, `Unknown tool: ${name || '(none)'}`)
    }
    if (params.arguments !== undefined && !isObject(params.arguments)) {
        opts.onCall?.({ id, tool: name, args: {}, isError: true, audit: { error_kind: 'invalid_input', ms: 0 } })
        return error(id, RPC.INVALID_PARAMS, 'arguments must be an object')
    }
    const { result: out, audit }: { result: ToolResult; audit: CallAudit } = runTool(tool, args, opts.now)
    opts.onCall?.({ id, tool: name, args, isError: Boolean(out.isError), audit })
    return result(id, out)
}
