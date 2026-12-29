import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import * as bridge from '../src/server/bridge.ts'
import { baseRow } from './mock-servicenow.ts'

const source = readFileSync(new URL('../src/script-includes/mcp-handler.js', import.meta.url), 'utf8')

/** Runs the McpHandler Script Include with stand-ins for the platform and the other Script Includes. */
function loadHandler(row: Record<string, unknown> = {}) {
    const Class = { create: () => function (this: any, ...args: unknown[]) { this.initialize?.(...args) } }
    const gs = {
        generateGUID: () => 'corr-1',
        getUserID: () => 'u1',
        getUserName: () => 'tester',
        getUserDisplayName: () => 'Tester',
        getProperty: (_: string, fallback: string) => fallback,
        error: () => {},
    }
    const McpModules = { get: () => bridge }
    function McpTargetConfig(this: any) { this.load = () => ({ ...baseRow, ...row }) }
    function McpTransactionLog(this: any) { this.write = () => {} }
    function McpAuditLog(this: any) { this.write = () => '' }
    function McpStaging(this: any) { this.dispose = () => {} }
    function McpTargetClient(this: any) { this.client = () => () => { throw new Error('no target calls expected') } }
    return new Function(
        'Class', 'gs', 'McpModules', 'McpTargetConfig', 'McpTransactionLog', 'McpAuditLog', 'McpStaging', 'McpTargetClient',
        `${source}\nreturn McpHandler;`,
    )(Class, gs, McpModules, McpTargetConfig, McpTransactionLog, McpAuditLog, McpStaging, McpTargetClient)
}

/** Like ServiceNow's request body: dataString consumes the stream, so only the first read sees the text. */
function onceBody(text: string) {
    let read = false
    return {
        get dataString() {
            if (read) return ''
            read = true
            return text
        },
    }
}

function response() {
    const r = { status: 0, headers: {} as Record<string, string>, text: '' }
    return {
        r,
        setStatus: (s: number) => { r.status = s },
        setHeader: (k: string, v: string) => { r.headers[k] = v },
        setContentType: () => {},
        getStreamWriter: () => ({ writeString: (s: string) => { r.text += s } }),
    }
}

describe('McpHandler Script Include', () => {
    test('reads a once-only request body and answers initialize', () => {
        const McpHandler = loadHandler()
        const res = response()
        const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } })
        const profile = 'default'
        new McpHandler().post({ pathParams: { target: baseRow.name, profile }, body: onceBody(body) }, res)
        const reply = JSON.parse(res.r.text)
        expect(reply.error).toBeUndefined()
        expect(res.r.status).toBe(200)
        expect(reply.id).toBe(1)
        expect(reply.result.serverInfo).toBeDefined()
    })

    test('refuses the dev profile on a production target with 403', () => {
        const McpHandler = loadHandler({ environment: 'production' })
        const res = response()
        new McpHandler().post({ pathParams: { target: baseRow.name, profile: 'dev' }, body: onceBody('{}') }, res)
        expect(res.r.status).toBe(403)
        expect(JSON.parse(res.r.text).error.message).toMatch(/never served on a production target/)
    })
})
