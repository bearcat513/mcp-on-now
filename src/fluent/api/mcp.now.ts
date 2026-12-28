import '@servicenow/sdk/global'
import { RestApi } from '@servicenow/sdk/core'
import { mcpEndpointAcl } from '../security/acls.now'

/** /api/x_1040823_mcp_now/mcp/{target}/{profile} — MCP Streamable HTTP, stateless, JSON responses only. */
RestApi({
    $id: Now.ID['mcp-api'],
    name: 'MCP',
    serviceId: 'mcp',
    shortDescription: 'Model Context Protocol endpoint for the target instances in x_1040823_mcp_now_target',
    consumes: 'application/json',
    produces: 'application/json',
    enforceAcl: [mcpEndpointAcl],
    routes: [
        {
            $id: Now.ID['mcp-post'],
            name: 'rpc',
            method: 'POST',
            path: '/{target}/{profile}',
            script: `(function process(request, response) {
    new McpHandler().post(request, response)
})(request, response)`,
            shortDescription: 'JSON-RPC: initialize, ping, tools/list, tools/call and notifications',
            enforceAcl: [mcpEndpointAcl],
        },
        {
            $id: Now.ID['mcp-get'],
            name: 'no_stream',
            method: 'GET',
            path: '/{target}/{profile}',
            script: `(function process(request, response) {
    new McpHandler().get(request, response)
})(request, response)`,
            shortDescription: 'Always 405: there is no SSE stream',
            enforceAcl: [mcpEndpointAcl],
        },
    ],
})
