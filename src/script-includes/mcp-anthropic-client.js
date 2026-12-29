/**
 * Calls the Claude Messages API for the chat page (RESTMessageV2: the instance has no fetch and can't run the npm SDK).
 *
 * The API key lives in a Connection & Credential alias (an API Key credential) that each target record names in its
 * chat_credential_alias field, so a target can bill to its own key, admins rotate keys in the platform UI, and no key
 * reaches the browser or this app's tables. The request body is built and the response parsed by the server modules
 * (chat/anthropic.ts); the body goes through jsonBody() because RESTMessageV2 strips `${…}` from request bodies,
 * and chat history routinely contains it.
 */
var McpAnthropicClient = Class.create();

McpAnthropicClient.TIMEOUT_PROPERTY = 'x_1040823_mcp_now.chat_api_timeout_ms';
McpAnthropicClient.DEFAULT_TIMEOUT_MS = 300000;
/** The attribute of an API Key credential that holds the key. */
McpAnthropicClient.KEY_ATTRIBUTE = 'api_key';

McpAnthropicClient.prototype = {
    /** aliasSysId: the target's chat_credential_alias; targetName: for error messages. */
    initialize: function (aliasSysId, targetName) {
        this.m = McpModules.get();
        this.aliasSysId = String(aliasSysId || '').trim();
        this.targetName = String(targetName || '');
    },

    /** Sends one Messages API request body; returns the parsed response or throws a ChatApiError. */
    send: function (body) {
        var m = this.m;
        var key = this._apiKey();
        var timeoutMs = this._timeoutMs();
        var rm = new sn_ws.RESTMessageV2();
        rm.setEndpoint(m.MESSAGES_URL);
        rm.setHttpMethod('post');
        rm.setHttpTimeout(timeoutMs);
        var headers = m.requestHeaders();
        for (var name in headers) {
            if (Object.prototype.hasOwnProperty.call(headers, name)) rm.setRequestHeader(name, headers[name]);
        }
        rm.setRequestHeader('x-api-key', key);
        rm.setRequestBody(m.jsonBody(body));

        var status;
        var text;
        try {
            var res = rm.execute();
            status = Number(res.getStatusCode()) || 0;
            text = String(res.getBody() || '');
            if (!status) {
                var why = String(res.getErrorMessage() || 'no response');
                throw m.chatApiError('transport', 0, 'Could not reach the Anthropic API (' + why + '; timeout ' + Math.round(timeoutMs / 1000) + ' s).');
            }
        } catch (err) {
            if (err && err.chatApiKind) throw err;
            throw m.chatApiError('transport', 0, 'Could not reach the Anthropic API: ' + McpHandler.messageOf(err));
        }
        return m.parseResponse(status, text);
    },

    /** The API key from the target's credential alias. Throws a non-retryable ChatApiError when it can't be read. */
    _apiKey: function () {
        var m = this.m;
        var target = { name: this.targetName, chatCredentialAlias: this.aliasSysId };
        var problem = m.chatSetupProblem(target);
        if (problem) throw m.chatApiError('auth', 0, problem);
        var key = '';
        try {
            var credential = new sn_cc.StandardCredentialsProvider().getCredentialByAliasID(this.aliasSysId);
            key = credential ? String(credential.getAttribute(McpAnthropicClient.KEY_ATTRIBUTE) || '') : '';
        } catch (err) {
            gs.error('MCP chat: reading the Anthropic API key for target ' + this.targetName + ' failed: ' + McpHandler.messageOf(err));
        }
        if (!key) {
            throw m.chatApiError('auth', 0, 'No API key found in the Chat API key credential alias of target "' + this.targetName + '". Ask an MCP admin to add an API Key credential to that alias.');
        }
        return key;
    },

    /** The property if it's 10–600 s, else the default. */
    _timeoutMs: function () {
        var n = Number(gs.getProperty(McpAnthropicClient.TIMEOUT_PROPERTY, String(McpAnthropicClient.DEFAULT_TIMEOUT_MS)));
        return isFinite(n) && n >= 10000 && n <= 600000 ? n : McpAnthropicClient.DEFAULT_TIMEOUT_MS;
    },

    type: 'McpAnthropicClient',
};
