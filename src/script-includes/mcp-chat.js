/**
 * The chat page's API: /api/x_1040823_mcp_now/chat (see src/fluent/api/chat.now.ts).
 *
 * The caller is signed in to this control instance and has passed the rest_endpoint ACL (x_1040823_mcp_now.chat).
 * Every route but /targets works on one chat, and only on the caller's own: another user's chat is a 404.
 *
 * Nothing here calls the model or a target. A message, an approval or a retry sets the chat to `running` with a new
 * run token and queues the x_1040823_mcp_now.chat.turn event; McpChatWorker does the turn in the background. The page
 * polls GET /chats/{chat} for what the worker writes.
 */
var McpChat = Class.create();

McpChat.EVENT = 'x_1040823_mcp_now.chat.turn';
McpChat.MODEL_PROPERTY = 'x_1040823_mcp_now.chat_model';
McpChat.LIST_LIMIT = 50;

McpChat.prototype = {
    initialize: function () {
        this.m = McpModules.get();
        this.userSysId = String(gs.getUserID() || '');
    },

    /** Runs the named route and writes its JSON reply. */
    handle: function (action, request, response) {
        var out;
        try {
            if (typeof this['_' + action] !== 'function') out = this._error(404, 'No such chat route');
            else out = this['_' + action](request);
        } catch (err) {
            var message = McpHandler.messageOf(err);
            gs.error('MCP chat API ' + action + ' failed: ' + message);
            out = this._error(500, 'Internal error: ' + message);
        }
        response.setStatus(out.status || 200);
        response.setContentType('application/json');
        response.getStreamWriter().writeString(JSON.stringify(out.body));
    },

    // -----------------------------------------------------------------------
    // Routes

    /** GET /targets: what the caller may chat with, and whether the chat is set up for each. */
    _listTargets: function () {
        var targets = [];
        var rows = new McpTargetConfig().listActive();
        for (var i = 0; i < rows.length; i++) {
            try {
                var choice = this.m.targetChoice(this.m.parseTarget(rows[i]));
                if (choice.profiles.length) targets.push(choice);
            } catch (err) {
                // A misconfigured target is left out; the MCP endpoint reports it with a 500.
            }
        }
        return this._ok({ targets: targets });
    },

    /** GET /chats: the caller's chats, most recent first. */
    _listChats: function () {
        var chats = [];
        var gr = new GlideRecord(McpChatStore.CHAT);
        gr.addQuery('user', this.userSysId);
        gr.orderByDesc('sys_updated_on');
        gr.setLimit(McpChat.LIST_LIMIT);
        gr.query();
        var store = new McpChatStore('');
        while (gr.next()) chats.push(store.summary(gr));
        return this._ok({ chats: chats });
    },

    /** POST /chats { target, profile }. */
    _createChat: function (request) {
        var parsed = this.m.parseNewChat(this._body(request));
        if (parsed.error) return this._error(400, parsed.error);
        var resolved = this.m.resolveTarget(parsed.value.target, parsed.value.profile, function (name) {
            return new McpTargetConfig().load(name);
        });
        if (resolved.status) return this._error(resolved.status, resolved.message);

        var gr = new GlideRecord(McpChatStore.CHAT);
        gr.initialize();
        gr.setValue('title', 'New chat');
        gr.setValue('user', this.userSysId);
        gr.setValue('target', resolved.target.sysId);
        gr.setValue('profile', resolved.profile);
        gr.setValue('state', 'idle');
        gr.setValue('model', String(gs.getProperty(McpChat.MODEL_PROPERTY, this.m.DEFAULT_MODEL) || this.m.DEFAULT_MODEL).slice(0, 60));
        var id = gr.insert();
        if (!id) return this._error(500, 'Could not create the chat');
        return { status: 201, body: { chat: new McpChatStore(id).summary() } };
    },

    /** GET /chats/{chat}?after=<sequence>&since=<time>: the chat, new messages, changed calls and the server time. */
    _getChat: function (request) {
        var own = this._own(request);
        if (own.error) return own.error;
        var after = Number(this._query(request, 'after'));
        if (!isFinite(after)) after = 0;
        var since = this._query(request, 'since');
        if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(since)) since = '';
        // Read the bounds first, so a row written during this request is picked up by the next poll, not skipped.
        var now = String(new GlideDateTime().getValue());
        var store = own.store;
        var last = store.lastSequence();
        return this._ok({
            chat: store.summary(own.chat),
            messages: store.messagesAfter(after, last),
            lastSequence: last,
            calls: store.callsSince(since),
            now: now,
        });
    },

    /** POST /chats/{chat}/messages { text }: answers calls a cancelled turn left open, adds the text, starts the turn. */
    _sendMessage: function (request) {
        var own = this._own(request);
        if (own.error) return own.error;
        var chat = own.chat;
        var state = String(chat.getValue('state'));
        if (state !== 'idle' && state !== 'error') return this._error(409, 'Wait for the current turn to finish, or cancel it.');
        var problem = this._setupProblem(chat);
        if (problem) return this._error(503, problem);
        var parsed = this.m.parseUserText(this._body(request));
        if (parsed.error) return this._error(400, parsed.error);

        var store = own.store;
        var open = store.openCalls();
        var turn = this.m.userTurn(open.calls, parsed.value);
        if (turn.calls.length) store.saveCalls(open.messageSysId, turn.calls);
        store.addMessage('user', turn.content);
        var title = String(chat.getValue('title') || '');
        if (!title || title === 'New chat') chat.setValue('title', this.m.titleFrom(parsed.value));
        this._queue(chat);
        return this._ok({ chat: store.summary() });
    },

    /** POST /chats/{chat}/approvals/{call} { decision }: decides one paused call; the turn resumes when none wait. */
    _decide: function (request) {
        var own = this._own(request);
        if (own.error) return own.error;
        var chat = own.chat;
        if (String(chat.getValue('state')) !== 'awaiting_approval') return this._error(409, 'This chat is not waiting for an approval.');
        var parsed = this.m.parseDecision(this._body(request));
        if (parsed.error) return this._error(400, parsed.error);
        var store = own.store;
        var call = store.pendingCall(String((request.pathParams || {}).call || ''));
        if (!call) return this._error(404, 'No call waiting for a decision with that id');
        store.decide(call, parsed.value, this.userSysId);
        if (store.pendingCount() === 0) this._queue(chat);
        return this._ok({ chat: store.summary() });
    },

    /** POST /chats/{chat}/cancel: the running turn stops at its next step; waiting calls are cancelled. */
    _cancel: function (request) {
        var own = this._own(request);
        if (own.error) return own.error;
        var chat = own.chat;
        var state = String(chat.getValue('state'));
        var store = own.store;
        store.cancelPending(this.userSysId);
        if (state === 'running' || state === 'awaiting_approval') store.addNotice('Cancelled.');
        chat.setValue('run_token', '');
        chat.setValue('state', 'idle');
        chat.setValue('notice', '');
        chat.update();
        return this._ok({ chat: store.summary() });
    },

    /** POST /chats/{chat}/retry: runs the turn again (after an error, or to continue after a limit). */
    _retry: function (request) {
        var own = this._own(request);
        if (own.error) return own.error;
        var chat = own.chat;
        var state = String(chat.getValue('state'));
        if (state !== 'error' && state !== 'idle') return this._error(409, 'Wait for the current turn to finish, or cancel it.');
        var problem = this._setupProblem(chat);
        if (problem) return this._error(503, problem);
        this._queue(chat);
        return this._ok({ chat: own.store.summary() });
    },

    /** POST /chats/{chat}/title { title }. */
    _rename: function (request) {
        var own = this._own(request);
        if (own.error) return own.error;
        var parsed = this.m.parseTitle(this._body(request));
        if (parsed.error) return this._error(400, parsed.error);
        own.chat.setValue('title', parsed.value);
        own.chat.update();
        return this._ok({ chat: own.store.summary() });
    },

    // -----------------------------------------------------------------------

    /** Why the chat's target can't call the Claude API, or ''. */
    _setupProblem: function (chat) {
        return this.m.chatSetupProblem({
            name: String(chat.target.name || ''),
            chatCredentialAlias: String(chat.target.chat_credential_alias || '').trim(),
        });
    },

    /** Hands the chat to a new background run: a fresh run token makes any older run stop. */
    _queue: function (chat) {
        var token = String(gs.generateGUID() || '');
        chat.setValue('run_token', token);
        chat.setValue('state', 'running');
        chat.setValue('notice', '');
        chat.update();
        gs.eventQueue(McpChat.EVENT, chat, String(chat.getUniqueValue()), token);
    },

    /** The caller's chat named in the path: { chat, store }, or { error }. Someone else's chat is a 404. */
    _own: function (request) {
        var id = String((request.pathParams || {}).chat || '');
        var gr = new GlideRecord(McpChatStore.CHAT);
        if (!/^[0-9a-f]{32}$/.test(id) || !gr.get(id) || String(gr.getValue('user')) !== this.userSysId) {
            return { error: this._error(404, 'No such chat') };
        }
        return { chat: gr, store: new McpChatStore(id) };
    },

    /** The parsed JSON body, or undefined. */
    _body: function (request) {
        try {
            var body = request.body;
            return body ? body.data : undefined;
        } catch (e) {
            return undefined;
        }
    },

    /** A query parameter's first value, or ''. */
    _query: function (request, name) {
        var v = (request.queryParams || {})[name];
        if (v === undefined || v === null) return '';
        if (typeof v === 'object' && v.length !== undefined) v = v[0];
        return v === undefined || v === null ? '' : String(v);
    },

    _ok: function (body) {
        return { status: 200, body: body };
    },

    _error: function (status, message) {
        return { status: status, body: { error: { message: message } } };
    },

    type: 'McpChat',
};
