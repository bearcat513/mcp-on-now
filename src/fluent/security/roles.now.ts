import '@servicenow/sdk/global'
import { Role } from '@servicenow/sdk/core'

/** May call the MCP endpoint (every profile a target serves). */
export const mcpUser = Role({
    name: 'x_1040823_mcp_now.user',
    description: 'Can call the MCP endpoint for the targets and profiles the target records serve',
})

/**
 * May use the chat page (MCP Control → Chat) for the targets and profiles the target records serve. Separate from
 * `user` so the chat can be given to people without raw MCP endpoint access, or the reverse.
 */
export const mcpChat = Role({
    name: 'x_1040823_mcp_now.chat',
    description: 'Can use the MCP chat page; target data it reads is sent to the Anthropic API',
})

/** Manages target records and reads the audit log. Holders can point the app at any credential profile: keep this list short. */
export const mcpAdmin = Role({
    name: 'x_1040823_mcp_now.admin',
    description: 'Manages MCP target records, reads the MCP audit and transaction logs and every chat',
    containsRoles: [mcpUser, mcpChat],
})
