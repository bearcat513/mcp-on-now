import '@servicenow/sdk/global'
import { Acl } from '@servicenow/sdk/core'
import { mcpAdmin, mcpUser } from './roles.now'

/** Enforced by the MCP REST API (see api/mcp.now.ts). */
export const mcpEndpointAcl = Acl({
    $id: Now.ID['mcp-endpoint-acl'],
    name: 'x_1040823_mcp_now.mcp',
    type: 'rest_endpoint',
    operation: 'execute',
    roles: [mcpUser],
    description: 'Who may call the MCP endpoint',
})

// Target records: admins only. The handler reads them with GlideRecord, which doesn't apply these ACLs.
Acl({ $id: Now.ID['target-read-acl'], type: 'record', table: 'x_1040823_mcp_now_target', operation: 'read', roles: [mcpAdmin] })
Acl({ $id: Now.ID['target-write-acl'], type: 'record', table: 'x_1040823_mcp_now_target', operation: 'write', roles: [mcpAdmin] })
Acl({ $id: Now.ID['target-create-acl'], type: 'record', table: 'x_1040823_mcp_now_target', operation: 'create', roles: [mcpAdmin] })
Acl({ $id: Now.ID['target-delete-acl'], type: 'record', table: 'x_1040823_mcp_now_target', operation: 'delete', roles: [mcpAdmin] })

// Audit rows: admins read and clean up; only the handler writes them.
Acl({ $id: Now.ID['audit-read-acl'], type: 'record', table: 'x_1040823_mcp_now_audit', operation: 'read', roles: [mcpAdmin] })
Acl({ $id: Now.ID['audit-delete-acl'], type: 'record', table: 'x_1040823_mcp_now_audit', operation: 'delete', roles: [mcpAdmin] })

// Transaction rows: same as audit rows.
Acl({ $id: Now.ID['transaction-read-acl'], type: 'record', table: 'x_1040823_mcp_now_transaction', operation: 'read', roles: [mcpAdmin] })
Acl({ $id: Now.ID['transaction-delete-acl'], type: 'record', table: 'x_1040823_mcp_now_transaction', operation: 'delete', roles: [mcpAdmin] })
