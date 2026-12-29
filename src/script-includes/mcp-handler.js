/**
 * The MCP endpoint: /api/x_1040823_mcp_now/mcp/{target}/{profile}. HTTP in, JSON-RPC out.
 *
 * The caller is already signed in to this control instance and has passed the rest_endpoint ACL
 * (x_1040823_mcp_now.user) before this runs. A POST goes:
 *   1. resolve the {target} record and {profile} (404 for anything not served, 403 for the dev profile on a
 *      production target, 500 for a misconfigured target)
 *   2. read the JSON-RPC body (413 past 1 MB)
 *   3. build the target client (McpTargetClient), staging area (McpStaging) and traffic log
 *   4. dispatch the JSON-RPC message(s) to the tools; after each tools/call write its audit row (McpAuditLog)
 *      and the target traffic it caused (McpTransactionLog)
 *   5. delete staged files, log any remaining traffic, and send the reply with an X-MCP-Correlation-Id header
 * JSON-RPC dispatch, the tools, policy and profiles are server modules: see McpModules.
 */
var McpHandler = Class.create();

McpHandler.MAX_BODY_CHARS = 1024 * 1024;
McpHandler.TIMEOUT_PROPERTY = 'x_1040823_mcp_now.request_timeout_ms';
/** Names the audit and transaction rows of this request, so a client can quote it to an MCP admin. */
McpHandler.CORRELATION_HEADER = 'X-MCP-Correlation-Id';

/** An error's message, whatever was thrown. */
McpHandler.messageOf = function (err) {
    return err && err.message !== undefined ? String(err.message) : String(err);
};

McpHandler.prototype = {
    initialize: function () {
        this.m = McpModules.get();
    },

    /** POST: one JSON-RPC message or batch. */
    post: function (request, response) {
        try {
            var resolved = this._resolve(request);
            if (resolved.status) return this._send(response, resolved.status, this._rpcError(this.m.RPC.INVALID_REQUEST, resolved.message));
            var target = resolved.target;
            var profile = resolved.profile;

            // Read dataString exactly once: it consumes the request stream, so a second read returns ''.
            var text = '';
            try {
                var body = request.body;
                var data = body ? body.dataString : undefined;
                text = data === undefined || data === null ? '' : String(data);
            } catch (e) {}
            if (text.length > McpHandler.MAX_BODY_CHARS) {
                return this._send(response, 413, this._rpcError(this.m.RPC.INVALID_REQUEST, 'Request body is larger than ' + McpHandler.MAX_BODY_CHARS + ' characters'));
            }

            var correlationId = String(gs.generateGUID() || '');
            var transactions = new McpTransactionLog({
                correlationId: correlationId,
                userSysId: String(gs.getUserID() || ''),
                targetSysId: target.sysId,
                targetUrl: target.config.baseUrl,
                profile: profile,
            });
            var audit = new McpAuditLog();
            var staging = new McpStaging(target.sysId);
            var log = this.m.makeTrafficLog();
            var sn = new McpTargetClient(target.config.baseUrl, target.auth, this._timeoutMs(), staging, log).client();
            var caller = { user_name: String(gs.getUserName() || ''), name: String(gs.getUserDisplayName() || '') };
            var m = this.m;

            var reply;
            try {
                reply = m.handleRpc(text, {
                    // Loaded on first use, so initialize and ping cost no calls to the target.
                    server: function () {
                        return m.buildServer(sn, target.config, profile, { caller: caller });
                    },
                    // Calls run one at a time, so what the log holds now is this call's traffic.
                    onCall: function (call) {
                        var auditSysId = audit.write(target.sysId, profile, call, correlationId);
                        transactions.write(log.drain(), { auditSysId: auditSysId, tool: call.tool });
                    },
                });
            } finally {
                staging.dispose();
                transactions.write(log.drain()); // anything outside a tools/call
            }
            var headers = {};
            headers[McpHandler.CORRELATION_HEADER] = correlationId;
            this._send(response, reply.status, reply.body, headers);
        } catch (err) {
            var message = McpHandler.messageOf(err);
            gs.error('MCP request failed: ' + message);
            this._send(response, 500, this._rpcError(this.m.RPC.INTERNAL_ERROR, 'Internal error: ' + message));
        }
    },

    /** GET: this server is stateless and JSON-only, so it offers no SSE stream. */
    get: function (request, response) {
        this._send(response, 405, this._rpcError(this.m.RPC.INVALID_REQUEST, 'Method not allowed: this MCP server has no SSE stream; use POST.'), { Allow: 'POST' });
    },

    /** The target and profile the path names: { target, profile }, or the refusal: { status, message }. */
    _resolve: function (request) {
        var pathParams = request.pathParams || {};
        var targetName = String(pathParams.target || '').toLowerCase();
        var profile = String(pathParams.profile || '').toLowerCase();
        var notFound = { status: 404, message: 'No MCP endpoint at /' + targetName + '/' + profile };
        if (!this.m.isProfileName(profile)) return notFound;
        var row = new McpTargetConfig().load(targetName);
        if (!row) return notFound;
        var target;
        try {
            target = this.m.parseTarget(row);
        } catch (err) {
            var why = McpHandler.messageOf(err);
            gs.error('MCP target "' + targetName + '" is misconfigured: ' + why);
            return { status: 500, message: 'Target "' + targetName + '" is misconfigured: ' + why + ' Ask an MCP admin to fix the target record.' };
        }
        var refusal = this.m.profileRefusal(target, profile);
        if (refusal) return { status: 403, message: refusal };
        if (target.profiles.indexOf(profile) < 0) return notFound;
        return { target: target, profile: profile };
    },

    /** The outbound timeout: the property if it's 1–120 s, else the default. */
    _timeoutMs: function () {
        var fallback = this.m.DEFAULT_TIMEOUT_MS;
        var n = Number(gs.getProperty(McpHandler.TIMEOUT_PROPERTY, String(fallback)));
        return isFinite(n) && n >= 1000 && n <= 120000 ? n : fallback;
    },

    _rpcError: function (code, message) {
        return { jsonrpc: '2.0', id: null, error: { code: code, message: message } };
    },

    /** Writes the body as-is, so ServiceNow doesn't wrap it in {"result": …}. */
    _send: function (response, status, body, headers) {
        response.setStatus(status);
        headers = headers || {};
        for (var k in headers) {
            if (Object.prototype.hasOwnProperty.call(headers, k)) response.setHeader(k, headers[k]);
        }
        if (body === undefined) return;
        response.setContentType('application/json');
        response.getStreamWriter().writeString(JSON.stringify(body));
    },

    type: 'McpHandler',
};
