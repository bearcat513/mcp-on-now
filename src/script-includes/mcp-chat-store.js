/**
 * The chat tables for one chat: x_1040823_mcp_now_chat (the conversation), x_1040823_mcp_now_chat_message (each API
 * message, its content stored exactly as sent or returned) and x_1040823_mcp_now_chat_call (each tool call, its
 * decision and result). Used by McpChat (the page's API) and McpChatWorker (the background turn).
 *
 * Messages with role "notice" are shown on the page but never sent to the model.
 */
var McpChatStore = Class.create();

McpChatStore.CHAT = 'x_1040823_mcp_now_chat';
McpChatStore.MESSAGE = 'x_1040823_mcp_now_chat_message';
McpChatStore.CALL = 'x_1040823_mcp_now_chat_call';
McpChatStore.MAX_CALLS = 500;
McpChatStore.MAX_MESSAGES = 500;

McpChatStore.parse = function (text, fallback) {
    if (text === null || text === undefined || text === '') return fallback;
    try {
        return JSON.parse(String(text));
    } catch (e) {
        return fallback;
    }
};

McpChatStore.prototype = {
    initialize: function (chatSysId) {
        this.chatSysId = String(chatSysId || '');
        this.m = McpModules.get();
    },

    /** A fresh GlideRecord of the chat, or null. */
    chat: function () {
        var gr = new GlideRecord(McpChatStore.CHAT);
        return this.chatSysId && gr.get(this.chatSysId) ? gr : null;
    },

    runToken: function () {
        var gr = this.chat();
        return gr ? String(gr.getValue('run_token') || '') : '';
    },

    // -----------------------------------------------------------------------
    // Messages

    nextSequence: function () {
        var gr = new GlideRecord(McpChatStore.MESSAGE);
        gr.addQuery('chat', this.chatSysId);
        gr.orderByDesc('sequence');
        gr.setLimit(1);
        gr.query();
        return gr.next() ? Number(gr.getValue('sequence')) + 1 : 1;
    },

    /**
     * Appends a message; returns its sys_id. `content` is stored as JSON exactly as given.
     * extra: { stopReason, model, responseId, correlationId, usage }.
     */
    addMessage: function (role, content, extra) {
        extra = extra || {};
        var gr = new GlideRecord(McpChatStore.MESSAGE);
        gr.initialize();
        gr.setValue('chat', this.chatSysId);
        gr.setValue('sequence', this.nextSequence());
        gr.setValue('role', role);
        gr.setValue('content_json', JSON.stringify(content));
        if (extra.stopReason) gr.setValue('stop_reason', String(extra.stopReason).slice(0, 40));
        if (extra.model) gr.setValue('model', String(extra.model).slice(0, 60));
        if (extra.responseId) gr.setValue('response_id', String(extra.responseId).slice(0, 80));
        if (extra.correlationId) gr.setValue('correlation_id', extra.correlationId);
        var u = extra.usage;
        if (u) {
            gr.setValue('input_tokens', u.input_tokens);
            gr.setValue('output_tokens', u.output_tokens);
            gr.setValue('cache_read_tokens', u.cache_read_input_tokens);
            gr.setValue('cache_write_tokens', u.cache_creation_input_tokens);
        }
        var id = gr.insert();
        if (!id) throw new Error('Could not save the chat message');
        return String(id);
    },

    addNotice: function (text) {
        return this.addMessage('notice', String(text));
    },

    /** Adds a response's usage to the chat's totals and records its prompt size. */
    addUsage: function (usage, contextTokens) {
        var gr = this.chat();
        if (!gr) return;
        var add = function (field, n) {
            gr.setValue(field, (Number(gr.getValue(field)) || 0) + (Number(n) || 0));
        };
        add('input_tokens', usage.input_tokens);
        add('output_tokens', usage.output_tokens);
        add('cache_read_tokens', usage.cache_read_input_tokens);
        add('cache_write_tokens', usage.cache_creation_input_tokens);
        gr.setValue('last_context_tokens', contextTokens);
        gr.update();
    },

    /**
     * What the loop needs to run a turn: { messages, calls, resume, lastContextTokens } plus lastAssistantSysId,
     * the message the open calls belong to.
     */
    loadState: function () {
        var messages = [];
        var last = null;
        var gr = new GlideRecord(McpChatStore.MESSAGE);
        gr.addQuery('chat', this.chatSysId);
        gr.addQuery('role', 'IN', 'user,assistant');
        gr.orderBy('sequence');
        gr.query();
        while (gr.next()) {
            var role = String(gr.getValue('role'));
            messages.push({ role: role, content: McpChatStore.parse(gr.getValue('content_json'), []) });
            last = { role: role, sysId: String(gr.getUniqueValue()), stopReason: String(gr.getValue('stop_reason') || '') };
        }
        var lastAssistant = last && last.role === 'assistant' ? last : null;
        var chat = this.chat();
        return {
            messages: messages,
            calls: lastAssistant ? this.callsFor(lastAssistant.sysId) : [],
            resume: Boolean(lastAssistant && lastAssistant.stopReason === 'pause_turn'),
            lastContextTokens: chat ? Number(chat.getValue('last_context_tokens')) || 0 : 0,
            lastAssistantSysId: lastAssistant ? lastAssistant.sysId : '',
        };
    },

    /** The calls of the last API message if it is an assistant message whose results haven't been sent. */
    openCalls: function () {
        var state = this.loadState();
        return { calls: state.calls, messageSysId: state.lastAssistantSysId };
    },

    // -----------------------------------------------------------------------
    // Tool calls

    /** The loop's ToolCall objects for one assistant message, in call order. */
    callsFor: function (messageSysId) {
        var calls = [];
        var gr = new GlideRecord(McpChatStore.CALL);
        gr.addQuery('message', messageSysId);
        gr.orderBy('order');
        gr.query();
        while (gr.next()) {
            var call = {
                id: String(gr.getValue('tool_use_id')),
                name: String(gr.getValue('tool') || ''),
                input: McpChatStore.parse(gr.getValue('input_json'), {}),
                needsApproval: gr.getValue('needs_approval') === '1',
                decision: String(gr.getValue('decision') || 'auto'),
            };
            if (gr.getValue('done') === '1') call.result = { content: String(gr.getValue('result_text') || ''), isError: gr.getValue('is_error') === '1' };
            calls.push(call);
        }
        return calls;
    },

    /** Inserts or updates calls (by tool_use_id). New calls belong to `messageSysId`. auditIds: tool_use_id → audit sys_id. */
    saveCalls: function (messageSysId, calls, auditIds) {
        auditIds = auditIds || {};
        for (var i = 0; i < calls.length; i++) {
            var c = calls[i];
            var gr = new GlideRecord(McpChatStore.CALL);
            gr.addQuery('chat', this.chatSysId);
            gr.addQuery('tool_use_id', c.id);
            gr.setLimit(1);
            gr.query();
            var exists = gr.next();
            if (!exists) {
                gr.initialize();
                gr.setValue('chat', this.chatSysId);
                gr.setValue('message', messageSysId);
                gr.setValue('order', this._nextOrder(messageSysId));
                gr.setValue('tool_use_id', String(c.id).slice(0, 80));
                gr.setValue('tool', String(c.name).slice(0, 100));
                gr.setValue('input_json', JSON.stringify(c.input === undefined ? {} : c.input));
                gr.setValue('needs_approval', Boolean(c.needsApproval));
            }
            gr.setValue('decision', c.decision);
            if (c.result) {
                gr.setValue('done', true);
                gr.setValue('is_error', Boolean(c.result.isError));
                gr.setValue('result_text', c.result.content);
            }
            if (auditIds[c.id]) gr.setValue('audit', auditIds[c.id]);
            if (exists) gr.update();
            else gr.insert();
        }
    },

    _nextOrder: function (messageSysId) {
        var gr = new GlideAggregate(McpChatStore.CALL);
        gr.addQuery('message', messageSysId);
        gr.addAggregate('COUNT');
        gr.query();
        return gr.next() ? Number(gr.getAggregate('COUNT')) : 0;
    },

    /** The pending call with this tool_use_id, as a GlideRecord, or null. */
    pendingCall: function (toolUseId) {
        var gr = new GlideRecord(McpChatStore.CALL);
        gr.addQuery('chat', this.chatSysId);
        gr.addQuery('tool_use_id', toolUseId);
        gr.addQuery('decision', 'pending');
        gr.setLimit(1);
        gr.query();
        return gr.next() ? gr : null;
    },

    decide: function (callGr, decision, userSysId) {
        callGr.setValue('decision', decision);
        callGr.setValue('decided_by', userSysId);
        callGr.setValue('decided_at', new GlideDateTime().getValue());
        callGr.update();
    },

    pendingCount: function () {
        var gr = new GlideAggregate(McpChatStore.CALL);
        gr.addQuery('chat', this.chatSysId);
        gr.addQuery('decision', 'pending');
        gr.addAggregate('COUNT');
        gr.query();
        return gr.next() ? Number(gr.getAggregate('COUNT')) : 0;
    },

    /** Marks every call still waiting for the user as cancelled (its result is sent with the next message). */
    cancelPending: function (userSysId) {
        var gr = new GlideRecord(McpChatStore.CALL);
        gr.addQuery('chat', this.chatSysId);
        gr.addQuery('decision', 'pending');
        gr.query();
        while (gr.next()) this.decide(gr, 'cancelled', userSysId);
    },

    // -----------------------------------------------------------------------
    // What the page renders

    summary: function (gr) {
        gr = gr || this.chat();
        if (!gr) return null;
        var n = function (field) {
            return Number(gr.getValue(field)) || 0;
        };
        var readOnly = String(gr.target.read_only);
        return {
            sys_id: String(gr.getUniqueValue()),
            title: String(gr.getValue('title') || ''),
            target: String(gr.target.name || ''),
            environment: String(gr.target.environment || ''),
            readOnly: !(readOnly === 'false' || readOnly === '0'),
            profile: String(gr.getValue('profile') || ''),
            state: String(gr.getValue('state') || 'idle'),
            notice: String(gr.getValue('notice') || ''),
            model: String(gr.getValue('model') || ''),
            updated: String(gr.getValue('sys_updated_on') || ''),
            correlationId: String(gr.getValue('last_correlation_id') || ''),
            tokens: {
                input: n('input_tokens'),
                output: n('output_tokens'),
                cacheRead: n('cache_read_tokens'),
                cacheWrite: n('cache_write_tokens'),
                lastPrompt: n('last_context_tokens'),
            },
        };
    },

    /** Messages after `after` (a sequence number), as the page renders them. */
    messagesAfter: function (after, upTo) {
        var out = [];
        var gr = new GlideRecord(McpChatStore.MESSAGE);
        gr.addQuery('chat', this.chatSysId);
        gr.addQuery('sequence', '>', after);
        if (upTo !== undefined) gr.addQuery('sequence', '<=', upTo);
        gr.orderBy('sequence');
        gr.setLimit(McpChatStore.MAX_MESSAGES);
        gr.query();
        while (gr.next()) {
            var role = String(gr.getValue('role'));
            var parts = this.m.messageParts(role, McpChatStore.parse(gr.getValue('content_json'), []));
            // A message holding only tool results has nothing to show: its calls are on the cards.
            if (!parts.length) continue;
            out.push({ sequence: Number(gr.getValue('sequence')), role: role, parts: parts, created: String(gr.getValue('sys_created_on')) });
        }
        return out;
    },

    /** The last message sequence (to poll from), 0 for none. */
    lastSequence: function () {
        return this.nextSequence() - 1;
    },

    /** Calls changed at or after `since` (a GlideDateTime value), or all of them, for the call cards. */
    callsSince: function (since) {
        var out = [];
        var gr = new GlideRecord(McpChatStore.CALL);
        gr.addQuery('chat', this.chatSysId);
        if (since) gr.addQuery('sys_updated_on', '>=', since);
        gr.orderBy('sys_created_on');
        gr.orderBy('order');
        gr.setLimit(McpChatStore.MAX_CALLS);
        gr.query();
        while (gr.next()) {
            out.push({
                id: String(gr.getValue('tool_use_id')),
                name: String(gr.getValue('tool') || ''),
                input: McpChatStore.parse(gr.getValue('input_json'), {}),
                needsApproval: gr.getValue('needs_approval') === '1',
                decision: String(gr.getValue('decision') || 'auto'),
                done: gr.getValue('done') === '1',
                isError: gr.getValue('is_error') === '1',
                preview: this.m.preview(String(gr.getValue('result_text') || '')),
                decidedBy: String(gr.getDisplayValue('decided_by') || ''),
                decidedAt: String(gr.getValue('decided_at') || ''),
            });
        }
        return out;
    },

    type: 'McpChatStore',
};
