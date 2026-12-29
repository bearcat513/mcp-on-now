import '@servicenow/sdk/global'
import { RestApi } from '@servicenow/sdk/core'
import { chatEndpointAcl } from '../security/acls.now'

/**
 * /api/x_1040823_mcp_now/chat — the chat page's API. The page calls it with the browser session (X-UserToken).
 * Requests that start work (a message, an approval, a retry) queue the chat turn event and return at once; the page
 * polls GET /chats/{chat} for new messages and calls. Each route hands the request to McpChat, which checks that
 * the chat belongs to the caller.
 */
RestApi({
    $id: Now.ID['chat-api'],
    name: 'MCP Chat',
    serviceId: 'chat',
    shortDescription: 'Chat with Claude about an MCP target; backs the MCP Control → Chat page',
    consumes: 'application/json',
    produces: 'application/json',
    enforceAcl: [chatEndpointAcl],
    routes: [
        {
            $id: Now.ID['chat-targets'],
            name: 'targets',
            method: 'GET',
            path: '/targets',
            script: `(function process(request, response) {
    new McpChat().handle('listTargets', request, response)
})(request, response)`,
            shortDescription: 'Targets and profiles the caller may chat with',
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-list'],
            name: 'list_chats',
            method: 'GET',
            path: '/chats',
            script: `(function process(request, response) {
    new McpChat().handle('listChats', request, response)
})(request, response)`,
            shortDescription: "The caller's chats, newest first",
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-create'],
            name: 'create_chat',
            method: 'POST',
            path: '/chats',
            script: `(function process(request, response) {
    new McpChat().handle('createChat', request, response)
})(request, response)`,
            shortDescription: 'New chat: { target, profile }',
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-get'],
            name: 'get_chat',
            method: 'GET',
            path: '/chats/{chat}',
            script: `(function process(request, response) {
    new McpChat().handle('getChat', request, response)
})(request, response)`,
            shortDescription: 'The chat, its messages after ?after=<sequence> and its calls changed since ?since=<time>',
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-message'],
            name: 'send_message',
            method: 'POST',
            path: '/chats/{chat}/messages',
            script: `(function process(request, response) {
    new McpChat().handle('sendMessage', request, response)
})(request, response)`,
            shortDescription: 'Send a message { text } and start the turn',
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-approval'],
            name: 'decide_call',
            method: 'POST',
            path: '/chats/{chat}/approvals/{call}',
            script: `(function process(request, response) {
    new McpChat().handle('decide', request, response)
})(request, response)`,
            shortDescription: 'Approve or reject a paused tool call: { decision: approve | reject }',
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-cancel'],
            name: 'cancel',
            method: 'POST',
            path: '/chats/{chat}/cancel',
            script: `(function process(request, response) {
    new McpChat().handle('cancel', request, response)
})(request, response)`,
            shortDescription: 'Stop the running turn; calls still waiting are cancelled',
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-retry'],
            name: 'retry',
            method: 'POST',
            path: '/chats/{chat}/retry',
            script: `(function process(request, response) {
    new McpChat().handle('retry', request, response)
})(request, response)`,
            shortDescription: 'Run the turn again after an error',
            enforceAcl: [chatEndpointAcl],
        },
        {
            $id: Now.ID['chat-title'],
            name: 'rename',
            method: 'POST',
            path: '/chats/{chat}/title',
            script: `(function process(request, response) {
    new McpChat().handle('rename', request, response)
})(request, response)`,
            shortDescription: 'Rename the chat: { title }',
            enforceAcl: [chatEndpointAcl],
        },
    ],
})
