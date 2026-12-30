import { describe, expect, test } from 'bun:test'
import { DEFAULT_PROFILE, applyProfile, MAX_TOOLS_PER_PROFILE, PROFILE_NAMES, PROFILES } from '../src/server/profiles.ts'
import { assertSafeJavascript, queryFields } from '../src/server/policy.ts'
import { interpretResponse, transportError } from '../src/server/response.ts'
import { arr, int, obj, publicSchema, str, validate } from '../src/server/schema.ts'
import { describeError } from '../src/server/errors.ts'
import { toolNames } from '../src/server/mcp/server.ts'
import { parseTarget } from '../src/server/config.ts'
import { baseRow } from './mock-servicenow.ts'

describe('queryFields', () => {
    test('finds fields in conditions, OR/NQ groups, ordering and field comparisons', () => {
        expect(
            queryFields(
                'active=true^priorityIN1,2^ORcaller_id.name=Abel^NQstateNOT IN6,7^ORDERBYDESCsys_updated_on^GROUPBYassignment_group' +
                    '^assigned_toSAMEAScaller_id.manager^opened_at>javascript:gs.daysAgo(1)^EQ',
            ),
        ).toEqual({
            fields: ['active', 'priority', 'caller_id.name', 'state', 'sys_updated_on', 'assignment_group', 'assigned_to', 'caller_id.manager', 'opened_at'],
            relatedListQuery: false,
        })
    })

    test('ignores escaped carets and text search', () => {
        expect(queryFields('short_descriptionLIKEa^^caller_id.email^123TEXTQUERY321=vpn').fields).toEqual(['short_description'])
    })

    test('flags related-list queries', () => {
        expect(queryFields('RLQUERYsys_user_grmember.user,>=1^group=x^ENDRLQUERY').relatedListQuery).toBe(true)
    })
})

describe('assertSafeJavascript', () => {
    test('allows known helpers', () => {
        for (const q of [
            'a=javascript:gs.getUserID()',
            'a=javascript:gs.getUserName()',
            'aINjavascript:getMyGroups()',
            'a>javascript:gs.beginningOfLastMonth()',
            'a>javascript:gs.hoursAgoStart(-3)',
            "a>javascript:gs.dateGenerate('2026-01-01','end')",
            'a=javascript: gs.getUserID();',
        ]) {
            expect(() => assertSafeJavascript(q)).not.toThrow()
        }
    })

    test('rejects other code', () => {
        for (const q of [
            "a=javascript:gs.getProperty('x')",
            'a=javascript:gs.getUserID();gs.log(1)',
            "a=javascript:gs.daysAgo(gs.getProperty('x'))",
            'a=javascript:(function(){return 1})()',
            'a=javascript:gs.getUserID()^^gs.log(1)',
        ]) {
            expect(() => assertSafeJavascript(q)).toThrow(/not allowed/)
        }
    })
})

describe('schema validator', () => {
    const schema = obj(
        {
            name: str({ pattern: '^[a-z]+$', $message: 'lowercase letters', $upper: true }),
            n: int({ minimum: 1, maximum: 5, default: 2 }),
            tags: arr(str({ maxLength: 3 }), { maxItems: 2 }),
        },
        ['name'],
    )

    test('fills defaults and applies $upper', () => {
        expect(validate(schema, { name: 'abc' })).toEqual({ value: { name: 'ABC', n: 2 }, errors: [] })
    })

    test('reports every problem with its path', () => {
        const { errors } = validate(schema, { name: 'A1', n: 1.5, tags: ['long', 'a', 'b'], extra: 1 })
        expect(errors).toEqual([
            'name: lowercase letters',
            'n: expected integer, got number',
            'tags: must have at most 2 items',
            'tags[0]: must be at most 3 characters',
            'unknown argument "extra" (expected name, n, tags)',
        ])
        expect(validate(schema, {}).errors).toEqual(['"name" is required'])
    })

    test('publicSchema drops validator-only keys at every level', () => {
        expect(JSON.stringify(publicSchema(schema))).not.toMatch(/\$message|\$upper/)
    })
})

