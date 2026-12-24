import '@servicenow/sdk/global'
import { Role } from '@servicenow/sdk/core'

/** May call the MCP endpoint (every profile a target serves). */
export const mcpUser = Role({
    name: 'x_1040823_mcp_now.user',
    description: 'Can call the MCP endpoint for the targets and profiles the target records serve',
})

/** Manages target records and reads the audit log. Holders can point the app at any credential profile: keep this list short. */
export const mcpAdmin = Role({
    name: 'x_1040823_mcp_now.admin',
    description: 'Manages MCP target records and reads the MCP audit and transaction logs',
    containsRoles: [mcpUser],
})
