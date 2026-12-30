/**
 * Reads the target instance records (x_1040823_mcp_now_target). One active record per target, named by the
 * {target} URL segment. McpModules' parseTarget / resolveTarget then check and parse the row.
 */
var McpTargetConfig = Class.create();

McpTargetConfig.TABLE = 'x_1040823_mcp_now_target';

McpTargetConfig.prototype = {
    initialize: function () {},

    /** The active target record whose name is `name`, as a plain row object, or null. */
    load: function (name) {
        if (!/^[a-z0-9_-]{1,40}$/.test(name)) return null;
        var gr = new GlideRecord(McpTargetConfig.TABLE);
        gr.addQuery('name', name);
        gr.addQuery('active', true);
        gr.setLimit(1);
        gr.query();
        return gr.next() ? this._row(gr) : null;
    },

    /** Every active target record, by name, as plain row objects (the chat page's target picker). */
    listActive: function () {
        var rows = [];
        var gr = new GlideRecord(McpTargetConfig.TABLE);
        gr.addQuery('active', true);
        gr.orderBy('name');
        gr.setLimit(200);
        gr.query();
        while (gr.next()) rows.push(this._row(gr));
        return rows;
    },

    _row: function (gr) {
        var v = function (field) {
            var value = gr.getValue(field);
            return value === null || value === undefined ? '' : String(value);
        };
        var readOnly = v('read_only');
        var flows = v('allow_flow_authoring');
        return {
            sys_id: String(gr.getUniqueValue()),
            name: v('name'),
            url: v('url'),
            environment: v('environment'),
            auth_mode: v('auth_mode'),
            basic_profile: v('basic_profile'),
            oauth_profile: v('oauth_profile'),
            chat_credential_alias: v('chat_credential_alias'),
            profiles: v('profiles'),
            allowed_tables: v('allowed_tables'),
            denied_tables: v('denied_tables'),
            denied_fields: v('denied_fields'),
            writable_tables: v('writable_tables'),
            write_tools: v('write_tools'),
            // Read-only unless explicitly switched off.
            read_only: !(readOnly === '0' || readOnly === 'false'),
            // Off unless explicitly switched on.
            allow_flow_authoring: flows === '1' || flows === 'true',
        };
    },

    type: 'McpTargetConfig',
};
