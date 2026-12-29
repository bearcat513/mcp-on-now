/**
 * Runs one chat turn in the background (the x_1040823_mcp_now.chat.turn script action), outside the REST
 * transaction quota: the Messages API loop (chat/loop.ts) with the same tools the MCP endpoint serves, called
 * in-process.
 *
 * This job does not run as the person chatting, so everything that names a user takes the chat's user explicitly:
 * audit and transaction rows, the role check, and the caller stamped into update sets and work notes. The user's
 * role and the target/profile are checked again here, when the job starts, not only when the turn was queued.
 *
 * A run owns the chat while chat.run_token equals the token it was queued with. Cancel clears the token and a new
 * run replaces it, so a run that has lost the chat stops at its next step and writes nothing more.
 */
var McpChatWorker = Class.create();

McpChatWorker.CHAT_ROLES = 'x_1040823_mcp_now.chat,x_1040823_mcp_now.admin';
McpChatWorker.PROPS = {
    model: 'x_1040823_mcp_now.chat_model',
    effort: 'x_1040823_mcp_now.chat_effort',
    maxTokens: 'x_1040823_mcp_now.chat_max_tokens',
    maxIterations: 'x_1040823_mcp_now.chat_max_iterations',
    dailyCap: 'x_1040823_mcp_now.chat_daily_token_cap',
    maxContext: 'x_1040823_mcp_now.chat_max_context_tokens',
};
/** Longest tool result sent to the model, in characters. */
McpChatWorker.MAX_TOOL_RESULT_CHARS = 100000;

/** An integer property within [min, max], else the fallback. */
McpChatWorker.intProperty = function (name, fallback, min, max) {
    var n = Number(gs.getProperty(name, String(fallback)));
    return isFinite(n) && Math.floor(n) === n && n >= min && n <= max ? n : fallback;
};

