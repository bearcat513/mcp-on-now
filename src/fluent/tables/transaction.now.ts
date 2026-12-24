import '@servicenow/sdk/global'
import {
    BooleanColumn,
    ChoiceColumn,
    IntegerColumn,
    ReferenceColumn,
    StringColumn,
    Table,
    UrlColumn,
} from '@servicenow/sdk/core'

const bodyKinds = {
    none: { label: 'None', sequence: 10 },
    json: { label: 'JSON', sequence: 20 },
    text: { label: 'Text', sequence: 30 },
    binary: { label: 'Binary', sequence: 40 },
}

/**
 * One row per HTTP exchange between the control instance and a target, written by the handler.
 * Rows of one MCP request share a correlation id (also on its audit rows and in the X-MCP-Correlation-Id
 * response header); rows made for a tools/call reference its audit row. Never holds field values: only
 * paths, parameter and field names, sizes, status and timing.
 */
export const x_1040823_mcp_now_transaction = Table({
    name: 'x_1040823_mcp_now_transaction',
    label: 'MCP Transaction',
    display: 'path',
    accessibleFrom: 'package_private',
    allowWebServiceAccess: true,
    index: [
        { name: 'x_1040823_mcp_now_transaction_created', element: 'sys_created_on', unique: false },
        { name: 'x_1040823_mcp_now_transaction_correlation', element: 'correlation_id', unique: false },
        { name: 'x_1040823_mcp_now_transaction_audit', element: 'audit', unique: false },
    ],
    schema: {
        correlation_id: StringColumn({ label: 'Correlation ID', maxLength: 32 }),
        sequence: IntegerColumn({ label: 'Sequence' }),
        audit: ReferenceColumn({ label: 'Audit row', referenceTable: 'x_1040823_mcp_now_audit' }),
        user: ReferenceColumn({ label: 'User', referenceTable: 'sys_user' }),
        target: ReferenceColumn({ label: 'Target', referenceTable: 'x_1040823_mcp_now_target' }),
        target_url: UrlColumn({ label: 'Target URL', maxLength: 200 }),
        profile: StringColumn({ label: 'Profile', maxLength: 40 }),
        tool: StringColumn({ label: 'Tool', maxLength: 100 }),
        method: ChoiceColumn({
            label: 'Method',
            maxLength: 10,
            dropdown: 'dropdown_without_none',
            choices: {
                GET: { label: 'GET', sequence: 10 },
                POST: { label: 'POST', sequence: 20 },
                PATCH: { label: 'PATCH', sequence: 30 },
                DELETE: { label: 'DELETE', sequence: 40 },
            },
        }),
        path: StringColumn({ label: 'Path', maxLength: 1000 }),
        params: StringColumn({ label: 'Query parameters (names)', maxLength: 1000 }),
        request_kind: ChoiceColumn({ label: 'Request body', maxLength: 10, dropdown: 'dropdown_without_none', choices: bodyKinds }),
        request_bytes: IntegerColumn({ label: 'Request bytes' }),
        request_fields: StringColumn({ label: 'Request fields (names)', maxLength: 1000 }),
        status: IntegerColumn({ label: 'HTTP status' }),
        response_kind: ChoiceColumn({ label: 'Response body', maxLength: 10, dropdown: 'dropdown_without_none', choices: bodyKinds }),
        response_bytes: IntegerColumn({ label: 'Response bytes' }),
        records: IntegerColumn({ label: 'Records returned' }),
        ms: IntegerColumn({ label: 'Duration (ms)' }),
        is_error: BooleanColumn({ label: 'Error' }),
        error_kind: StringColumn({ label: 'Error kind', maxLength: 40 }),
        error_message: StringColumn({ label: 'Error message', maxLength: 1000 }),
    },
})
