/**
 * Calls a target instance over REST (RESTMessageV2) with the target's credential profile.
 *
 * One outbound call at a time, synchronous. No retries: scoped scripts have no supported way to wait, so a
 * 429/503 is reported to the model with a hint instead. Binary bodies go through McpStaging. Every exchange,
 * failed or not, is reported to the traffic log for the transaction table.
 *
 * client() returns the function the tools call: sn(path, { method, params, body, upload, download }).
 */
var McpTargetClient = Class.create();

McpTargetClient.prototype = {
    /**
     * baseUrl: the target's https URL. auth: { type: 'basic' | 'oauth2', profileSysId }.
     * staging: an McpStaging, needed for binary transfers. log: the request's traffic log.
     */
    initialize: function (baseUrl, auth, timeoutMs, staging, log) {
        this.baseUrl = baseUrl;
        this.auth = auth;
        this.timeoutMs = timeoutMs;
        this.staging = staging || null;
        this.log = log;
    },

    /** The client the tools use, with every exchange recorded in the traffic log. */
    client: function () {
        var self = this;
        return McpModules.get().withTraffic(function (path, opts, seen) {
            return self.send(path, opts, seen);
        }, this.log);
    },

    /** Sends one request; fills in `seen` ({ status, responseBytes, responseType }) as it learns about the response. */
    send: function (path, opts, seen) {
        var m = McpModules.get();
        var method = opts.method || 'GET';
        var params = opts.params || {};
        var body = opts.body;
        var upload = opts.upload;
        var download = Boolean(opts.download);

        // RESTMessageV2 drops `${…}` from the endpoint, query parameters and body (see outbound.ts): the query
        // string is percent-encoded into the endpoint, never set with setQueryParameter(), and JSON escapes `$`.
        var rm = new sn_ws.RESTMessageV2();
        rm.setEndpoint(m.endpoint(this.baseUrl, path, params));
        rm.setHttpMethod(method.toLowerCase());
        rm.setHttpTimeout(this.timeoutMs);
        rm.setFollowRedirect(false); // a redirect usually means a login page; never follow it with credentials
        rm.setAuthenticationProfile(this.auth.type, this.auth.profileSysId);
        rm.setRequestHeader('Accept', download ? '*/*' : 'application/json');
        rm.setRequestHeader('User-Agent', m.SERVER_NAME + '/' + m.VERSION);

        if (upload) {
            rm.setRequestHeader('Content-Type', upload.contentType);
            if ('text' in upload) {
                // A text body can't be escaped: send one containing `${` from a staged attachment instead.
                if (m.needsStaging(upload.text)) rm.setRequestBodyFromAttachment(this._staging().fromText(upload.text, upload.contentType));
                else rm.setRequestBody(upload.text);
            } else if ('base64' in upload) rm.setRequestBodyFromAttachment(this._staging().fromBase64(upload.base64, upload.contentType));
            else rm.setRequestBodyFromAttachment(upload.staged.staged_id);
        } else if (body !== undefined) {
            rm.setRequestHeader('Content-Type', 'application/json');
            rm.setRequestBody(m.jsonBody(body));
        }
        if (download) {
            var s = this._staging();
            rm.saveResponseBodyAsAttachment(s.table, s.recordSysId, 'mcp-download');
        }

        var status;
        var text;
        var stagedId = '';
        var contentType = '';
        try {
            var res = rm.execute();
            status = Number(res.getStatusCode());
            seen.status = status || 0;
            contentType = String(res.getHeader('Content-Type') || '');
            if (download) {
                // The body went to an attachment: getBody() throws once saveResponseBodyAsAttachment is set.
                stagedId = String(res.getResponseAttachmentSysid() || '');
                if (this.staging) this.staging.track(stagedId);
                var length = Number(res.getHeader('Content-Length'));
                if (isFinite(length) && length >= 0) seen.responseBytes = length;
                // A failed download's body is the error JSON: read it back so the error says why.
                text = status >= 200 && status < 300 ? '' : this.staging ? this.staging.readText(stagedId) : '';
            } else {
                text = String(res.getBody() || '');
                seen.responseBytes = m.utf8Bytes(text);
            }
            seen.responseType = contentType;
            if (!status) throw m.transportError(String(res.getErrorMessage() || ''), this.timeoutMs);
        } catch (err) {
            if (err && err.mcpKind) throw err;
            throw m.transportError(McpHandler.messageOf(err), this.timeoutMs);
        }

        if (download && status >= 200 && status < 300) {
            if (!stagedId) throw m.serviceNowError(status, 'The target returned the file, but the control instance could not stage it');
            return { staged_id: stagedId, content_type: contentType.split(';')[0].trim() || 'application/octet-stream' };
        }
        return m.interpretResponse(status, text, method);
    },

    _staging: function () {
        if (!this.staging) throw new Error('Binary transfers need a staging area on the control instance');
        return this.staging;
    },

    type: 'McpTargetClient',
};
