import { describe, expect, test } from 'bun:test'
import { parseTarget, profileRefusal, resolveBaseUrl } from '../src/server/config.ts'
import { PROFILE_NAMES } from '../src/server/profiles.ts'
import { baseRow } from './mock-servicenow.ts'

const parse = (fields: Partial<typeof baseRow>) => parseTarget({ ...baseRow, ...fields })

describe('resolveBaseUrl', () => {
    test('accepts instance names and https origins', () => {
        expect(resolveBaseUrl('AcmeDev')).toBe('https://acmedev.service-now.com')
        expect(resolveBaseUrl('https://Acme.Service-Now.com/')).toBe('https://acme.service-now.com')
        expect(resolveBaseUrl(' https://sn.example.com:8443 ')).toBe('https://sn.example.com:8443')
    })

    test('refuses http, paths and junk', () => {
        expect(() => resolveBaseUrl('http://acme.service-now.com')).toThrow(/https origin/)
        expect(() => resolveBaseUrl('https://acme.service-now.com/api')).toThrow(/https origin/)
        expect(() => resolveBaseUrl('acme dev')).toThrow(/not an instance name/)
    })
})

describe('parseTarget', () => {
    test('defaults: read-only, every profile, Basic auth', () => {
        const t = parse({})
        expect(t.config.readOnly).toBe(true)
        expect(t.config.writeTools.size).toBe(0)
        expect(t.config.allowedTables).toBeNull()
        expect(t.profiles).toEqual(PROFILE_NAMES)
        expect(t.auth).toEqual({ type: 'basic', profileSysId: baseRow.basic_profile })
    })

    test('the chat credential alias is optional: the MCP endpoint never needs it', () => {
        expect(parse({}).chatCredentialAlias).toBe('')
        expect(parse({ chat_credential_alias: ' ' + 'a'.repeat(32) + ' ' }).chatCredentialAlias).toBe('a'.repeat(32))
    })

    test('an OAuth profile wins over Basic', () => {
        expect(parse({ oauth_profile: 'o'.repeat(32) }).auth.type).toBe('oauth2')
    })

    test('refuses missing credentials and per-user mode', () => {
        expect(() => parse({ basic_profile: '' })).toThrow(/No credentials/)
        expect(() => parse({ auth_mode: 'per_user' })).toThrow(/not supported yet/)
    })

    test('lists split on commas and new lines', () => {
        const t = parse({ allowed_tables: 'incident,\nproblem  cmdb_ci_*', denied_fields: 'sys_user.mobile_phone\n*.u_ssn' })
        expect(t.config.allowedTables!.entries).toEqual(['incident', 'problem', 'cmdb_ci_*'])
        expect(t.config.deniedFields.map((r) => r.source)).toEqual(['sys_user.mobile_phone', '*.u_ssn'])
    })

    test('write tools default to generic when writes are on, and typos are refused even while read-only', () => {
        expect([...parse({ read_only: false }).config.writeTools]).toEqual(['generic'])
        expect([...parse({ read_only: false, write_tools: 'comments, approvals' }).config.writeTools]).toEqual(['comments', 'approvals'])
        expect(() => parse({ write_tools: 'everything' })).toThrow(/Write tools/)
    })

    test('profiles served are checked', () => {
        expect(parse({ profiles: 'itsm, cmdb' }).profiles).toEqual(['itsm', 'cmdb'])
        expect(parse({ profiles: 'dev' }).profiles).toEqual(['dev'])
        expect(() => parse({ profiles: 'itsm,qbr' })).toThrow(/"qbr" is not one of/)
    })

    test('a production target never serves the dev profile', () => {
        const prod = parseTarget({ ...baseRow, environment: 'production' })
        expect(prod.profiles).not.toContain('dev')
        expect(prod.profiles).toContain('default')
        expect(parseTarget(baseRow).profiles).toContain('dev')
        expect(() => parseTarget({ ...baseRow, environment: 'production', profiles: 'default, dev' })).toThrow(/sub-production/)
        expect(profileRefusal(prod, 'dev')).toMatch(/never served on a production target/)
        expect(profileRefusal(prod, 'default')).toBeNull()
        expect(profileRefusal(parseTarget(baseRow), 'dev')).toBeNull()
    })

    test('bad table patterns name the field', () => {
        expect(() => parse({ denied_tables: 'sys_user;drop' })).toThrow(/Denied tables/)
        expect(() => parse({ denied_fields: 'mobile_phone' })).toThrow(/Denied fields/)
    })
})
