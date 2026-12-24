import '@servicenow/sdk/global'
import { Property } from '@servicenow/sdk/core'
import { mcpAdmin } from './security/roles.now'

Property({
    $id: Now.ID['request-timeout-ms'],
    name: 'x_1040823_mcp_now.request_timeout_ms',
    type: 'integer',
    value: 30000,
    description: 'Timeout for each call to a target instance, in milliseconds (1000-120000)',
    roles: { read: [mcpAdmin], write: [mcpAdmin] },
})
