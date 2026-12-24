import { describe, expect, test } from 'bun:test'
import { parseTarget } from '../src/server/config.ts'
import { serviceNowError } from '../src/server/errors.ts'
import { handleRpc } from '../src/server/mcp/dispatch.ts'
import { buildServer } from '../src/server/mcp/server.ts'
import { makeTrafficLog, summarize, utf8Bytes, withTraffic, type TransactionRow } from '../src/server/traffic.ts'
import { baseRow, mockServiceNow, SYS_ID } from './mock-servicenow.ts'

describe('summarize', () => {
    test('a read: path without query string, parameter names only, records counted', () => {
        const row = summarize(
            {
                path: '/api/now/table/incident?x=1',
                opts: { params: { sysparm_query: 'caller_id=Abel Tuter', sysparm_limit: 5, sysparm_offset: undefined } },
                status: 200,
                responseBytes: 120,
                responseType: 'application/json;charset=UTF-8',
                ms: 42,
                result: [{}, {}, {}],
            },
            1,
        )
        expect(row).toEqual({
            sequence: 1,
            method: 'GET',
            path: '/api/now/table/incident',
            params: 'sysparm_query,sysparm_limit',
            request_kind: 'none',
            request_bytes: 0,
            request_fields: '',
            status: 200,
            response_kind: 'json',
            response_bytes: 120,
            records: 3,
            ms: 42,
            is_error: false,
            error_kind: '',
            error_message: '',
        })
        expect(JSON.stringify(row)).not.toContain('Abel')
    })

    test('a write: JSON body field names and size, never values', () => {
        const body = { short_description: 'secret text', work_notes: 'é' }
        const row = summarize({ path: `/api/now/table/incident/${SYS_ID}`, opts: { method: 'PATCH', body }, status: 200, ms: 1, result: { sys_id: SYS_ID } }, 2)
        expect(row).toMatchObject({ method: 'PATCH', request_kind: 'json', request_fields: 'short_description,work_notes', records: 1 })
        expect(row.request_bytes).toBe(utf8Bytes(JSON.stringify(body)))
        expect(JSON.stringify(row)).not.toContain('secret')
    })

    test('a failure keeps the status, kind and message', () => {
        const row = summarize({ path: '/api/now/table/problem', opts: {}, status: 403, ms: 3, error: serviceNowError(403, 'ServiceNow 403: nope') }, 1)
        expect(row).toMatchObject({ status: 403, is_error: true, error_kind: 'acl', error_message: 'ServiceNow 403: nope' })
        expect(row.records).toBeUndefined()
    })

    test('no response is status 0 with a transport kind', () => {
        const row = summarize({ path: '/x', opts: {}, status: 0, ms: 30000, error: serviceNowError(0, 'timed out', true) }, 1)
        expect(row).toMatchObject({ status: 0, is_error: true, error_kind: 'timeout', response_kind: 'none' })
    })

    test('binary uploads and downloads', () => {
        const up = summarize(
            { path: '/api/now/attachment/file', opts: { method: 'POST', upload: { contentType: 'image/png', base64: 'aGVsbG8=' } }, status: 201, ms: 1, result: {} },
            1,
        )
        expect(up).toMatchObject({ request_kind: 'binary', request_bytes: 5 })
        const staged = summarize({ path: '/a', opts: { method: 'POST', upload: { contentType: 'x', staged: { staged_id: 's', content_type: 'x' } } }, status: 201, ms: 1 }, 1)
        expect(staged.request_kind).toBe('binary')
        expect(staged.request_bytes).toBeUndefined()
        const down = summarize({ path: '/api/now/attachment/1/file', opts: { download: true }, status: 200, responseBytes: 2048, ms: 1, result: { staged_id: 's' } }, 1)
        expect(down).toMatchObject({ response_kind: 'binary', response_bytes: 2048 })
        expect(down.records).toBeUndefined()
    })

    test('long lists and messages are clipped to the column size', () => {
        const params = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`param_${i}`, 1]))
        const row = summarize({ path: '/x', opts: { params }, status: 500, ms: 1, error: serviceNowError(500, 'e'.repeat(5000)) }, 1)
        expect(row.params.length).toBe(1000)
        expect(row.error_message.length).toBe(1000)
    })
})

test('utf8Bytes', () => {
    expect(utf8Bytes('abc')).toBe(3)
    expect(utf8Bytes('é')).toBe(2)
    expect(utf8Bytes('€')).toBe(3)
    expect(utf8Bytes('😀')).toBe(4)
})

describe('withTraffic', () => {
    test('reports returns and throws, and rethrows', () => {
        const log = makeTrafficLog()
        let t = 0
        const sn = withTraffic(
            (path, _opts, seen) => {
                seen.status = path === '/bad' ? 404 : 200
                if (path === '/bad') throw serviceNowError(404, 'ServiceNow 404: No Record found')
                return [1]
            },
            log,
            () => (t += 5),
        )
        expect(sn('/ok')).toEqual([1])
        expect(() => sn('/bad')).toThrow('No Record found')
        const rows = log.drain()
        expect(rows.map((r) => [r.sequence, r.path, r.status, r.is_error, r.error_kind, r.ms])).toEqual([
            [1, '/ok', 200, false, '', 5],
            [2, '/bad', 404, true, 'not_found', 5],
        ])
        expect(log.drain()).toEqual([])
    })
})

describe('transaction rows per tools/call', () => {
    test('a batch: each call drains only its own traffic, sequence runs across the request', () => {
        const mock = mockServiceNow({
            '/api/now/table/sys_db_object': () => ({ body: { result: [{ name: 'incident', 'super_class.name': '' }] } }),
            '/api/now/table/incident': [{ number: 'INC1' }, { number: 'INC2' }],
            '/api/now/table/problem': () => ({ status: 403, body: { error: { message: 'nope' } } }),
        })
        const log = makeTrafficLog()
        const sn = withTraffic((path, opts, seen) => {
            const out = mock.sn(path, opts)
            seen.status = 200
            return out
        }, log)
        const target = parseTarget(baseRow)
        const byCall: Array<{ tool: string; rows: TransactionRow[] }> = []
        handleRpc(
            JSON.stringify([
                { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'sn_query', arguments: { table: 'incident', fields: ['number'] } } },
                { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'sn_query', arguments: { table: 'problem' } } },
            ]),
            {
                server: () => buildServer(sn, target.config),
                onCall: (call) => byCall.push({ tool: call.tool, rows: log.drain() }),
            },
        )
        expect(byCall).toHaveLength(2)
        const [first, second] = byCall
        expect(first!.rows.length).toBeGreaterThan(0)
        expect(first!.rows.at(-1)).toMatchObject({ path: '/api/now/table/incident', records: 2, is_error: false })
        expect(second!.rows.at(-1)).toMatchObject({ path: '/api/now/table/problem', is_error: true, error_kind: 'acl' })
        expect(first!.rows.every((r) => !r.path.includes('problem'))).toBe(true)
        const sequences = [...first!.rows, ...second!.rows].map((r) => r.sequence)
        expect(sequences).toEqual(sequences.map((_, i) => i + 1))
        expect(mock.calls).toHaveLength(sequences.length)
        expect(log.drain()).toEqual([])
    })
})
