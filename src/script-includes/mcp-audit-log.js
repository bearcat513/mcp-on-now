/**
 * The audit table (x_1040823_mcp_now_audit): one row per tools/call. It records who called which tool on
 * which target, the table and the names of the fields written, never their values.
 */
var McpAuditLog = Class.create();

McpAuditLog.TABLE = 'x_1040823_mcp_now_audit';

McpAuditLog.prototype = {
    initialize: function () {},

    /**
     * Writes the row for one tools/call and returns its sys_id ('' if the insert failed).
     * Never throws, so a failed audit insert can't fail the call.
     * `userSysId` is the control-instance user the call is for. Pass it explicitly from a background job (the chat
     * worker), where the session user is not the person chatting; it defaults to the session user.
     * `call` is the dispatcher's CallRecord: { id, tool, args, isError, audit: { ms, error_kind, sn_status, sys_id, fields } }.
     */
    write: function (targetSysId, profile, call, correlationId, userSysId) {
        try {
            var a = call.audit || {};
            var table = typeof call.args.table === 'string' ? call.args.table : '';
            var gr = new GlideRecord(McpAuditLog.TABLE);
            gr.initialize();
            gr.setValue('user', userSysId || gs.getUserID());
            gr.setValue('target', targetSysId);
            gr.setValue('profile', profile);
            gr.setValue('tool', call.tool.slice(0, 100));
            gr.setValue('target_table', table.slice(0, 80));
            gr.setValue('record_sys_id', a.sys_id || '');
            gr.setValue('fields', (a.fields || []).join(',').slice(0, 1000));
            gr.setValue('is_error', call.isError);
            gr.setValue('error_kind', a.error_kind || '');
            if (a.sn_status !== undefined) gr.setValue('sn_status', a.sn_status);
            gr.setValue('ms', a.ms || 0);
            gr.setValue('request_id', call.id === null || call.id === undefined ? '' : String(call.id).slice(0, 100));
            gr.setValue('correlation_id', correlationId || '');
            return String(gr.insert() || '');
        } catch (err) {
            gs.error('MCP audit insert failed for ' + call.tool + ': ' + McpHandler.messageOf(err));
            return '';
        }
    },

    type: 'McpAuditLog',
};
