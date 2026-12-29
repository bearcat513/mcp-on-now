/**
 * The chat Script Includes (McpChat, McpChatWorker, McpChatStore, McpAnthropicClient) with the real audit and
 * transaction logs, against an in-memory instance, a scripted Messages API and a mocked target.
 * The background job is run by hand: each test calls the worker for the event the API queued.
 */
import { beforeEach, describe, expect, test } from 'bun:test'
import * as bridge from '../src/server/bridge.ts'
import { FakeInstance, loadScriptIncludes } from './fake-glide.ts'
import { baseRow, metadataRoutes, mockServiceNow, SYS_ID } from './mock-servicenow.ts'

const CHAT_ROLE = 'x_1040823_mcp_now.chat'
const user = { sys_id: SYS_ID, user_name: 'agent', name: 'Agent Account' }
const ALIAS = '0123456789abcdef0123456789abcdef'
const ALIAS2 = 'fedcba9876543210fedcba9876543210'

let inst: FakeInstance
let si: Record<string, any>
let target: ReturnType<typeof mockServiceNow>
let me: string

function setup(fields: Record<string, unknown> = {}) {
    inst = new FakeInstance()
    me = inst.insert('sys_user', { user_name: 'ada', name: 'Ada Lovelace', active: true })
    inst.userId = me
    const role = inst.insert('sys_user_role', { name: CHAT_ROLE })
    inst.insert('sys_user_has_role', { user: me, role })
    inst.insert('x_1040823_mcp_now_target', {
        ...baseRow,
        sys_id: undefined,
        active: true,
        read_only: false,
        writable_tables: 'incident',
        write_tools: 'generic',
        chat_credential_alias: ALIAS,
        ...fields,
    })
    inst.apiKeys[ALIAS] = 'sk-ant-test'

    target = mockServiceNow({
        ...metadataRoutes,
        '/api/now/table/sys_user': [user],
        '/api/now/table/sys_user_grmember': [],
        [`PATCH /api/now/table/incident/${SYS_ID}`]: { number: 'INC0010001' },
    })
    function McpTargetClient(this: any, _url: string, _auth: unknown, _timeout: number, _staging: unknown, log: any) {
        this.client = () =>
            bridge.withTraffic((path, opts, seen) => {
                seen.status = 200
                return target.sn(path, opts)
            }, log)
    }
    si = loadScriptIncludes(
        inst,
        ['mcp-handler', 'mcp-target-config', 'mcp-audit-log', 'mcp-transaction-log', 'mcp-staging', 'mcp-anthropic-client', 'mcp-chat-store', 'mcp-chat-worker', 'mcp-chat'],
        { McpModules: { get: () => bridge }, McpTargetClient },
        ['McpChat', 'McpChatWorker', 'McpChatStore'],
    )
}

/** Calls a chat route like the Scripted REST route script does; returns the status and parsed body. */
function api(action: string, opts: { chat?: string; call?: string; body?: unknown; query?: Record<string, string[]> } = {}) {
    const r = { status: 0, text: '' }
    new si.McpChat().handle(
        action,
        { pathParams: { chat: opts.chat, call: opts.call }, queryParams: opts.query ?? {}, body: { data: opts.body } },
        {
            setStatus: (s: number) => (r.status = s),
            setContentType: () => {},
            getStreamWriter: () => ({ writeString: (s: string) => (r.text += s) }),
        },
    )
    return { status: r.status, body: JSON.parse(r.text) }
}

/** Runs the background job for the last queued event, like the script action. */
function runWorker() {
    const event = inst.events.at(-1)!
    expect(event.name).toBe('x_1040823_mcp_now.chat.turn')
    new si.McpChatWorker().run(event.parm1, event.parm2)
}

