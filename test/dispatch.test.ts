import { describe, expect, test } from 'bun:test'
import { PROTOCOL_VERSIONS, RPC } from '../src/server/mcp/dispatch.ts'
import { SERVER_NAME } from '../src/server/mcp/server.ts'
import { PROFILES } from '../src/server/profiles.ts'
import { connect, SYS_ID } from './mock-servicenow.ts'

describe('JSON-RPC dispatch', () => {
    test('initialize echoes a supported protocol version and falls back to the newest', () => {
        const { rpc } = connect({})
        const res = rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '0' } })
        expect(res.result).toMatchObject({
            protocolVersion: '2025-03-26',
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: SERVER_NAME },
        })
        expect(rpc('initialize', { protocolVersion: '1999-01-01' }).result.protocolVersion).toBe(PROTOCOL_VERSIONS[0])
    })

    test('initialize and ping make no calls to the target', () => {
        const { rpc, calls } = connect({})
        rpc('initialize', {})
        expect(rpc('ping').result).toEqual({})
        expect(calls).toHaveLength(0)
    })

    test('notifications and client responses get 202 with no body', () => {
        const { post } = connect({})
        expect(post({ jsonrpc: '2.0', method: 'notifications/initialized' })).toEqual({ status: 202 })
        expect(post({ jsonrpc: '2.0', id: 9, result: {} })).toEqual({ status: 202 })
    })

    test("invalid messages and unknown methods", () => {
        const { post, rpc } = connect({})
        expect(rpc('resources/list').error.code).toBe(RPC.METHOD_NOT_FOUND)
        expect((post({ id: 1, method: 'ping' }).body as any).error.code).toBe(RPC.INVALID_REQUEST)
        expect((post([]).body as any).error.code).toBe(RPC.INVALID_REQUEST)
    })

    test('a body that is not JSON is a 400 parse error', async () => {
        const { handleRpc } = await import('../src/server/mcp/dispatch.ts')
        const reply = handleRpc('{nope', { server: () => ({ tools: [], instructions: '' }) })
        expect(reply.status).toBe(400)
        expect((reply.body as any).error.code).toBe(RPC.PARSE_ERROR)
    })

    test('batches get an array of replies, notifications left out', () => {
        const { post } = connect({})
        const reply = post([
            { jsonrpc: '2.0', id: 1, method: 'ping' },
            { jsonrpc: '2.0', method: 'notifications/initialized' },
            { jsonrpc: '2.0', id: 2, method: 'ping' },
        ])
        expect(reply.status).toBe(200)
        expect((reply.body as any[]).map((r) => r.id)).toEqual([1, 2])
    })

    test('tools/list sends JSON Schema without validator-only keys', () => {
        const { rpc } = connect({})
        const query = rpc('tools/list').result.tools.find((t: any) => t.name === 'sn_query')
        expect(query.inputSchema).toMatchObject({ type: 'object', required: ['table'], additionalProperties: false })
        expect(query.inputSchema.properties.table).toEqual({
            type: 'string',
            pattern: '^[a-z0-9_]{1,80}$',
            description: 'Table name, e.g. incident',
        })
        expect(JSON.stringify(query.inputSchema)).not.toContain('$message')
        expect(query.annotations).toMatchObject({ readOnlyHint: true, title: 'Query records' })
    })

    test('unknown tools are a protocol error; bad arguments are a tool error', () => {
        const { rpc, call, calls, audits } = connect({})
        expect(rpc('tools/call', { name: 'sn_nope', arguments: {} }).error.code).toBe(RPC.INVALID_PARAMS)
        const bad = call('sn_query', { table: 'Incident', limit: 0, colour: 'red' })
        expect(bad.isError).toBe(true)
        expect(bad.text).toContain('Invalid arguments for sn_query')
        expect(bad.text).toContain('table: lowercase table name')
        expect(bad.text).toContain('limit: must be at least 1')
        expect(bad.text).toContain('unknown argument "colour"')
        expect(calls).toHaveLength(0)
        expect(audits.map((a) => [a.tool, a.audit.error_kind])).toEqual([
            ['sn_nope', 'invalid_input'],
            ['sn_query', 'invalid_input'],
        ])
    })

    test('each tools/call is reported for the audit table, writes with field names only', () => {
        const { call, audits } = connect(
            {
                '/api/now/table/sys_db_object': () => ({ body: { result: [{ name: 'incident', 'super_class.name': '' }] } }),
                '/api/now/table/sys_dictionary': () => ({
                    body: { result: [{ name: 'incident', element: 'short_description', 'internal_type.name': 'string', mandatory: 'false', read_only: 'false' }] },
                }),
                [`PATCH /api/now/table/incident/${SYS_ID}`]: { number: 'INC1' },
                '/api/now/table/problem': () => ({ status: 403, body: { error: { message: 'nope' } } }),
            },
            { read_only: false, writable_tables: 'incident' },
        )
        call('sn_update_record', { table: 'incident', sys_id: SYS_ID, values: { short_description: 'secret text' } })
        call('sn_query', { table: 'problem' })
        expect(audits[0]).toMatchObject({ tool: 'sn_update_record', isError: false, audit: { sys_id: SYS_ID, fields: ['short_description'] } })
        expect(JSON.stringify(audits[0]!.audit)).not.toContain('secret text')
        expect(audits[1]).toMatchObject({ tool: 'sn_query', isError: true, audit: { error_kind: 'acl', sn_status: 403 } })
        expect(typeof audits[1]!.audit.ms).toBe('number')
    })

    test('a profile serves its own tools and instructions', () => {
        const { rpc, listTools } = connect({}, {}, 'cmdb')
        expect(listTools()).toEqual([...PROFILES.cmdb.tools!].sort())
        expect(rpc('initialize', {}).result.instructions).toBe(PROFILES.cmdb.instructions)
    })
})
