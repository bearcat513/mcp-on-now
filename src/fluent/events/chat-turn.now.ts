import '@servicenow/sdk/global'
import { Record, ScriptAction } from '@servicenow/sdk/core'

/**
 * A chat turn runs in the background: the chat API queues this event and returns at once, and the script action
 * runs McpChatWorker in an event worker thread, which has no REST transaction quota. parm1 is the chat's sys_id,
 * parm2 the run token that makes this run the chat's owner (a cancel or a newer run replaces it).
 */
export const chatTurnEvent = Record({
    $id: Now.ID['chat-turn-event'],
    table: 'sysevent_register',
    data: {
        suffix: 'chat.turn',
        event_name: 'x_1040823_mcp_now.chat.turn',
        description: 'Runs one chat turn: calls the Claude Messages API and the MCP tools until the turn ends or waits',
        table: 'x_1040823_mcp_now_chat',
        fired_by: 'Script Include: McpChat (chat REST API)',
        priority: 100,
    },
})

ScriptAction({
    $id: Now.ID['chat-turn-action'],
    name: 'MCP chat turn',
    eventName: 'x_1040823_mcp_now.chat.turn',
    active: true,
    order: 100,
    description: 'Runs McpChatWorker for the chat in parm1 with the run token in parm2.',
    script: `(function () {
    new McpChatWorker().run(String(event.parm1 || ''), String(event.parm2 || ''));
})();`,
    $meta: { useEsLatest: true },
})