describe('interpretResponse', () => {
    test('returns result, and nothing for 204 or an empty DELETE', () => {
        expect(interpretResponse(200, '{"result":[1]}', 'GET')).toEqual([1])
        expect(interpretResponse(204, '', 'PATCH')).toBeUndefined()
        expect(interpretResponse(200, '', 'DELETE')).toBeUndefined()
    })

    test('turns failures into classified errors with hints', () => {
        const err = (() => {
            try {
                interpretResponse(401, '{"error":{"message":"User Not Authenticated","detail":"Required"}}', 'GET')
            } catch (e) {
                return e
            }
        })()
        expect(describeError(err)).toMatchObject({ kind: 'auth', snStatus: 401 })
        expect((err as Error).message).toStartWith('ServiceNow 401: User Not Authenticated – Required. ')
        expect(() => interpretResponse(302, '', 'GET')).toThrow(/ServiceNow 302/)
        expect(() => interpretResponse(200, '<html>', 'GET')).toThrow(/non-JSON/)
    })

    test('transport errors: timeouts vs network', () => {
        expect(describeError(transportError('Request timed out', 30000)).kind).toBe('timeout')
        expect(describeError(transportError('Connection refused', 30000)).kind).toBe('network')
    })
})

describe('profiles', () => {
    /** Every write group on and every table readable and writable: the most tools each profile can ever have. */
    const everything = parseTarget({
        ...baseRow,
        read_only: false,
        write_tools: 'generic,comments,approvals,development',
        writable_tables: '*',
        allow_flow_authoring: true,
    }).config
    const allTools = new Set(PROFILE_NAMES.flatMap((p) => toolNames(everything, p)))

    test.each(PROFILE_NAMES)(`%s has at most ${MAX_TOOLS_PER_PROFILE} tools with everything enabled`, (name) => {
        expect(toolNames(everything, name).length).toBeLessThanOrEqual(MAX_TOOLS_PER_PROFILE)
    })

    test.each(PROFILE_NAMES)('%s registers exactly the tools it names when everything is enabled', (name) => {
        const tools = PROFILES[name].tools
        if (tools) expect(toolNames(everything, name).sort()).toEqual([...tools].sort())
    })

    test('the default profile has every tool except opt-in toolkits', () => {
        expect(toolNames(everything, DEFAULT_PROFILE).sort()).toEqual([...allTools].filter((t) => !t.startsWith('sn_dev_')).sort())
    })

    test('only the dev profile serves the development toolkit', () => {
        for (const name of PROFILE_NAMES) {
            const dev = toolNames(everything, name).filter((t) => t.startsWith('sn_dev_'))
            expect(dev.length > 0).toBe(name === 'dev')
        }
    })

    test('a profile only narrows the target config', () => {
        const target = parseTarget({
            ...baseRow,
            read_only: false,
            write_tools: 'generic,approvals',
            allowed_tables: 'incident,sn_customerservice_case,cmdb_ci_*',
            writable_tables: 'incident,sn_customerservice_case',
        }).config
        const itsm = applyProfile(target, PROFILES.itsm)
        expect(itsm.allowedTables!.matches('incident')).toBe(true)
        expect(itsm.allowedTables!.matches('change_request')).toBe(false)
        expect(itsm.allowedTables!.matches('sn_customerservice_case')).toBe(false)
        expect(itsm.writableTables!.entries).toEqual(['incident'])
        expect([...itsm.writeTools]).toEqual(['generic'])
        expect(applyProfile(target, PROFILES.cmdb).writeTools.size).toBe(0)
    })
})

describe('textToHtml', () => {
    test('paragraphs, line breaks, lists, continuations and headings', async () => {
        const { textToHtml } = await import('../src/server/work-notes.ts')
        expect(textToHtml('# Done\nline one\nline two\n\n1. first\n   more\n2) second\n* bullet')).toBe(
            '<h4>Done</h4><p>line one<br>line two</p><ol><li>first<br>more</li><li>second</li></ol><ul><li>bullet</li></ul>',
        )
    })

    test('escapes markup and [code] tags', async () => {
        const { htmlWorkNote } = await import('../src/server/work-notes.ts')
        expect(htmlWorkNote('a <b> & "c" [code]x[/CODE]')).toBe('[code]<p>a &lt;b&gt; &amp; &quot;c&quot; &#91;code&#93;x&#91;/CODE&#93;</p>[/code]')
    })
})
