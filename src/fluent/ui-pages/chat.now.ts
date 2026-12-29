import '@servicenow/sdk/global'
import { UiPage } from '@servicenow/sdk/core'
import page from '../../client/index.html'

/** The chat page (MCP Control → Chat). It talks to /api/x_1040823_mcp_now/chat with the browser session. */
export const chatPage = UiPage({
    $id: Now.ID['chat-page'],
    endpoint: 'x_1040823_mcp_now_chat.do',
    description: 'Chat with Claude about an MCP target',
    category: 'general',
    html: page,
    direct: true,
})
