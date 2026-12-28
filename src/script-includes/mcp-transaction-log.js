/**
 * The transaction log (x_1040823_mcp_now_transaction): one row per HTTP exchange between this control
 * instance and a target. Rows record the shape of the traffic (path, parameter and field names, sizes,
 * status, timing), never values. The rows themselves are summarised by the traffic module; this writes them.
 */
var McpTransactionLog = Class.create();

McpTransactionLog.TABLE = 'x_1040823_mcp_now_transaction';

McpTransactionLog.prototype = {
    /**
     * ctx: what every row of one request shares:
     *   { correlationId, userSysId, targetSysId, targetUrl, profile }
     * The correlation id is also on the audit rows and in the X-MCP-Correlation-Id response header.
     */
    initialize: function (ctx) {
        this.ctx = ctx;
    },

    /**
     * Writes the rows. `link` names the tools/call they belong to ({ auditSysId, tool }); leave it out for
     * exchanges outside one. Never throws, so a failed insert can't fail the call.
     */
    write: function (rows, link) {
        var ctx = this.ctx;
        link = link || {};
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            try {
                var gr = new GlideRecord(McpTransactionLog.TABLE);
                gr.initialize();
                gr.setValue('correlation_id', ctx.correlationId);
                gr.setValue('sequence', row.sequence);
                gr.setValue('user', ctx.userSysId);
                gr.setValue('target', ctx.targetSysId);
                gr.setValue('target_url', ctx.targetUrl.slice(0, 200));
                gr.setValue('profile', ctx.profile);
                if (link.auditSysId) gr.setValue('audit', link.auditSysId);
                gr.setValue('tool', (link.tool || '').slice(0, 100));
                gr.setValue('method', row.method);
                gr.setValue('path', row.path);
                gr.setValue('params', row.params);
                gr.setValue('request_kind', row.request_kind);
                if (row.request_bytes !== undefined) gr.setValue('request_bytes', row.request_bytes);
                gr.setValue('request_fields', row.request_fields);
                gr.setValue('status', row.status);
                gr.setValue('response_kind', row.response_kind);
                if (row.response_bytes !== undefined) gr.setValue('response_bytes', row.response_bytes);
                if (row.records !== undefined) gr.setValue('records', row.records);
                gr.setValue('ms', row.ms);
                gr.setValue('is_error', row.is_error);
                gr.setValue('error_kind', row.error_kind);
                gr.setValue('error_message', row.error_message);
                gr.insert();
            } catch (err) {
                gs.error('MCP transaction log insert failed for ' + row.method + ' ' + row.path + ': ' + McpHandler.messageOf(err));
            }
        }
    },

    type: 'McpTransactionLog',
};
