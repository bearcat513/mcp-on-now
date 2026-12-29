import '@servicenow/sdk/global'
import { Record } from '@servicenow/sdk/core'

/**
 * Table Cleaner (sys_auto_flush) rules for the app's logs. The transaction log grows fastest (10–15 rows per dev
 * toolkit write), so it is kept for a shorter time than the audit log. Change the retention on the records in
 * System Definition → Table Cleaner; `age` is in seconds (30 days = 2592000, 90 days = 7776000).
 */

Record({
    $id: Now.ID['cleaner-transaction'],
    table: 'sys_auto_flush',
    data: {
        tablename: 'x_1040823_mcp_now_transaction',
        matchfield: 'sys_created_on',
        age: 2592000,
        active: true,
        cascade_delete: false,
        description: 'MCP transaction log: one row per HTTP exchange with a target. Kept 30 days.',
    },
})

Record({
    $id: Now.ID['cleaner-audit'],
    table: 'sys_auto_flush',
    data: {
        tablename: 'x_1040823_mcp_now_audit',
        matchfield: 'sys_created_on',
        age: 7776000,
        active: true,
        cascade_delete: false,
        description: 'MCP audit log: one row per tools/call. Kept 90 days.',
    },
})

Record({
    $id: Now.ID['cleaner-chat'],
    table: 'sys_auto_flush',
    data: {
        tablename: 'x_1040823_mcp_now_chat',
        matchfield: 'sys_updated_on',
        age: 2592000,
        active: true,
        cascade_delete: true,
        description: 'MCP chats: their messages and tool calls hold target data. Removed 30 days after the last activity, with their messages and calls.',
    },
})
