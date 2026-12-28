/**
 * Reads the target instance records (x_1040823_mcp_now_target). One active record per target, named by the
 * {target} URL segment. McpModules' parseTarget then checks and parses the row.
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
        if (!gr.next()) return null;

        var v = function (field) {
            var value = gr.getValue(field);
            return value === null || value === undefined ? '' : String(value);
        };
        var readOnly = v('read_only');
        return {
            sys_id: String(gr.getUniqueValue()),
            name: v('name'),
            url: v('url'),
            environment: v('environment'),
            auth_mode: v('auth_mode'),
            basic_profile: v('basic_profile'),
            oauth_profile: v('oauth_profile'),
            profiles: v('profiles'),
            allowed_tables: v('allowed_tables'),
            denied_tables: v('denied_tables'),
            denied_fields: v('denied_fields'),
            writable_tables: v('writable_tables'),
            write_tools: v('write_tools'),
            // Read-only unless explicitly switched off.
            read_only: !(readOnly === '0' || readOnly === 'false'),
        };
    },

    type: 'McpTargetConfig',
};
