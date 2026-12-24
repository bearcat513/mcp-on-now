/** x_1040823_mcp_now_transaction rows: one per HTTP exchange with a target instance (see ../traffic.ts). */
import { GlideRecord, gs } from '@servicenow/glide'
import type { TransactionRow } from '../traffic.ts'

export const TRANSACTION_TABLE = 'x_1040823_mcp_now_transaction'

/** What every row of one request to the control instance shares. */
export interface RequestContext {
    /** Also on the audit rows and in the X-MCP-Correlation-Id response header. */
    correlationId: string
    userSysId: string
    targetSysId: string
    /** The target's URL at the time of the call, in case the target record changes later. */
    targetUrl: string
    profile: string
}

/** The tools/call the rows belong to; empty for exchanges outside one. */
export interface CallLink {
    auditSysId?: string
    tool?: string
}

/** Writes the rows; never throws, so a failed insert can't fail the call. */
export function writeTransactions(ctx: RequestContext, rows: TransactionRow[], link: CallLink = {}) {
    for (const row of rows) {
        try {
            const gr = new GlideRecord(TRANSACTION_TABLE)
            gr.initialize()
            gr.setValue('correlation_id', ctx.correlationId)
            gr.setValue('sequence', row.sequence)
            gr.setValue('user', ctx.userSysId)
            gr.setValue('target', ctx.targetSysId)
            gr.setValue('target_url', ctx.targetUrl.slice(0, 200))
            gr.setValue('profile', ctx.profile)
            if (link.auditSysId) gr.setValue('audit', link.auditSysId)
            gr.setValue('tool', (link.tool ?? '').slice(0, 100))
            gr.setValue('method', row.method)
            gr.setValue('path', row.path)
            gr.setValue('params', row.params)
            gr.setValue('request_kind', row.request_kind)
            if (row.request_bytes !== undefined) gr.setValue('request_bytes', row.request_bytes)
            gr.setValue('request_fields', row.request_fields)
            gr.setValue('status', row.status)
            gr.setValue('response_kind', row.response_kind)
            if (row.response_bytes !== undefined) gr.setValue('response_bytes', row.response_bytes)
            if (row.records !== undefined) gr.setValue('records', row.records)
            gr.setValue('ms', row.ms)
            gr.setValue('is_error', row.is_error)
            gr.setValue('error_kind', row.error_kind)
            gr.setValue('error_message', row.error_message)
            gr.insert()
        } catch (err) {
            gs.error(`MCP transaction log insert failed for ${row.method} ${row.path}: ${err instanceof Error ? err.message : String(err)}`)
        }
    }
}
