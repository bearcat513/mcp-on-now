import '@servicenow/sdk/global'
import { BooleanColumn, IntegerColumn, ReferenceColumn, StringColumn, Table } from '@servicenow/sdk/core'

/**
 * One row per tools/call. Written by the handler; never holds field values, only field names.
 * Its calls to the target are the x_1040823_mcp_now_transaction rows that reference it.
 */
export const x_1040823_mcp_now_audit = Table({
    name: 'x_1040823_mcp_now_audit',
    label: 'MCP Audit',
    display: 'tool',
    accessibleFrom: 'package_private',
    allowWebServiceAccess: true,
    index: [{ name: 'x_1040823_mcp_now_audit_created', element: 'sys_created_on', unique: false }],
    schema: {
        user: ReferenceColumn({ label: 'User', referenceTable: 'sys_user' }),
        target: ReferenceColumn({ label: 'Target', referenceTable: 'x_1040823_mcp_now_target' }),
        profile: StringColumn({ label: 'Profile', maxLength: 40 }),
        tool: StringColumn({ label: 'Tool', maxLength: 100 }),
        target_table: StringColumn({ label: 'Table', maxLength: 80 }),
        record_sys_id: StringColumn({ label: 'Record sys_id', maxLength: 32 }),
        fields: StringColumn({ label: 'Fields written', maxLength: 1000 }),
        is_error: BooleanColumn({ label: 'Error' }),
        error_kind: StringColumn({ label: 'Error kind', maxLength: 40 }),
        sn_status: IntegerColumn({ label: 'Target HTTP status' }),
        ms: IntegerColumn({ label: 'Duration (ms)' }),
        request_id: StringColumn({ label: 'JSON-RPC id', maxLength: 100 }),
        correlation_id: StringColumn({ label: 'Correlation ID', maxLength: 32 }),
    },
})
