import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import * as bridge from '../src/server/bridge.ts'
import { endpoint, jsonBody, needsStaging, queryString } from '../src/server/outbound.ts'

describe('outbound encoding (RESTMessageV2 drops ${…})', () => {
    test('JSON bodies escape $ and still parse to the same value', () => {
        const value = { template: '<h2>${Chess}</h2>', script: 'var s = `a ${b} c`; var $x = 1', n: 3 }
        const text = jsonBody(value)
        expect(text).not.toContain('$')
        expect(text).toContain('\\u0024{Chess}')
        expect(JSON.parse(text)).toEqual(value)
    })

    test('query strings are percent-encoded, with reference links excluded first', () => {
        expect(queryString({ sysparm_query: 'name=${x}^active=true', sysparm_limit: 5, skip: undefined })).toBe(
            'sysparm_exclude_reference_link=true&sysparm_query=name%3D%24%7Bx%7D%5Eactive%3Dtrue&sysparm_limit=5',
        )
        expect(queryString()).toBe('sysparm_exclude_reference_link=true')
        expect(endpoint('https://t.service-now.com', '/api/now/table/incident', { a: 'b c' })).toBe(
            'https://t.service-now.com/api/now/table/incident?sysparm_exclude_reference_link=true&a=b%20c',
        )
    })

    test('a caller may override the reference-link default', () => {
        expect(queryString({ sysparm_exclude_reference_link: 'false' })).toBe('sysparm_exclude_reference_link=false')
    })

    test('only text bodies containing ${ need staging', () => {
        expect(needsStaging('cost: $5')).toBe(false)
        expect(needsStaging('template ${x}')).toBe(true)
    })
})

const clientSource = readFileSync(new URL('../src/script-includes/mcp-target-client.js', import.meta.url), 'utf8')

/** Runs McpTargetClient.send() with a fake RESTMessageV2 that records what was set on it. */
function send(opts: Record<string, unknown>) {
    const calls: Record<string, unknown[]> = {}
    class RESTMessageV2 {
        constructor() {
            return new Proxy(this, {
                get: (_, name: string) => {
                    if (name === 'execute') {
                        return () => ({
                            getStatusCode: () => 200,
                            getHeader: () => 'application/json',
                            getBody: () => '{"result":{"ok":true}}',
                        })
                    }
                    return (...args: unknown[]) => { (calls[name] ??= []).push(args.length > 1 ? args : args[0]) }
                },
            })
        }
    }
    const staged: string[] = []
    const staging = {
        fromText: (text: string) => { staged.push(text); return 'att-1' },
        fromBase64: () => 'att-2',
    }
    const Class = { create: () => function (this: any, ...args: unknown[]) { this.initialize?.(...args) } }
    const McpTargetClient = new Function('Class', 'sn_ws', 'McpModules', 'McpHandler', `${clientSource}\nreturn McpTargetClient;`)(
        Class, { RESTMessageV2 }, { get: () => bridge }, { messageOf: String },
    )
    const client = new McpTargetClient('https://t.service-now.com', { type: 'basic', profileSysId: 'p' }, 30000, staging, null)
    const result = client.send('/api/now/table/sp_widget', opts, {})
    return { calls, staged, result }
}

describe('McpTargetClient Script Include', () => {
    test('sends ${…} in a JSON body and query escaped', () => {
        const { calls, result } = send({ method: 'POST', params: { sysparm_query: 'name=${x}' }, body: { template: '<h2>${Chess}</h2>' } })
        expect(result).toEqual({ ok: true })
        expect(calls.setQueryParameter).toBeUndefined()
        expect(calls.setEndpoint).toEqual([
            'https://t.service-now.com/api/now/table/sp_widget?sysparm_exclude_reference_link=true&sysparm_query=name%3D%24%7Bx%7D',
        ])
        expect(calls.setRequestBody).toEqual(['{"template":"<h2>\\u0024{Chess}</h2>"}'])
    })

    test('stages a text upload containing ${ instead of sending it as the body', () => {
        const { calls, staged } = send({ method: 'POST', upload: { contentType: 'text/plain', text: 'log: ${x}' } })
        expect(staged).toEqual(['log: ${x}'])
        expect(calls.setRequestBody).toBeUndefined()
        expect(calls.setRequestBodyFromAttachment).toEqual(['att-1'])
    })

    test('sends a plain text upload as the body', () => {
        const { calls, staged } = send({ method: 'POST', upload: { contentType: 'text/plain', text: 'log: $5' } })
        expect(staged).toEqual([])
        expect(calls.setRequestBody).toEqual(['log: $5'])
    })
})
