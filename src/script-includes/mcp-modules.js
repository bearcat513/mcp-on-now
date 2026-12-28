/**
 * The server modules the MCP Script Includes call: JSON-RPC dispatch, the tools, policy and profiles.
 * Those are TypeScript modules (src/server/) with unit tests; see src/server/bridge.ts for what is exported.
 *
 * The path holds the package name and version from package.json. Bump them together:
 * test/bridge.test.ts checks that they agree.
 */
var McpModules = Class.create();

McpModules.PATH = 'x_1040823_mcp_now/mcp-on-now/0.0.1/src/server/bridge.ts';

/** The bridge module's exports (require caches the module). */
McpModules.get = function () {
    return require(McpModules.PATH);
};

McpModules.prototype = {
    initialize: function () {},
    type: 'McpModules',
};
