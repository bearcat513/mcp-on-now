import '@servicenow/sdk/global'
import { Record, default_view } from '@servicenow/sdk/core'

/** On an audit row: the calls to the target its tools/call made, in order. */
const auditRelatedLists = Record({
    $id: Now.ID['audit-related-lists'],
    table: 'sys_ui_related_list',
    data: { name: 'x_1040823_mcp_now_audit', view: default_view },
})

Record({
    $id: Now.ID['audit-related-list-transactions'],
    table: 'sys_ui_related_list_entry',
    data: {
        list_id: auditRelatedLists,
        related_list: 'x_1040823_mcp_now_transaction.audit',
        position: 0,
        order_by: 'sequence',
    },
})
