/** One x_1040823_mcp_now_audit row per tools/call: replaces the JSON audit line from src/app.ts. */
import { GlideRecord, gs } from '@servicenow/glide'
import type { CallRecord } from '../mcp/dispatch.ts'

export const AUDIT_TABLE = 'x_1040823_mcp_now_audit'

/** Writes the row and returns its sys_id ('' if the insert failed); never throws, so a failed audit insert can't fail the call. */
export function writeAudit(targetSysId: string, profile: string, call: CallRecord, correlationId = ''): string {
    try {
        const a = call.audit
        const table = typeof call.args.table === 'string' ? call.args.table : ''
        const gr = new GlideRecord(AUDIT_TABLE)
        gr.initialize()
        gr.setValue('user', gs.getUserID())
        gr.setValue('target', targetSysId)
        gr.setValue('profile', profile)
        gr.setValue('tool', call.tool.slice(0, 100))
        gr.setValue('target_table', table.slice(0, 80))
        gr.setValue('record_sys_id', a.sys_id ?? '')
        gr.setValue('fields', (a.fields ?? []).join(',').slice(0, 1000))
        gr.setValue('is_error', call.isError)
        gr.setValue('error_kind', a.error_kind ?? '')
        if (a.sn_status !== undefined) gr.setValue('sn_status', a.sn_status)
        gr.setValue('ms', a.ms ?? 0)
        gr.setValue('request_id', call.id === null ? '' : String(call.id).slice(0, 100))
        gr.setValue('correlation_id', correlationId)
        return String(gr.insert() ?? '')
    } catch (err) {
        gs.error(`MCP audit insert failed for ${call.tool}: ${err instanceof Error ? err.message : String(err)}`)
        return ''
    }
}
