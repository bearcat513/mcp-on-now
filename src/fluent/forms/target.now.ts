import '@servicenow/sdk/global'
import { Form, default_view } from '@servicenow/sdk/core'

/** Default form for MCP Target: identity and auth up top, table/field policy text areas below. */
export const x_1040823_mcp_now_target_form = Form({
    table: 'x_1040823_mcp_now_target',
    view: default_view,
    sections: [
        {
            caption: 'MCP Target',
            content: [
                {
                    layout: 'two-column',
                    leftElements: [
                        { field: 'name', type: 'table_field' },
                        { field: 'url', type: 'table_field' },
                        { field: 'environment', type: 'table_field' },
                    ],
                    rightElements: [
                        { field: 'active', type: 'table_field' },
                        { field: 'read_only', type: 'table_field' },
                        { field: 'auth_mode', type: 'table_field' },
                    ],
                },
                {
                    layout: 'two-column',
                    leftElements: [{ field: 'basic_profile', type: 'table_field' }],
                    rightElements: [{ field: 'oauth_profile', type: 'table_field' }],
                },
                {
                    layout: 'one-column',
                    elements: [{ field: 'chat_credential_alias', type: 'table_field' }],
                },
                {
                    layout: 'one-column',
                    elements: [
                        { field: 'profiles', type: 'table_field' },
                        { field: 'write_tools', type: 'table_field' },
                        { field: 'allow_flow_authoring', type: 'table_field' },
                    ],
                },
                {
                    layout: 'one-column',
                    elements: [
                        { field: 'allowed_tables', type: 'table_field' },
                        { field: 'denied_tables', type: 'table_field' },
                        { field: 'writable_tables', type: 'table_field' },
                        { field: 'denied_fields', type: 'table_field' },
                    ],
                },
            ],
        },
    ],
})
