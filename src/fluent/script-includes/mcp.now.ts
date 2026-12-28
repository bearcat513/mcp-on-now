import '@servicenow/sdk/global'
import { ScriptInclude } from '@servicenow/sdk/core'

/**
 * The instance-facing logic of the MCP endpoint, kept as Script Includes so it can be read on the instance.
 * JSON-RPC dispatch, the tools, policy and profiles stay server modules (src/server/), reached through McpModules.
 */

export const McpHandler = ScriptInclude({
    $id: Now.ID['si-mcp-handler'],
    name: 'McpHandler',
    script: Now.include('../../script-includes/mcp-handler.js'),
    description: 'MCP endpoint: resolves the target and profile, dispatches JSON-RPC to the tools, writes the audit and transaction rows, replies.',
    $meta: { useEsLatest: true },
})

export const McpModules = ScriptInclude({
    $id: Now.ID['si-mcp-modules'],
    name: 'McpModules',
    script: Now.include('../../script-includes/mcp-modules.js'),
    description: 'Loads the MCP server modules (JSON-RPC dispatch, tools, policy, profiles) for the other MCP Script Includes.',
    $meta: { useEsLatest: true },
})

export const McpTargetConfig = ScriptInclude({
    $id: Now.ID['si-mcp-target-config'],
    name: 'McpTargetConfig',
    script: Now.include('../../script-includes/mcp-target-config.js'),
    description: 'Reads the active x_1040823_mcp_now_target record named in the endpoint path.',
    $meta: { useEsLatest: true },
})

export const McpTargetClient = ScriptInclude({
    $id: Now.ID['si-mcp-target-client'],
    name: 'McpTargetClient',
    script: Now.include('../../script-includes/mcp-target-client.js'),
    description: "Calls a target instance over REST (RESTMessageV2) with the target's credential profile.",
    $meta: { useEsLatest: true },
})

export const McpStaging = ScriptInclude({
    $id: Now.ID['si-mcp-staging'],
    name: 'McpStaging',
    script: Now.include('../../script-includes/mcp-staging.js'),
    description: "Stages binary uploads and downloads as temporary attachments on the target's record for one request.",
    $meta: { useEsLatest: true },
})

export const McpAuditLog = ScriptInclude({
    $id: Now.ID['si-mcp-audit-log'],
    name: 'McpAuditLog',
    script: Now.include('../../script-includes/mcp-audit-log.js'),
    description: 'Writes one x_1040823_mcp_now_audit row per tools/call (field names, never values).',
    $meta: { useEsLatest: true },
})

export const McpTransactionLog = ScriptInclude({
    $id: Now.ID['si-mcp-transaction-log'],
    name: 'McpTransactionLog',
    script: Now.include('../../script-includes/mcp-transaction-log.js'),
    description: 'Writes x_1040823_mcp_now_transaction rows: one per HTTP exchange with a target.',
    $meta: { useEsLatest: true },
})