McpChatWorker.prototype = {
    initialize: function () {
        this.m = McpModules.get();
    },

    run: function (chatSysId, token) {
        var store = new McpChatStore(chatSysId);
        var chat = store.chat();
        if (!chat || !token || String(chat.getValue('run_token') || '') !== token) return; // stale or cancelled
        var correlationId = String(gs.generateGUID() || '');
        var outcome;
        try {
            outcome = this._turn(store, chat, token, correlationId);
        } catch (err) {
            var message = McpHandler.messageOf(err);
            gs.error('MCP chat ' + chatSysId + ' failed: ' + message);
            outcome = { state: 'error', notice: 'Internal error: ' + message, retryable: true };
        }
        this._finish(store, token, outcome, correlationId);
    },

    _turn: function (store, chat, token, correlationId) {
        var m = this.m;
        var self = this;
        var userSysId = String(chat.getValue('user') || '');
        var profile = String(chat.getValue('profile') || '');

        var refusal = this._userRefusal(userSysId);
        if (refusal) return { state: 'error', notice: refusal, retryable: false };
        var resolved = m.resolveTarget(String(chat.target.name || ''), profile, function (name) {
            return new McpTargetConfig().load(name);
        });
        if (resolved.status) return { state: 'error', notice: resolved.message, retryable: false };
        var target = resolved.target;
        var problem = m.chatSetupProblem(target);
        if (problem) return { state: 'error', notice: problem, retryable: false };

        var transactions = new McpTransactionLog({
            correlationId: correlationId,
            userSysId: userSysId,
            targetSysId: target.sysId,
            targetUrl: target.config.baseUrl,
            profile: profile,
        });
        var audit = new McpAuditLog();
        var staging = new McpStaging(target.sysId);
        var log = m.makeTrafficLog();
        var sn = new McpTargetClient(target.config.baseUrl, target.auth, new McpHandler()._timeoutMs(), staging, log).client();
        var server = m.buildServer(sn, target.config, profile, { caller: this._caller(userSysId) });
        var tools = m.apiTools(server.tools);
        var system = m.systemPrompt(server.instructions, {
            name: target.name,
            environment: target.environment,
            baseUrl: target.config.baseUrl,
            readOnly: target.config.readOnly,
        }, profile);

        // Tools and system prompt must stay byte-identical for the whole chat (caching, and the API's history check).
        var fingerprint = m.setupFingerprint(system, tools);
        var stored = String(chat.getValue('setup_fingerprint') || '');
        if (stored && stored !== fingerprint) {
            return { state: 'error', notice: 'The target or profile configuration changed since this chat started. Start a new chat.', retryable: false };
        }
        if (!stored) {
            chat.setValue('setup_fingerprint', fingerprint);
            chat.update();
        }

        var settings = {
            model: String(chat.getValue('model') || '') || String(gs.getProperty(McpChatWorker.PROPS.model, m.DEFAULT_MODEL)),
            effort: this._effort(),
            maxTokens: McpChatWorker.intProperty(McpChatWorker.PROPS.maxTokens, m.DEFAULT_MAX_TOKENS, 1024, 64000),
        };
        var limits = {
            maxModelCalls: McpChatWorker.intProperty(McpChatWorker.PROPS.maxIterations, 25, 1, 100),
            maxContextTokens: McpChatWorker.intProperty(McpChatWorker.PROPS.maxContext, 400000, 10000, 1000000),
            maxToolResultChars: McpChatWorker.MAX_TOOL_RESULT_CHARS,
        };
        var client = new McpAnthropicClient(target.chatCredentialAlias, target.name);
        var state = store.loadState();
        var assistantSysId = state.lastAssistantSysId;
        var auditIds = {};

        try {
            return m.runTurn(state, {
                tools: server.tools,
                callModel: function (messages) {
                    return client.send(m.buildRequest({
                        model: settings.model,
                        effort: settings.effort,
                        maxTokens: settings.maxTokens,
                        system: system,
                        tools: tools,
                        messages: messages,
                    }));
                },
                owns: function () {
                    return store.runToken() === token;
                },
                budgetRefusal: function () {
                    return self._budgetRefusal(userSysId);
                },
                saveAssistant: function (response) {
                    assistantSysId = store.addMessage('assistant', response.content, {
                        stopReason: response.stop_reason,
                        model: response.model,
                        responseId: response.id,
                        correlationId: correlationId,
                        usage: response.usage,
                    });
                    store.addUsage(response.usage, m.contextTokens(response.usage));
                },
                saveToolResults: function (content) {
                    store.addMessage('user', content, { correlationId: correlationId });
                },
                saveCalls: function (calls) {
                    store.saveCalls(assistantSysId, calls, auditIds);
                },
                // Calls run one at a time, so what the traffic log holds now is this call's traffic.
                onToolRun: function (record) {
                    var auditSysId = audit.write(target.sysId, profile, record, correlationId, userSysId);
                    if (auditSysId) auditIds[record.id] = auditSysId;
                    transactions.write(log.drain(), { auditSysId: auditSysId, tool: record.tool });
                },
            }, limits);
        } finally {
            staging.dispose();
            transactions.write(log.drain());
        }
    },

    /** Records how the turn ended, if this run still owns the chat. */
    _finish: function (store, token, outcome, correlationId) {
        if (!outcome || outcome.state === 'stopped') return;
        var chat = store.chat();
        if (!chat || String(chat.getValue('run_token') || '') !== token) return;
        var notice = outcome.notice ? String(outcome.notice) : '';
        if (notice) store.addNotice(notice);
        chat.setValue('state', outcome.state);
        chat.setValue('notice', notice.slice(0, 1000));
        chat.setValue('run_token', '');
        chat.setValue('last_correlation_id', correlationId);
        chat.update();
    },

    /** Why this user may not chat now, or ''. */
    _userRefusal: function (userSysId) {
        var user = new GlideRecord('sys_user');
        if (!userSysId || !user.get(userSysId) || user.getValue('active') !== '1') return 'The chat user is not an active user.';
        var role = new GlideRecord('sys_user_has_role');
        role.addQuery('user', userSysId);
        role.addQuery('role.name', 'IN', McpChatWorker.CHAT_ROLES);
        role.setLimit(1);
        role.query();
        return role.next() ? '' : 'You no longer have the x_1040823_mcp_now.chat role.';
    },

    /** The chatting user, for update set descriptions, work notes and run logs written on the target. */
    _caller: function (userSysId) {
        var user = new GlideRecord('sys_user');
        if (!user.get(userSysId)) return { user_name: '', name: '' };
        return { user_name: String(user.getValue('user_name') || ''), name: String(user.getValue('name') || '') };
    },

    _effort: function () {
        var value = String(gs.getProperty(McpChatWorker.PROPS.effort, this.m.DEFAULT_EFFORT) || '').trim();
        return this.m.EFFORTS.indexOf(value) >= 0 ? value : this.m.DEFAULT_EFFORT;
    },

    /** Null, or why the user's daily token cap stops this call. Counts input + cache writes + output since midnight. */
    _budgetRefusal: function (userSysId) {
        var cap = McpChatWorker.intProperty(McpChatWorker.PROPS.dailyCap, 2000000, 0, 1000000000);
        if (!cap) return null;
        var agg = new GlideAggregate(McpChatStore.MESSAGE);
        agg.addQuery('chat.user', userSysId);
        agg.addQuery('sys_created_on', '>=', gs.beginningOfToday());
        agg.addAggregate('SUM', 'input_tokens');
        agg.addAggregate('SUM', 'cache_write_tokens');
        agg.addAggregate('SUM', 'output_tokens');
        agg.setGroup(false);
        agg.query();
        var used = 0;
        if (agg.next()) {
            used = (Number(agg.getAggregate('SUM', 'input_tokens')) || 0) +
                (Number(agg.getAggregate('SUM', 'cache_write_tokens')) || 0) +
                (Number(agg.getAggregate('SUM', 'output_tokens')) || 0);
        }
        return used >= cap ? 'You have used your daily chat allowance (' + cap + ' tokens). It resets at midnight.' : null;
    },

    type: 'McpChatWorker',
};