const usage = { input_tokens: 500, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const answer = (stop_reason: string, content: unknown[]) => () => ({
    status: 200,
    body: { id: `msg_${inst.modelRequests.length}`, type: 'message', role: 'assistant', model: 'claude-sonnet-5-6', content, stop_reason, stop_details: null, usage },
})

function newChat(profile = 'default', targetName = 'dev1') {
    const res = api('createChat', { body: { target: targetName, profile } })
    expect(res.status).toBe(201)
    return res.body.chat.sys_id as string
}

beforeEach(() => setup())

describe('chat API and worker', () => {
    test('GET /targets lists targets with their profiles and whether the chat is set up for each', () => {
        inst.insert('x_1040823_mcp_now_target', { ...baseRow, sys_id: undefined, name: 'dev2', active: true })
        const res = api('listTargets')
        expect(res.status).toBe(200)
        expect(res.body).not.toHaveProperty('problem')
        expect(res.body.targets.map((t: any) => t.name)).toEqual(['dev1', 'dev2'])
        expect(res.body.targets[0].problem).toBe('')
        expect(res.body.targets[0].profiles.find((p: any) => p.name === 'itsm').writes).toBe(true)
        expect(res.body.targets[1].problem).toContain('not set up for target "dev2"')
    })

    test('each target calls the API with the key from its own credential alias', () => {
        inst.insert('x_1040823_mcp_now_target', { ...baseRow, sys_id: undefined, name: 'dev2', active: true, chat_credential_alias: ALIAS2 })
        inst.apiKeys[ALIAS2] = 'sk-ant-dev2'
        for (const name of ['dev1', 'dev2']) {
            const chat = newChat('default', name)
            inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'Hi.' }]))
            api('sendMessage', { chat, body: { text: 'hi' } })
            runWorker()
        }
        expect(inst.modelRequests.map((r) => r.headers['x-api-key'])).toEqual(['sk-ant-test', 'sk-ant-dev2'])
    })

    test('a target without a credential alias refuses messages; an alias without a key fails the turn', () => {
        const chat = newChat()
        const row = inst.rows('x_1040823_mcp_now_target')[0]!
        row.chat_credential_alias = ''
        const refused = api('sendMessage', { chat, body: { text: 'hi' } })
        expect(refused.status).toBe(503)
        expect(refused.body.error.message).toContain('not set up for target "dev1"')
        expect(api('retry', { chat }).status).toBe(503)

        row.chat_credential_alias = ALIAS2 // an alias with no API Key credential
        expect(api('sendMessage', { chat, body: { text: 'hi' } }).status).toBe(200)
        runWorker()
        expect(api('getChat', { chat }).body.chat).toMatchObject({ state: 'error', notice: expect.stringContaining('No API key found') })
        expect(inst.modelRequests).toHaveLength(0)
    })

    test('a read-only question: message → worker → tool → answer, audited as the chatting user', () => {
        const chat = newChat()
        inst.modelReplies.push(
            answer('tool_use', [{ type: 'thinking', thinking: '', signature: 's1' }, { type: 'tool_use', id: 'tu1', name: 'sn_whoami', input: {} }]),
            answer('end_turn', [{ type: 'text', text: 'You are **agent** (${name} stays intact).' }]),
        )
        const sent = api('sendMessage', { chat, body: { text: 'Who am I on dev1? ${name}' } })
        expect(sent.status).toBe(200)
        expect(sent.body.chat.state).toBe('running')
        expect(sent.body.chat.title).toBe('Who am I on dev1? ${name}')

        runWorker()

        // The API request: key header, beta header, ${} escaped on the wire, no thinking field.
        const req = inst.modelRequests[0]!
        expect(req.headers['x-api-key']).toBe('sk-ant-test')
        expect(req.headers['anthropic-beta']).toBe('server-side-fallback-2026-07-01')
        expect(req.body).not.toContain('${')
        expect(req.json.messages[0].content).toEqual([{ type: 'text', text: 'Who am I on dev1? ${name}' }])
        expect(req.json.model).toBe('claude-sonnet-5-6')
        expect(req.json).not.toHaveProperty('thinking')
        expect(req.json.system[0].text).toContain('"dev1"')
        // The second request replays the assistant turn unchanged, then the tool result.
        const second = inst.modelRequests[1]!.json.messages
        expect(second[1].content[0]).toEqual({ type: 'thinking', thinking: '', signature: 's1' })
        expect(second[2].content[0].tool_use_id).toBe('tu1')
        expect(JSON.parse(second[2].content[0].content).user_name).toBe('agent')
        // Both requests send the same tools and system prompt (cacheable, and the history check passes).
        expect(inst.modelRequests[1]!.json.tools).toEqual(req.json.tools)

        const view = api('getChat', { chat })
        expect(view.body.chat.state).toBe('idle')
        expect(view.body.chat.tokens.input).toBe(1000)
        expect(view.body.messages.map((m: any) => m.role)).toEqual(['user', 'assistant', 'assistant'])
        expect(view.body.messages[1].parts).toEqual([{ type: 'tool_use', id: 'tu1', name: 'sn_whoami' }])
        expect(view.body.messages[2].parts[0].text).toContain('${name} stays intact')
        expect(view.body.calls).toHaveLength(1)
        expect(view.body.calls[0]).toMatchObject({ id: 'tu1', name: 'sn_whoami', decision: 'auto', done: true, isError: false })

        const audits = inst.rows('x_1040823_mcp_now_audit')
        expect(audits).toHaveLength(1)
        expect(audits[0]).toMatchObject({ user: me, tool: 'sn_whoami', profile: 'default' })
        const transactions = inst.rows('x_1040823_mcp_now_transaction')
        expect(transactions.length).toBeGreaterThan(0)
        expect(transactions.every((t) => t.user === me && t.audit === audits[0]!.sys_id)).toBe(true)
        expect(audits[0]!.correlation_id).toBe(inst.rows('x_1040823_mcp_now_chat')[0]!.last_correlation_id)
    })

    test('a write waits for approval; approving resumes the turn and runs it', () => {
        const chat = newChat()
        inst.modelReplies.push(
            answer('tool_use', [
                { type: 'text', text: 'I will add a work note to INC0010001.' },
                { type: 'tool_use', id: 'w1', name: 'sn_update_record', input: { table: 'incident', sys_id: SYS_ID, values: { work_notes: 'checked' } } },
            ]),
        )
        api('sendMessage', { chat, body: { text: 'note it' } })
        runWorker()
        let view = api('getChat', { chat })
        expect(view.body.chat.state).toBe('awaiting_approval')
        expect(view.body.calls[0]).toMatchObject({ id: 'w1', needsApproval: true, decision: 'pending', done: false })
        expect(target.calls.some((c) => c.method === 'PATCH')).toBe(false)

        // Can't send a message while a call waits.
        expect(api('sendMessage', { chat, body: { text: 'hello?' } }).status).toBe(409)
        // Unknown calls and bad decisions are refused.
        expect(api('decide', { chat, call: 'nope', body: { decision: 'approve' } }).status).toBe(404)
        expect(api('decide', { chat, call: 'w1', body: { decision: 'maybe' } }).status).toBe(400)

        const events = inst.events.length
        const decided = api('decide', { chat, call: 'w1', body: { decision: 'approve' } })
        expect(decided.status).toBe(200)
        expect(decided.body.chat.state).toBe('running')
        expect(inst.events.length).toBe(events + 1)

        inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'Done.' }]))
        runWorker()
        expect(target.calls.filter((c) => c.method === 'PATCH')).toHaveLength(1)
        view = api('getChat', { chat })
        expect(view.body.chat.state).toBe('idle')
        expect(view.body.calls[0]).toMatchObject({ decision: 'approved', done: true, decidedBy: 'Ada Lovelace' })
        const audit = inst.rows('x_1040823_mcp_now_audit').find((a) => a.tool === 'sn_update_record')!
        expect(audit).toMatchObject({ user: me, record_sys_id: SYS_ID, fields: 'work_notes' })
        expect(inst.rows('x_1040823_mcp_now_chat_call')[0]!.audit).toBe(audit.sys_id)
    })

    test('rejecting a write tells the model; cancel while waiting answers the call with the next message', () => {
        const chat = newChat()
        const write = { type: 'tool_use', id: 'w1', name: 'sn_update_record', input: { table: 'incident', sys_id: SYS_ID, values: { work_notes: 'x' } } }
        inst.modelReplies.push(answer('tool_use', [write]))
        api('sendMessage', { chat, body: { text: 'note it' } })
        runWorker()
        api('decide', { chat, call: 'w1', body: { decision: 'reject' } })
        inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'Left it alone.' }]))
        runWorker()
        const results = inst.modelRequests[1]!.json.messages[2].content
        expect(results).toEqual([{ type: 'tool_result', tool_use_id: 'w1', content: expect.stringContaining('declined'), is_error: true }])
        expect(inst.rows('x_1040823_mcp_now_audit').at(-1)).toMatchObject({ tool: 'sn_update_record', error_kind: 'declined', is_error: '1' })

        // Second write: cancel instead of deciding.
        inst.modelReplies.push(answer('tool_use', [{ ...write, id: 'w2' }]))
        api('sendMessage', { chat, body: { text: 'again' } })
        runWorker()
        const cancelled = api('cancel', { chat })
        expect(cancelled.body.chat.state).toBe('idle')
        inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'OK.' }]))
        api('sendMessage', { chat, body: { text: 'never mind' } })
        runWorker()
        const last = inst.modelRequests.at(-1)!.json.messages.at(-1)
        expect(last.content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'w2', is_error: true })
        expect(last.content[1]).toEqual({ type: 'text', text: 'never mind' })
        expect(target.calls.some((c) => c.method === 'PATCH')).toBe(false)
    })

    test('a cancelled or superseded run writes nothing', () => {
        const chat = newChat()
        api('sendMessage', { chat, body: { text: 'hi' } })
        const stale = inst.events.at(-1)!
        api('cancel', { chat })
        new si.McpChatWorker().run(stale.parm1, stale.parm2)
        expect(inst.modelRequests).toHaveLength(0)
        expect(api('getChat', { chat }).body.chat.state).toBe('idle')
    })

    test('API errors end in the error state with a notice; retry runs the turn again', () => {
        const chat = newChat()
        inst.modelReplies.push(() => ({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } }))
        api('sendMessage', { chat, body: { text: 'hi' } })
        runWorker()
        let view = api('getChat', { chat })
        expect(view.body.chat.state).toBe('error')
        expect(view.body.chat.notice).toContain('invalid x-api-key')
        expect(view.body.messages.at(-1)).toMatchObject({ role: 'notice' })

        inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'Hello.' }]))
        expect(api('retry', { chat }).status).toBe(200)
        runWorker()
        view = api('getChat', { chat })
        expect(view.body.chat.state).toBe('idle')
        // The retry sent the same history: one user message, no duplicate.
        expect(inst.modelRequests.at(-1)!.json.messages).toHaveLength(1)
    })

    test('the worker checks the role and the target again when it starts', () => {
        const chat = newChat()
        api('sendMessage', { chat, body: { text: 'hi' } })
        inst.tables.set('sys_user_has_role', [])
        runWorker()
        expect(api('getChat', { chat }).body.chat).toMatchObject({ state: 'error', notice: expect.stringContaining('no longer have') })
        expect(inst.modelRequests).toHaveLength(0)
    })

    test('a changed target configuration stops an existing chat', () => {
        const chat = newChat()
        inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'Hi.' }]))
        api('sendMessage', { chat, body: { text: 'hi' } })
        runWorker()
        inst.rows('x_1040823_mcp_now_target')[0]!.write_tools = 'generic,comments'
        api('sendMessage', { chat, body: { text: 'again' } })
        runWorker()
        expect(api('getChat', { chat }).body.chat.notice).toContain('configuration changed')
        expect(inst.modelRequests).toHaveLength(1)
    })

    test('the daily token cap stops new model calls', () => {
        inst.props['x_1040823_mcp_now.chat_daily_token_cap'] = '1000'
        const chat = newChat()
        inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'Hi.' }]))
        api('sendMessage', { chat, body: { text: 'one' } })
        runWorker()
        inst.modelReplies.push(answer('end_turn', [{ type: 'text', text: 'Hi.' }]))
        api('sendMessage', { chat, body: { text: 'two' } })
        runWorker()
        api('sendMessage', { chat, body: { text: 'three' } })
        runWorker()
        expect(inst.modelRequests).toHaveLength(2)
        expect(api('getChat', { chat }).body.chat.notice).toContain('daily chat allowance')
    })

    test('chats are private: another user gets 404s; bad input gets 400s', () => {
        const chat = newChat()
        expect(api('createChat', { body: { target: 'dev1', profile: 'nope' } }).status).toBe(404)
        expect(api('createChat', { body: {} }).status).toBe(400)
        expect(api('sendMessage', { chat, body: { text: '' } }).status).toBe(400)
        inst.userId = inst.insert('sys_user', { user_name: 'eve', name: 'Eve', active: true })
        expect(api('getChat', { chat }).status).toBe(404)
        expect(api('sendMessage', { chat, body: { text: 'hi' } }).status).toBe(404)
        expect(api('listChats').body.chats).toHaveLength(0)
    })

    test('polling returns only new messages and calls changed since the last poll', () => {
        const chat = newChat()
        inst.modelReplies.push(
            answer('tool_use', [{ type: 'tool_use', id: 'tu1', name: 'sn_whoami', input: {} }]),
            answer('end_turn', [{ type: 'text', text: 'Hi.' }]),
        )
        api('sendMessage', { chat, body: { text: 'hi' } })
        const first = api('getChat', { chat })
        expect(first.body.messages).toHaveLength(1)
        runWorker()
        const next = api('getChat', { chat, query: { after: [String(first.body.lastSequence)], since: [first.body.now] } })
        expect(next.body.messages.map((m: any) => m.role)).toEqual(['assistant', 'assistant'])
        expect(next.body.calls).toHaveLength(1)
        const idle = api('getChat', { chat, query: { after: [String(next.body.lastSequence)], since: [next.body.now] } })
        expect(idle.body.messages).toHaveLength(0)
    })

    test('the dev profile is refused on a production target', () => {
        setup({ environment: 'production' })
        expect(api('createChat', { body: { target: 'dev1', profile: 'dev' } }).status).toBe(403)
    })
})
