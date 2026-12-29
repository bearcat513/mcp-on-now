/**
 * What the Script Includes (src/script-includes/) use from the server modules: the one module they require.
 *
 * The Script Includes hold the instance-facing logic (the HTTP request, the target record, the audit and
 * transaction tables, staging, RESTMessageV2) so it can be read in sys_script_include. Everything here is
 * pure MCP logic: JSON-RPC, the tools, policy and profiles, covered by `bun test`.
 *
 * McpModules (src/script-includes/mcp-modules.js) requires this file by its stored path, which includes the
 * package name and version from package.json: test/bridge.test.ts fails when the two disagree.
 */
export {
    billedTokens,
    contextTokens,
    buildRequest,
    chatApiError,
    DEFAULT_EFFORT,
    DEFAULT_MAX_TOKENS,
    DEFAULT_MODEL,
    EFFORTS,
    MESSAGES_URL,
    parseResponse,
    requestHeaders,
} from './chat/anthropic.ts'
export { runTurn, userTurn } from './chat/loop.ts'
export { apiTools, setupFingerprint, systemPrompt } from './chat/tools.ts'
export {
    chatProfileRefusal,
    chatSetupProblem,
    messageParts,
    parseDecision,
    parseNewChat,
    parseTitle,
    parseUserText,
    preview,
    targetChoice,
    titleFrom,
} from './chat/view.ts'
export { parseTarget, profileRefusal, resolveTarget } from './config.ts'
export { serviceNowError } from './errors.ts'
export { handleRpc, RPC } from './mcp/dispatch.ts'
export { buildServer, SERVER_NAME, VERSION } from './mcp/server.ts'
export { endpoint, jsonBody, needsStaging } from './outbound.ts'
export { isProfileName } from './profiles.ts'
export { DEFAULT_TIMEOUT_MS, interpretResponse, transportError } from './response.ts'
export { makeTrafficLog, utf8Bytes, withTraffic } from './traffic.ts'
