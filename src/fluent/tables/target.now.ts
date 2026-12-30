import '@servicenow/sdk/global'
import {
    BooleanColumn,
    ChoiceColumn,
    ReferenceColumn,
    StringColumn,
    Table,
    UrlColumn,
} from '@servicenow/sdk/core'

/**
 * One row per target instance, served at /api/x_1040823_mcp_now/mcp/{name}/{profile}.
 * List fields take table names or prefix patterns (cmdb_ci_*), separated by commas or new lines;
 * denied fields look like table.field, cmdb_ci_*.field or *.field.
 */
export const x_1040823_mcp_now_target = Table({
    name: 'x_1040823_mcp_now_target',
    label: 'MCP Target',
    display: 'name',
    accessibleFrom: 'package_private',
    allowWebServiceAccess: false,
    audit: true,
    index: [{ name: 'x_1040823_mcp_now_target_name', element: 'name', unique: true }],
    schema: {
        name: StringColumn({ label: 'Name (URL segment)', mandatory: true, maxLength: 40 }),
        active: BooleanColumn({ label: 'Active', default: true }),
        url: UrlColumn({ label: 'Instance URL', mandatory: true }),
        environment: ChoiceColumn({
            label: 'Environment',
            mandatory: true,
            default: 'development',
            dropdown: 'dropdown_without_none',
            choices: {
                development: { label: 'Development', sequence: 10 },
                test: { label: 'Test', sequence: 20 },
                uat: { label: 'UAT', sequence: 30 },
                production: { label: 'Production', sequence: 40 },
            },
        }),
        auth_mode: ChoiceColumn({
            label: 'Auth mode',
            mandatory: true,
            default: 'service',
            dropdown: 'dropdown_without_none',
            choices: {
                service: { label: 'Service account', sequence: 10 },
                per_user: { label: 'Per-user OAuth (not supported yet)', sequence: 20 },
            },
        }),
        basic_profile: ReferenceColumn({ label: 'Basic auth profile', referenceTable: 'sys_auth_profile_basic' }),
        oauth_profile: ReferenceColumn({ label: 'OAuth profile (wins over Basic)', referenceTable: 'oauth_entity_profile' }),
        // The Anthropic API key for chats with this target: an alias with an API Key credential (attribute api_key).
        chat_credential_alias: ReferenceColumn({ label: 'Chat API key (credential alias)', referenceTable: 'sys_alias' }),
        profiles: StringColumn({ label: 'Profiles served (empty = all)', maxLength: 200 }),
        read_only: BooleanColumn({ label: 'Read only', default: true }),
        write_tools: StringColumn({ label: 'Write tools (generic, comments, approvals, development)', maxLength: 200 }),
        // The sn_dev_flow_* tools use Flow Designer's internal REST calls (docs/flow_designer_rest.md): opt in per target.
        allow_flow_authoring: BooleanColumn({ label: 'Allow flow authoring (dev profile)', default: false }),
        allowed_tables: StringColumn({ label: 'Allowed tables (empty = all)', maxLength: 4000 }),
        denied_tables: StringColumn({ label: 'Denied tables', maxLength: 4000 }),
        writable_tables: StringColumn({ label: 'Writable tables', maxLength: 4000 }),
        denied_fields: StringColumn({ label: 'Denied fields', maxLength: 4000 }),
    },
})
