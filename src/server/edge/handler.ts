/**
 * Scripted REST handlers for /api/x_1040823_mcp_now/mcp/{target}/{profile}: HTTP <-> JSON-RPC.
 * Replaces src/app.ts. The caller is already authenticated by the control instance and has passed the
 * rest_endpoint ACL (x_1040823_mcp_now.user) before this runs.
 */
import { gs } from '@servicenow/glide'
import type { RESTAPIRequest, RESTAPIResponse } from '@servicenow/glide/sn_ws_int'
import { parseTarget, type Target } from '../config.ts'
import { handleRpc, RPC, type RpcReply } from '../mcp/dispatch.ts'
import { buildServer } from '../mcp/server.ts'
import { isProfileName, type ProfileName } from '../profiles.ts'
import { DEFAULT_TIMEOUT_MS } from '../response.ts'
import { makeTrafficLog } from '../traffic.ts'
import { writeAudit } from './audit.ts'
import { makeTargetClient } from './client.ts'
import { makeStaging } from './staging.ts'
import { loadTargetRow } from './target-config.ts'
import { writeTransactions, type RequestContext } from './transactions.ts'

const MAX_BODY_CHARS = 1024 * 1024
const TIMEOUT_PROPERTY = 'x_1040823_mcp_now.request_timeout_ms'
/** Names the audit and transaction rows of this request, so a client can quote it to an MCP admin. */
const CORRELATION_HEADER = 'X-MCP-Correlation-Id'

const rpcError = (code: number, message: string): RpcReply => ({ jsonrpc: '2.0', id: null, error: { code, message } })

/** Writes the body as-is, so ServiceNow doesn't wrap it in {"result": …}. */
function send(response: RESTAPIResponse, status: number, body?: unknown, headers: Record<string, string> = {}) {
    response.setStatus(status)
    for (const [k, v] of Object.entries(headers)) response.setHeader(k, v)
    if (body === undefined) return
    response.setContentType('application/json')
    response.getStreamWriter().writeString(JSON.stringify(body))
}

function timeoutMs(): number {
    const n = Number(gs.getProperty(TIMEOUT_PROPERTY, String(DEFAULT_TIMEOUT_MS)))
    return Number.isFinite(n) && n >= 1000 && n <= 120_000 ? n : DEFAULT_TIMEOUT_MS
}

/** The target and profile the path names, or the HTTP reply refusing them. */
function resolve(request: RESTAPIRequest): { target: Target; profile: ProfileName } | { status: number; message: string } {
    const targetName = String(request.pathParams?.target ?? '').toLowerCase()
    const profile = String(request.pathParams?.profile ?? '').toLowerCase()
    const notFound = { status: 404, message: `No MCP endpoint at /${targetName}/${profile}` }
    if (!isProfileName(profile)) return notFound
    const row = loadTargetRow(targetName)
    if (!row) return notFound
    let target: Target
    try {
        target = parseTarget(row)
    } catch (err) {
        const why = err instanceof Error ? err.message : String(err)
        gs.error(`MCP target "${targetName}" is misconfigured: ${why}`)
        return { status: 500, message: `Target "${targetName}" is misconfigured: ${why} Ask an MCP admin to fix the target record.` }
    }
    if (!target.profiles.includes(profile)) return notFound
    return { target, profile }
}

export function handlePost(request: RESTAPIRequest, response: RESTAPIResponse) {
    try {
        const resolved = resolve(request)
        if ('status' in resolved) return send(response, resolved.status, rpcError(RPC.INVALID_REQUEST, resolved.message))
        const { target, profile } = resolved

        let text = ''
        try {
            text = String(request.body?.dataString ?? '')
        } catch {}
        if (text.length > MAX_BODY_CHARS) {
            return send(response, 413, rpcError(RPC.INVALID_REQUEST, `Request body is larger than ${MAX_BODY_CHARS} characters`))
        }

        const ctx: RequestContext = {
            correlationId: String(gs.generateGUID() ?? ''),
            userSysId: String(gs.getUserID() ?? ''),
            targetSysId: target.sysId,
            targetUrl: target.config.baseUrl,
            profile,
        }
        const staging = makeStaging(target.sysId)
        const log = makeTrafficLog()
        const sn = makeTargetClient(target.config.baseUrl, target.auth, timeoutMs(), staging, log)
        const caller = { user_name: String(gs.getUserName() ?? ''), name: String(gs.getUserDisplayName() ?? '') }
        let reply
        try {
            reply = handleRpc(text, {
                server: () => buildServer(sn, target.config, profile, { caller }),
                // Calls run one at a time, so what the log holds now is this call's traffic.
                onCall: (call) => {
                    const auditSysId = writeAudit(target.sysId, profile, call, ctx.correlationId)
                    writeTransactions(ctx, log.drain(), { auditSysId, tool: call.tool })
                },
            })
        } finally {
            staging.dispose()
            writeTransactions(ctx, log.drain()) // anything outside a tools/call
        }
        send(response, reply.status, reply.body, { [CORRELATION_HEADER]: ctx.correlationId })
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        gs.error(`MCP request failed: ${message}`)
        send(response, 500, rpcError(RPC.INTERNAL_ERROR, `Internal error: ${message}`))
    }
}

/** This server is stateless and JSON-only: it offers no SSE stream to GET. */
export function handleGet(_request: RESTAPIRequest, response: RESTAPIResponse) {
    send(response, 405, rpcError(RPC.INVALID_REQUEST, 'Method not allowed: this MCP server has no SSE stream; use POST.'), { Allow: 'POST' })
}
