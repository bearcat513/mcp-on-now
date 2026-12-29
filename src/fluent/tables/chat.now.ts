import '@servicenow/sdk/global'
import {
    BooleanColumn,
    ChoiceColumn,
    DateTimeColumn,
    IntegerColumn,
    ReferenceColumn,
    StringColumn,
    Table,
} from '@servicenow/sdk/core'

/**
 * The chat page's tables. Written only by the McpChat REST API and the McpChatWorker job (GlideRecord); users read
 * their own chats through the API. Tool results hold target data, so the Table Cleaner removes chats (and, by
 * cascade, their messages and calls) 30 days after their last activity.
 */

/** Long text: API message content and tool arguments/results. Platform-dependent column type (see the spike notes). */
const LONG_TEXT = 4000000

/** One conversation: one user, one target, one profile. */
export const x_1040823_mcp_now_chat = Table({
    name: 'x_1040823_mcp_now_chat',
    label: 'MCP Chat',
    display: 'title',
    accessibleFrom: 'package_private',
    allowWebServiceAccess: false,
    index: [{ name: 'x_1040823_mcp_now_chat_user', element: 'user', unique: false }],
    schema: {
        title: StringColumn({ label: 'Title', maxLength: 100 }),
        user: ReferenceColumn({ label: 'User', referenceTable: 'sys_user', mandatory: true }),
        target: ReferenceColumn({ label: 'Target', referenceTable: 'x_1040823_mcp_now_target', mandatory: true }),
        profile: StringColumn({ label: 'Profile', maxLength: 40, mandatory: true }),
        state: ChoiceColumn({
            label: 'State',
            default: 'idle',
            dropdown: 'dropdown_without_none',
            choices: {
                idle: { label: 'Idle', sequence: 10 },
                running: { label: 'Running', sequence: 20 },
                awaiting_approval: { label: 'Awaiting approval', sequence: 30 },
                error: { label: 'Error', sequence: 40 },
            },
        }),
        notice: StringColumn({ label: 'Last notice', maxLength: 1000 }),
        model: StringColumn({ label: 'Model', maxLength: 60 }),
        run_token: StringColumn({ label: 'Run token', maxLength: 32 }),
        setup_fingerprint: StringColumn({ label: 'Tools and prompt fingerprint', maxLength: 16 }),
        last_context_tokens: IntegerColumn({ label: 'Last prompt size (tokens)', default: 0 }),
        last_correlation_id: StringColumn({ label: 'Last correlation ID', maxLength: 32 }),
        input_tokens: IntegerColumn({ label: 'Input tokens', default: 0 }),
        output_tokens: IntegerColumn({ label: 'Output tokens', default: 0 }),
        cache_read_tokens: IntegerColumn({ label: 'Cache read tokens', default: 0 }),
        cache_write_tokens: IntegerColumn({ label: 'Cache write tokens', default: 0 }),
    },
})

/** One API-level message, in order. `content_json` is the exact content array sent to and returned by the API. */
export const x_1040823_mcp_now_chat_message = Table({
    name: 'x_1040823_mcp_now_chat_message',
    label: 'MCP Chat Message',
    display: 'role',
    accessibleFrom: 'package_private',
    allowWebServiceAccess: false,
    index: [{ name: 'x_1040823_mcp_now_chat_message_chat', element: 'chat', unique: false }],
    schema: {
        chat: ReferenceColumn({ label: 'Chat', referenceTable: 'x_1040823_mcp_now_chat', mandatory: true, cascadeRule: 'delete' }),
        sequence: IntegerColumn({ label: 'Sequence', mandatory: true }),
        role: ChoiceColumn({
            label: 'Role',
            dropdown: 'dropdown_without_none',
            choices: {
                user: { label: 'User', sequence: 10 },
                assistant: { label: 'Assistant', sequence: 20 },
                notice: { label: 'Notice (not sent to the model)', sequence: 30 },
            },
        }),
        content_json: StringColumn({ label: 'Content (JSON)', maxLength: LONG_TEXT }),
        stop_reason: StringColumn({ label: 'Stop reason', maxLength: 40 }),
        model: StringColumn({ label: 'Model', maxLength: 60 }),
        response_id: StringColumn({ label: 'API message ID', maxLength: 80 }),
        correlation_id: StringColumn({ label: 'Correlation ID', maxLength: 32 }),
        input_tokens: IntegerColumn({ label: 'Input tokens', default: 0 }),
        output_tokens: IntegerColumn({ label: 'Output tokens', default: 0 }),
        cache_read_tokens: IntegerColumn({ label: 'Cache read tokens', default: 0 }),
        cache_write_tokens: IntegerColumn({ label: 'Cache write tokens', default: 0 }),
    },
})

/** One tool_use block of an assistant message: what the model asked for, the user's decision and the result. */
export const x_1040823_mcp_now_chat_call = Table({
    name: 'x_1040823_mcp_now_chat_call',
    label: 'MCP Chat Tool Call',
    display: 'tool',
    accessibleFrom: 'package_private',
    allowWebServiceAccess: false,
    index: [{ name: 'x_1040823_mcp_now_chat_call_chat', element: 'chat', unique: false }],
    schema: {
        chat: ReferenceColumn({ label: 'Chat', referenceTable: 'x_1040823_mcp_now_chat', mandatory: true, cascadeRule: 'delete' }),
        message: ReferenceColumn({ label: 'Assistant message', referenceTable: 'x_1040823_mcp_now_chat_message', cascadeRule: 'delete' }),
        order: IntegerColumn({ label: 'Order in message' }),
        tool_use_id: StringColumn({ label: 'Tool use ID', maxLength: 80, mandatory: true }),
        tool: StringColumn({ label: 'Tool', maxLength: 100 }),
        input_json: StringColumn({ label: 'Arguments (JSON)', maxLength: LONG_TEXT }),
        needs_approval: BooleanColumn({ label: 'Needs approval' }),
        decision: ChoiceColumn({
            label: 'Decision',
            dropdown: 'dropdown_without_none',
            choices: {
                auto: { label: 'Ran without asking', sequence: 10 },
                pending: { label: 'Waiting for the user', sequence: 20 },
                approved: { label: 'Approved', sequence: 30 },
                rejected: { label: 'Rejected', sequence: 40 },
                cancelled: { label: 'Cancelled', sequence: 50 },
            },
        }),
        decided_by: ReferenceColumn({ label: 'Decided by', referenceTable: 'sys_user' }),
        decided_at: DateTimeColumn({ label: 'Decided at' }),
        done: BooleanColumn({ label: 'Settled' }),
        is_error: BooleanColumn({ label: 'Error' }),
        result_text: StringColumn({ label: 'Result sent to the model', maxLength: LONG_TEXT }),
        audit: ReferenceColumn({ label: 'Audit row', referenceTable: 'x_1040823_mcp_now_audit' }),
    },
})
