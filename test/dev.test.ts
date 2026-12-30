import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { TargetRow } from '../src/server/config.ts'
import type { ProfileName } from '../src/server/profiles.ts'
import { PROFILES } from '../src/server/profiles.ts'
import { checkBase64 } from '../src/server/tools/development/artifacts.ts'
import { registerFlowAdapter, type FlowAdapter } from '../src/server/tools/development/flow-adapters.ts'
import type { FlowSpec, ResolvedStep } from '../src/server/tools/development/flow-spec.ts'
import { utf8Length } from '../src/server/tools/development/shared.ts'
import { formatRunLog, formatTestPlan, formatTestPlanHtml } from '../src/server/tools/development/story.ts'
import type { Caller } from '../src/server/types.ts'
import { connect as connectMock, dbObjects, dictionary, metadataRoutes, type Handler, type RecordedCall } from './mock-servicenow.ts'

// Ported from servicenow-mcp/test/dev.test.ts: env vars became target record fields, calls are synchronous,
// and the caller on the control instance is stamped into what the toolkit writes.

// ---------------------------------------------------------------------------
// A tiny in-memory Table API: enough encoded-query support for the dev tools.

type Rec = Record<string, string>
const ME = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const SCOPE_HR = '11111111111111111111111111111111'
const STORY = '22222222222222222222222222222222'
const US_HR = '33333333333333333333333333333333'
const US_DEFAULT = '44444444444444444444444444444444'
const US_PARENT = '55555555555555555555555555555555'
const US_GLOBAL = '66666666666666666666666666666666'

const JANE: Caller = { user_name: 'jane.dev', name: 'Jane Dev' }
const SIGNED = '<p><em>via MCP for Jane Dev (jane.dev)</em></p>'

/** Reference fields, for dot-walking in queries and sysparm_fields. */
const REFS: Record<string, string> = { update_set: 'sys_update_set', application: 'sys_scope', parent: 'sys_update_set', sys_scope: 'sys_scope' }

let db: Record<string, Rec[]>
let nextId: number
/** Set to simulate the platform capturing a change in another update set. */
let captureInto: string | undefined

function seed() {
    nextId = 1
    attachments.length = 0
    captureInto = undefined
    db = {
        sys_user: [{ sys_id: ME, user_name: 'dev.user', name: 'Dev User' }],
        sys_scope: [
            { sys_id: 'global', scope: 'global', name: 'Global' },
            { sys_id: SCOPE_HR, scope: 'x_acme_hr', name: 'Acme HR' },
        ],
        rm_story: [
            {
                sys_id: STORY,
                number: 'STRY0010001',
                short_description: 'Auto-assign onboarding tasks',
                description: 'As an HR manager I want onboarding tasks assigned automatically.',
                acceptance_criteria: "1. Tasks are assigned to the location's HR group",
                state: '1',
            },
        ],
        rm_scrum_task: [],
        sys_update_set: [
            { sys_id: US_HR, name: 'STRY0010001 - x_acme_hr - Assignment', state: 'in progress', application: SCOPE_HR, parent: '', is_default: 'false' },
            { sys_id: US_DEFAULT, name: 'Default', state: 'in progress', application: SCOPE_HR, parent: '', is_default: 'true' },
            { sys_id: US_PARENT, name: 'STRY0010001 - Batch - Onboarding', state: 'in progress', application: 'global', parent: '', is_default: 'false' },
            { sys_id: US_GLOBAL, name: 'STRY0010001 - Global - Menu', state: 'in progress', application: 'global', parent: '', is_default: 'false' },
        ],
        sys_update_xml: [],
        sys_user_preference: [],
        sys_choice: [],
        sys_script: [],
        sp_theme: [],
        sys_journal_field: [],
    }
}

function lookup(table: string, rec: Rec, path: string): string {
    const [head, ...rest] = path.split('.')
    const v = rec[head!] ?? ''
    if (!rest.length) return v
    const refTable = REFS[head!]
    const target = refTable && db[refTable]?.find((r) => r.sys_id === v)
    return target ? lookup(refTable!, target, rest.join('.')) : ''
}

function matches(table: string, rec: Rec, query: string): boolean {
    for (const raw of query.split('^')) {
        if (!raw || raw.startsWith('ORDERBY')) continue
        const cond = raw.replaceAll('javascript:gs.getUserID()', ME)
        const m = /^([a-z0-9_.]+?)(IN|LIKE|ENDSWITH|ISNOTEMPTY|ISEMPTY|!=|=)(.*)$/.exec(cond)
        if (!m) continue
        const [, field, op, value] = m
        const actual = lookup(table, rec, field!)
        const ok =
            op === '='
                ? actual === value
                : op === '!='
                  ? actual !== value
                  : op === 'IN'
                    ? value!.split(',').includes(actual)
                    : op === 'LIKE'
                      ? actual.includes(value!)
                      : op === 'ENDSWITH'
                        ? actual.endsWith(value!)
                        : op === 'ISEMPTY'
                          ? actual === ''
                          : actual !== ''
        if (!ok) return false
    }
    return true
}

function project(table: string, rec: Rec, fields: string | undefined, displayAll: boolean) {
    const names = fields ? fields.split(',') : Object.keys(rec)
    return Object.fromEntries(
        names.map((f) => {
            const v = lookup(table, rec, f)
            return [f, displayAll ? { value: v, display_value: v } : v]
        }),
    )
}

/** Tables whose records the mock captures in the current update set, like application files. */
const METADATA = new Set(['sys_script', 'sp_theme'])

/** Records a customer update in the agent account's current update set (replacing an earlier one for the record). */
function capture(table: string, rec: Rec, action: string) {
    const us = captureInto ?? db.sys_user_preference!.find((p) => p.name === 'sys_update_set')?.value ?? ''
    const name = `${table}_${rec.sys_id}`
    db.sys_update_xml = db.sys_update_xml!.filter((x) => x.name !== name)
    db.sys_update_xml!.push({
        sys_id: `x${rec.sys_id!.slice(1)}`,
        name,
        type: table,
        target_name: rec.name ?? '',
        action,
        application: rec.sys_scope ?? 'global',
        update_set: us,
        sys_updated_by: 'dev.user',
    })
}

/** The Attachment API: metadata, file download and upload. */
interface Attachment {
    sys_id: string
    file_name: string
    table_name: string
    table_sys_id: string
    content_type: string
    size_bytes: string
    data?: Uint8Array
}
const attachments: Attachment[] = []
const attachmentHandler: Handler = (call) => {
    if (call.method === 'POST' && call.path === '/api/now/attachment/file') {
        if (!call.upload) return { status: 400, body: { error: { message: 'No file' } } }
        const rec: Attachment = {
            sys_id: String(nextId++).padStart(32, 'a'),
            file_name: call.params.file_name!,
            table_name: call.params.table_name!,
            table_sys_id: call.params.table_sys_id!,
            content_type: call.upload.contentType,
            size_bytes: String(call.upload.data.length),
            data: call.upload.data,
        }
        attachments.push(rec)
        return { status: 201, body: { result: { ...rec, data: undefined } } }
    }
    const m = /^\/api\/now\/attachment\/([0-9a-z]{32})(\/file)?$/.exec(call.path)
    const rec = m && attachments.find((a) => a.sys_id === m[1])
    if (!rec) return undefined
    if (m![2]) return { file: { data: rec.data!, contentType: rec.content_type } }
    return { body: { result: { ...rec, data: undefined } } }
}

const tableHandler: Handler = (call: RecordedCall) => {
    const m = /^\/api\/now\/table\/([a-z0-9_]+)(?:\/([0-9a-z]+))?$/.exec(call.path)
    if (!m) return undefined
    const [, table, id] = m
    if (table === 'sys_db_object' || table === 'sys_dictionary') return undefined
    const rows = (db[table!] ??= [])
    const displayAll = call.params.sysparm_display_value === 'all'
    if (call.method === 'POST') {
        const rec: Rec = { sys_id: String(nextId++).padStart(32, 'f'), ...Object.fromEntries(Object.entries(call.body as object).map(([k, v]) => [k, String(v)])) }
        // Like ServiceNow: a new update set gets the session's current application, whatever the body says.
        if (table === 'sys_update_set') rec.application = db.sys_user_preference!.find((p) => p.name === 'apps.current_app')?.value ?? 'global'
        if (table === 'rm_scrum_task') rec.number = `STSK00${String(rows.length + 1).padStart(5, '0')}`
        if (METADATA.has(table!)) {
            const pref = db.sys_user_preference!.find((p) => p.name === 'apps.current_app')
            rec.sys_scope = pref?.value ?? 'global'
            rec.sys_name = rec.name ?? ''
            capture(table!, rec, 'INSERT_OR_UPDATE')
        }
        rows.push(rec)
        return { status: 201, body: { result: project(table!, rec, call.params.sysparm_fields, displayAll) } }
    }
    if (call.method === 'DELETE') {
        const i = rows.findIndex((r) => r.sys_id === id)
        if (i < 0) return undefined
        const [rec] = rows.splice(i, 1)
        if (METADATA.has(table!)) capture(table!, rec!, 'DELETE')
        return { status: 204, body: null }
    }
    if (call.method === 'PATCH') {
        const rec = rows.find((r) => r.sys_id === id)
        if (!rec) return undefined
        for (const [k, v] of Object.entries(call.body as object)) rec[k] = String(v)
        if (METADATA.has(table!)) capture(table!, rec, 'INSERT_OR_UPDATE')
        return { body: { result: project(table!, rec, call.params.sysparm_fields, displayAll) } }
    }
    if (id) {
        const rec = rows.find((r) => r.sys_id === id)
        return rec ? { body: { result: project(table!, rec, call.params.sysparm_fields, displayAll) } } : undefined
    }
    const q = call.params.sysparm_query ?? ''
    const limit = Number(call.params.sysparm_limit ?? 100)
    const out = rows.filter((r) => matches(table!, r, q)).slice(0, limit)
    return { body: { result: out.map((r) => project(table!, r, call.params.sysparm_fields, displayAll)) } }
}

/** Answers metadata lookups from the shared mock, and everything else from `db`. */
const routes = new Proxy(
    {},
    {
        get: (_t, key: string) => {
            const path = key.replace(/^[A-Z]+ /, '')
            if (path in metadataRoutes) return (metadataRoutes as Record<string, Handler>)[path]
            if (path.startsWith('/api/now/attachment')) return attachmentHandler
            if (path.startsWith('/api/now/processflow/')) return flowDesignerHandler
            return path.startsWith('/api/now/table/') ? tableHandler : undefined
        },
    },
) as Record<string, Handler>

dbObjects.rm_scrum_task = { name: 'rm_scrum_task', label: 'Scrum task', 'super_class.name': 'task' }
dbObjects.sys_metadata = { name: 'sys_metadata', label: 'Application File', 'super_class.name': '' }
dbObjects.sys_script = { name: 'sys_script', label: 'Business Rule', 'super_class.name': 'sys_metadata' }
dbObjects.sp_theme = { name: 'sp_theme', label: 'Theme', 'super_class.name': 'sys_metadata' }
dbObjects.cmn_location = { name: 'cmn_location', label: 'Location', 'super_class.name': '' }

const dict = (name: string, element: string, type: string, reference = '') => ({
    name,
    element,
    column_label: element,
    'internal_type.name': type,
    'reference.name': reference,
    mandatory: 'false',
    read_only: 'false',
})

// The dictionary rows the write checks need.
dictionary.push(
    dict('sys_script', 'name', 'string'),
    dict('sys_script', 'collection', 'table_name'),
    dict('sys_script', 'script', 'script'),
    dict('sys_script', 'sys_scope', 'reference', 'sys_scope'),
    dict('sp_theme', 'name', 'string'),
    dict('sp_theme', 'css_variables', 'css'),
    dict('sp_theme', 'logo', 'user_image'),
    dict('cmn_location', 'name', 'string'),
)

const WRITES: Partial<TargetRow> = { read_only: false, write_tools: 'development' }

/** caller null = the request's user is unknown. */
function connect(fields: Partial<TargetRow> = WRITES, profile: ProfileName = 'dev', caller: Caller | null = JANE) {
    return connectMock(routes, fields, profile, caller ?? undefined)
}

const pref = (name: string) => db.sys_user_preference!.find((p) => p.name === name)?.value
const setPrefs = (values: Record<string, string>) => {
    for (const [name, value] of Object.entries(values)) db.sys_user_preference!.push({ sys_id: String(nextId++).padStart(32, 'e'), user: ME, name, value })
}

beforeEach(seed)

// ---------------------------------------------------------------------------

describe('registration', () => {
    test('the dev profile registers the whole toolkit when the development group is on', () => {
        expect(connect({ ...WRITES, allow_flow_authoring: true }).listTools()).toEqual([...PROFILES.dev.tools!].sort())
    })

    test('the flow tools need "Allow flow authoring" on the target record', () => {
        expect(connect().listTools().some((t) => t.startsWith('sn_dev_flow_'))).toBe(false)
        const readOnly = connect({ allow_flow_authoring: true }).listTools().filter((t) => t.startsWith('sn_dev_flow_'))
        expect(readOnly).toEqual(['sn_dev_flow_actions', 'sn_dev_flow_get'])
        expect(connect({ ...WRITES, allow_flow_authoring: true }, 'default').listTools().some((t) => t.startsWith('sn_dev_flow_'))).toBe(false)
    })

    test('read-only: only the read tools of the toolkit', () => {
        const tools = connect({}).listTools()
        expect(tools.filter((t) => t.startsWith('sn_dev_')).sort()).toEqual(['sn_dev_context', 'sn_dev_get_story', 'sn_dev_review_update_set'])
    })

    test('the default profile never serves the toolkit', () => {
        expect(connect(WRITES, 'default').listTools().some((t) => t.startsWith('sn_dev_'))).toBe(false)
    })

    test('the toolkit needs rm_story and sys_update_set in the allowlist', () => {
        expect(connect({ ...WRITES, allowed_tables: 'incident' }).listTools().some((t) => t.startsWith('sn_dev_'))).toBe(false)
    })

    test('the dev profile sends its own instructions', () => {
        const { rpc } = connect()
        expect(rpc('initialize', { protocolVersion: '2025-06-18' }).result.instructions).toBe(PROFILES.dev.instructions)
    })
})

describe('sn_dev_get_story', () => {
    test("returns requirements, tasks and the story's update sets", () => {
        const res = connect().call('sn_dev_get_story', { story: 'stry0010001' })
        expect(res.isError).toBe(false)
        expect(res.json.story.acceptance_criteria).toContain("location's HR group")
        expect(res.json.update_sets.map((u: any) => u.name)).toContain('STRY0010001 - x_acme_hr - Assignment')
        expect(res.json.next_steps).toContain('sn_dev_create_scrum_tasks')
    })

    test('unknown story is an input error', () => {
        const res = connect().call('sn_dev_get_story', { story: 'STRY0099999' })
        expect(res.isError).toBe(true)
        expect(res.text).toContain('No story STRY0099999')
    })
})

describe('scrum tasks', () => {
    test('creates tasks under the story, assigned to the agent account, skipping duplicates', () => {
        const { call } = connect()
        const tasks = [
            { short_description: 'Analyse assignment rules', type: 'analysis' },
            { short_description: 'Business rule: assign onboarding task', type: 'coding', planned_hours: 3 },
        ]
        const first = call('sn_dev_create_scrum_tasks', { story: 'STRY0010001', tasks })
        expect(first.isError).toBe(false)
        expect(first.json.created).toHaveLength(2)
        const stored = db.rm_scrum_task!
        expect(stored.every((t) => t.story === STORY && t.assigned_to === ME)).toBe(true)
        expect(stored.map((t) => t.type)).toEqual(['1', '2']) // out-of-box values when sys_choice has none
        expect(stored[1]!.remaining_hours).toBe('3')

        const again = call('sn_dev_create_scrum_tasks', { story: 'STRY0010001', tasks })
        expect(again.json.created).toHaveLength(0)
        expect(again.json.skipped_existing).toHaveLength(2)
    })

    test('type values come from sys_choice labels when defined', () => {
        db.sys_choice!.push({ name: 'rm_scrum_task', element: 'type', value: 'coding_custom', label: 'Coding', inactive: 'false', language: 'en' })
        connect().call('sn_dev_create_scrum_tasks', { story: 'STRY0010001', tasks: [{ short_description: 'Build it' }] })
        expect(db.rm_scrum_task![0]!.type).toBe('coding_custom')
    })

    test('completing a task zeroes remaining hours and adds a signed work note', () => {
        db.rm_scrum_task!.push({ sys_id: '77777777777777777777777777777777', number: 'STSK0010001', story: STORY, remaining_hours: '3' })
        const res = connect().call('sn_dev_update_scrum_task', { number: 'STSK0010001', state: 'complete', work_note: "Built BR 'Assign onboarding task'" })
        expect(res.isError).toBe(false)
        const t = db.rm_scrum_task![0]!
        expect(t.state).toBe('3')
        expect(t.remaining_hours).toBe('0')
        expect(t.work_notes).toBe(`[code]<p>Built BR 'Assign onboarding task'</p>${SIGNED}[/code]`)
    })
})

describe('update sets and scope', () => {
    test('create_update_set follows the naming convention, records the caller and makes it current', () => {
        const res = connect().call('sn_dev_create_update_set', { story: 'STRY0010001', scope: 'x_acme_hr', title: 'Notifications' })
        expect(res.isError).toBe(false)
        expect(res.json.created).toBe(true)
        expect(res.json.update_set.name).toBe('STRY0010001 - x_acme_hr - Notifications')
        expect(res.json.update_set.requested_by).toBe('Jane Dev (jane.dev)')
        const created = db.sys_update_set!.find((u) => u.name === res.json.update_set.name)!
        expect(created.application).toBe(SCOPE_HR)
        expect(created.description).toContain('STRY0010001 - Auto-assign onboarding tasks')
        expect(created.description).toContain('Requested by: Jane Dev (jane.dev) via MCP')
        expect(pref('apps.current_app')).toBe(SCOPE_HR)
        expect(pref('sys_update_set')).toBe(created.sys_id)
        expect(pref(`updateSetForScope${SCOPE_HR}`)).toBe(created.sys_id)
    })

    test('without a known caller the description has no Requested by line', () => {
        connect(WRITES, 'dev', null).call('sn_dev_create_update_set', { story: 'STRY0010001', scope: 'x_acme_hr', title: 'Notifications' })
        expect(db.sys_update_set!.at(-1)!.description).not.toContain('Requested by')
    })

    test('create_update_set returns an existing in-progress set instead of a duplicate', () => {
        const res = connect().call('sn_dev_create_update_set', { story: 'STRY0010001', scope: 'x_acme_hr', title: 'Assignment' })
        expect(res.json.created).toBe(false)
        expect(res.json.update_set.sys_id).toBe(US_HR)
    })

    test('batch parents are not made current and use the Batch label', () => {
        const res = connect().call('sn_dev_create_update_set', { story: 'STRY0010001', scope: 'global', title: 'Release', role: 'batch_parent' })
        expect(res.json.update_set.name).toBe('STRY0010001 - Batch - Release')
        expect(res.json.current).toBe(false)
        expect(pref('sys_update_set')).toBeUndefined()
    })

    test("switch_context by scope + story picks the story's set, and only writes changed preferences", () => {
        const { call, calls } = connect()
        const res = call('sn_dev_switch_context', { scope: 'x_acme_hr', story: 'STRY0010001' })
        expect(res.isError).toBe(false)
        expect(res.json.update_set.sys_id).toBe(US_HR)
        expect(res.json.switched).toBe(true)
        expect(pref('apps.current_app')).toBe(SCOPE_HR)

        const before = calls.filter((c) => c.method !== 'GET').length
        const again = call('sn_dev_switch_context', { update_set_sys_id: US_HR })
        expect(again.json.switched).toBe(false)
        expect(calls.filter((c) => c.method !== 'GET').length).toBe(before)
    })

    test('switch_context refuses Default and update sets from another scope', () => {
        const { call } = connect()
        const def = call('sn_dev_switch_context', { update_set_sys_id: US_DEFAULT })
        expect(def.isError).toBe(true)
        expect(def.text).toContain('Default')
        const mismatch = call('sn_dev_switch_context', { scope: 'x_acme_hr', update_set_sys_id: US_GLOBAL })
        expect(mismatch.isError).toBe(true)
        expect(mismatch.text).toContain('belongs to Global')
        expect(db.sys_user_preference).toHaveLength(0)
    })

    test('context warns about the Default update set and names the agent account and caller', () => {
        setPrefs({ 'apps.current_app': SCOPE_HR, sys_update_set: US_DEFAULT })
        const res = connect().call('sn_dev_context', { story: 'STRY0010001' })
        expect(res.json.current_scope.scope).toBe('x_acme_hr')
        expect(res.json.warnings.join(' ')).toContain('Default')
        expect(res.json.in_progress_update_sets.length).toBeGreaterThan(0)
        expect(res.json.agent_account).toEqual({ user_name: 'dev.user', name: 'Dev User' })
        expect(res.json.caller).toBe('Jane Dev (jane.dev)')
        expect(res.json.note).toContain('same agent account')
    })

    test("context warns when another developer's update set is current", () => {
        db.sys_update_set!.find((u) => u.sys_id === US_HR)!.description = 'Story: STRY0010001\n\nRequested by: Sam Other (sam.o) via MCP'
        setPrefs({ 'apps.current_app': SCOPE_HR, sys_update_set: US_HR })
        const res = connect().call('sn_dev_context', {})
        expect(res.json.current_update_set.requested_by).toBe('Sam Other (sam.o)')
        expect(res.json.warnings.join(' ')).toContain('requested by Sam Other (sam.o), not Jane Dev (jane.dev)')
    })

    test('batching sets the parent and refuses cycles', () => {
        const { call } = connect()
        const res = call('sn_dev_batch_update_sets', { parent_sys_id: US_PARENT, child_sys_ids: [US_HR, US_GLOBAL] })
        expect(res.isError).toBe(false)
        expect(db.sys_update_set!.find((u) => u.sys_id === US_HR)!.parent).toBe(US_PARENT)

        const cycle = call('sn_dev_batch_update_sets', { parent_sys_id: US_HR, child_sys_ids: [US_PARENT] })
        expect(cycle.isError).toBe(true)
        expect(cycle.text).toContain('cycle')
    })
})

describe('sn_dev_save_artifact', () => {
    const br = { name: 'Assign onboarding task', collection: 'sn_hr_core_task', script: '(function executeRule(current, previous) {})(current, previous);' }

    test('refuses when the scope has no current update set', () => {
        const res = connect().call('sn_dev_save_artifact', { table: 'sys_script', values: br, scope: 'x_acme_hr' })
        expect(res.isError).toBe(true)
        expect(res.text).toContain('sn_dev_switch_context')
        expect(db.sys_script).toHaveLength(0)
    })

    test('switches to the given update set, writes, and verifies capture', () => {
        const { call, audits } = connect()
        const res = call('sn_dev_save_artifact', { table: 'sys_script', values: br, scope: 'x_acme_hr', update_set_sys_id: US_HR })
        expect(res.isError).toBe(false)
        expect(res.json.action).toBe('created')
        expect(res.json.context_switched).toBe(true)
        expect(res.json.captured.update_set_sys_id).toBe(US_HR)
        expect(res.json.warnings).toEqual([])
        expect(db.sys_script![0]!.sys_scope).toBe(SCOPE_HR)
        expect(audits.at(-1)!.audit).toMatchObject({ sys_id: res.json.sys_id, fields: ['name', 'collection', 'script'] })
    })

    test('warns when the change was captured in another update set', () => {
        setPrefs({ 'apps.current_app': SCOPE_HR, sys_update_set: US_HR, [`updateSetForScope${SCOPE_HR}`]: US_HR })
        const { call } = connect()
        const res = call('sn_dev_save_artifact', { table: 'sys_script', values: br, scope: 'x_acme_hr' })
        expect(res.isError).toBe(false)
        captureInto = US_GLOBAL // simulate the update being captured elsewhere
        const upd = call('sn_dev_save_artifact', { table: 'sys_script', sys_id: res.json.sys_id, values: { script: '// v2' }, scope: 'x_acme_hr' })
        expect(upd.json.action).toBe('updated')
        expect(upd.json.warnings.join(' ')).toContain('instead of')
    })

    test('refuses records owned by another scope, sys_scope in values, and non-artifact tables', () => {
        db.sys_script!.push({ sys_id: '88888888888888888888888888888888', name: 'Global BR', sys_scope: 'global' })
        const { call } = connect()
        const other = call('sn_dev_save_artifact', {
            table: 'sys_script',
            sys_id: '88888888888888888888888888888888',
            values: { script: 'x' },
            scope: 'x_acme_hr',
            update_set_sys_id: US_HR,
        })
        expect(other.isError).toBe(true)
        expect(other.text).toContain('belongs to global')
        const scoped = call('sn_dev_save_artifact', { table: 'sys_script', values: { sys_scope: 'global' }, scope: 'x_acme_hr', update_set_sys_id: US_HR })
        expect(scoped.isError).toBe(true)
        const acl = call('sn_dev_save_artifact', { table: 'sys_security_acl', values: { name: 'x' }, scope: 'x_acme_hr' })
        expect(acl.isError).toBe(true)
    })
})

describe('story work notes', () => {
    test('update_scrum_task adds a signed work note to a story and refuses anything else for it', () => {
        const { call, calls } = connect()
        const res = call('sn_dev_update_scrum_task', { number: 'STRY0010001', work_note: 'Logo descoped.' })
        expect(res.json).toEqual({ story: 'STRY0010001', work_note_added: true })
        const patch = calls.find((c) => c.method === 'PATCH' && c.path.endsWith(STORY))
        expect(patch!.body).toEqual({ work_notes: `[code]<p>Logo descoped.</p>${SIGNED}[/code]` })
        const state = call('sn_dev_update_scrum_task', { number: 'STRY0010001', state: 'complete' })
        expect(state.isError).toBe(true)
    })

    test('without a known caller the note is unsigned', () => {
        const { call, calls } = connect(WRITES, 'dev', null)
        call('sn_dev_update_scrum_task', { number: 'STRY0010001', work_note: 'Logo descoped.' })
        expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ work_notes: '[code]<p>Logo descoped.</p>[/code]' })
    })

    test('a structured note becomes HTML lists and paragraphs, with its text escaped', () => {
        const { call, calls } = connect()
        call('sn_dev_update_scrum_task', {
            number: 'STRY0010001',
            work_note: 'Built:\n- BR `Assign onboarding task`\n- Property <x_acme_hr.default_group>\n\nNext: **testing** [/code]<script>',
        })
        expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({
            work_notes:
                '[code]<p>Built:</p><ul><li>BR <code>Assign onboarding task</code></li><li>Property &lt;x_acme_hr.default_group&gt;</li></ul>' +
                `<p>Next: <strong>testing</strong> &#91;/code&#93;&lt;script&gt;</p>${SIGNED}[/code]`,
        })
    })
})

describe('update set scope', () => {
    test('a new update set lands in the target scope even when the session is in another, and a batch parent leaves the scope alone', () => {
        setPrefs({ 'apps.current_app': 'global' })
        const { call } = connect()
        const res = call('sn_dev_create_update_set', { story: 'STRY0010001', scope: 'x_acme_hr', title: 'Portal' })
        expect(res.isError).toBe(false)
        expect(res.json.update_set.application_sys_id).toBe(SCOPE_HR)
        const parent = call('sn_dev_create_update_set', { story: 'STRY0010001', scope: 'global', title: 'Batch two', role: 'batch_parent' })
        expect(parent.json.update_set.application_sys_id).toBe('global')
        expect(pref('apps.current_app')).toBe(SCOPE_HR)
    })

    test('reports a set that still lands in the wrong scope', () => {
        const { call } = connect()
        // The scope the session ends up in when the switch doesn't take.
        const orig = db.sys_user_preference!
        const realFind = orig.find.bind(orig)
        orig.find = ((fn: (p: Rec) => boolean) => {
            const hit = realFind(fn)
            return hit?.name === 'apps.current_app' ? { ...hit, value: 'global' } : hit
        }) as typeof orig.find
        const res = call('sn_dev_create_update_set', { story: 'STRY0010001', scope: 'x_acme_hr', title: 'Portal' })
        expect(res.isError).toBe(true)
        expect(res.text).toContain('Ignore')
    })
})

describe('any application file', () => {
    const THEME = '99999999999999999999999999999999'
    const inGlobal = () => setPrefs({ 'apps.current_app': 'global', sys_update_set: US_GLOBAL, updateSetForScopeglobal: US_GLOBAL })

    test('save_artifact writes any sys_metadata table, e.g. a portal theme', () => {
        db.sp_theme!.push({ sys_id: THEME, name: 'Brand', sys_scope: 'global' })
        inGlobal()
        const res = connect().call('sn_dev_save_artifact', { table: 'sp_theme', sys_id: THEME, values: { css_variables: '$brand-primary: #FF5200;' }, scope: 'global' })
        expect(res.isError).toBe(false)
        expect(res.json.captured.update_set_sys_id).toBe(US_GLOBAL)
        expect(db.sp_theme![0]!.css_variables).toBe('$brand-primary: #FF5200;')
    })

    test("refuses data tables and ACLs, and the dev profile can't read secret tables", () => {
        inGlobal()
        const { call } = connect()
        const data = call('sn_dev_save_artifact', { table: 'cmn_location', values: { name: 'x' }, scope: 'global' })
        expect(data.isError).toBe(true)
        expect(data.text).toContain('not an application file table')
        const acl = call('sn_dev_save_artifact', { table: 'sys_security_acl', values: { name: 'x' }, scope: 'global' })
        expect(acl.text).toContain('security_admin')
        expect(call('sn_query', { table: 'basic_auth_credentials' }).isError).toBe(true)
        expect(call('sn_query', { table: 'discovery_credentials_ssh' }).isError).toBe(true)
        expect(call('sn_query', { table: 'sp_theme' }).isError).toBe(false)
    })

    test('delete_artifact deletes in scope and verifies the DELETE capture', () => {
        db.sp_theme!.push({ sys_id: THEME, name: 'Old', sys_scope: 'global' })
        inGlobal()
        const res = connect().call('sn_dev_delete_artifact', { table: 'sp_theme', sys_id: THEME, scope: 'global' })
        expect(res.isError).toBe(false)
        expect(res.json.captured.action).toBe('DELETE')
        expect(res.json.warnings).toEqual([])
        expect(db.sp_theme).toHaveLength(0)
    })

    test("attach_file copies the story's attachment into an image field through a staged file", () => {
        db.sp_theme!.push({ sys_id: THEME, name: 'Brand', sys_scope: 'global' })
        const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
        attachments.push({ sys_id: 'b'.repeat(32), file_name: 'logo.png', table_name: 'rm_story', table_sys_id: STORY, content_type: 'image/png', size_bytes: String(png.length), data: png })
        inGlobal()
        const { call, calls } = connect()
        const res = call('sn_dev_attach_file', { table: 'sp_theme', sys_id: THEME, scope: 'global', source_attachment_sys_id: 'b'.repeat(32), image_field: 'logo' })
        expect(res.isError).toBe(false)
        expect(calls.find((c) => c.path.endsWith('/file') && c.method === 'GET')!.download).toBe(true)
        const uploaded = attachments[1]!
        expect(uploaded).toMatchObject({ table_name: 'ZZ_YYsp_theme', table_sys_id: THEME, file_name: 'logo', content_type: 'image/png' })
        expect([...uploaded.data!]).toEqual([...png])
        expect(db.sp_theme![0]!.logo).toBe(uploaded.sys_id)
        expect(res.json.attachment.size_bytes).toBe(png.length)
        expect(res.json.captured.update_set_sys_id).toBe(US_GLOBAL)
        expect(res.json.warnings).toEqual([])
    })

    test('attach_file uploads base64 content as a plain attachment', () => {
        db.sp_theme!.push({ sys_id: THEME, name: 'Brand', sys_scope: 'global' })
        inGlobal()
        const res = connect().call('sn_dev_attach_file', {
            table: 'sp_theme',
            sys_id: THEME,
            scope: 'global',
            content_base64: 'data:text/plain;base64,aGVsbG8=',
            file_name: 'hello.txt',
            content_type: 'text/plain',
        })
        expect(res.isError).toBe(false)
        expect(attachments[0]).toMatchObject({ table_name: 'sp_theme', table_sys_id: THEME, file_name: 'hello.txt', content_type: 'text/plain' })
        expect(new TextDecoder().decode(attachments[0]!.data)).toBe('hello')
        expect(res.json.warnings.join(' ')).toContain('may not travel')
    })

    test('attach_file refuses non-image fields, bad base64 and missing sources, before changing anything', () => {
        db.sp_theme!.push({ sys_id: THEME, name: 'Brand', sys_scope: 'global' })
        inGlobal()
        const { call } = connect()
        expect(call('sn_dev_attach_file', { table: 'sp_theme', sys_id: THEME, scope: 'global' }).isError).toBe(true)
        const field = call('sn_dev_attach_file', { table: 'sp_theme', sys_id: THEME, scope: 'global', content_base64: 'iVBORw0KGgo=', content_type: 'image/png', image_field: 'name' })
        expect(field.text).toContain('not an image field')
        const bad = call('sn_dev_attach_file', { table: 'sp_theme', sys_id: THEME, scope: 'global', content_base64: 'not base64!', file_name: 'x.bin' })
        expect(bad.text).toContain('not valid base64')
        expect(attachments).toHaveLength(0)
    })

    test('move_updates moves a record\'s change out of Default, and refuses another scope\'s set', () => {
        db.sys_update_set!.push({ sys_id: '7'.repeat(32), name: 'Default', state: 'in progress', application: 'global', parent: '', is_default: 'true' })
        db.sys_update_xml!.push({ sys_id: 'c'.repeat(32), name: `sp_theme_${THEME}`, type: 'Theme', target_name: 'Brand', action: 'INSERT_OR_UPDATE', application: 'global', update_set: '7'.repeat(32) })
        const { call } = connect()
        const wrong = call('sn_dev_move_updates', { target_update_set_sys_id: US_HR, records: [{ table: 'sp_theme', sys_id: THEME }] })
        expect(wrong.isError).toBe(true)
        expect(wrong.text).toContain('Nothing was moved')
        const res = call('sn_dev_move_updates', { target_update_set_sys_id: US_GLOBAL, records: [{ table: 'sp_theme', sys_id: THEME }] })
        expect(res.isError).toBe(false)
        expect(res.json.updates[0]).toMatchObject({ changed: true, from: 'Default' })
        expect(db.sys_update_xml!.find((x) => x.sys_id === 'c'.repeat(32))!.update_set).toBe(US_GLOBAL)
        const toDefault = call('sn_dev_move_updates', { target_update_set_sys_id: '7'.repeat(32), update_xml_sys_ids: ['c'.repeat(32)] })
        expect(toDefault.text).toContain('Default')
    })
})

describe('review and complete', () => {
    beforeEach(() => {
        db.sys_update_set!.find((u) => u.sys_id === US_HR)!.parent = US_PARENT
        db.sys_update_set!.find((u) => u.sys_id === US_GLOBAL)!.parent = US_PARENT
        db.sys_update_xml!.push(
            { sys_id: 'x1', name: 'sys_script_abc', type: 'Business Rule', target_name: 'Assign', action: 'INSERT_OR_UPDATE', application: SCOPE_HR, update_set: US_HR, sys_updated_by: 'dev.user' },
            { sys_id: 'x2', name: 'sys_script_include_def', type: 'Script Include', target_name: 'Util', action: 'INSERT_OR_UPDATE', application: 'global', update_set: US_HR, sys_updated_by: 'dev.user' },
            { sys_id: 'x3', name: 'sys_app_module_ghi', type: 'Module', target_name: 'Menu', action: 'DELETE', application: 'global', update_set: US_GLOBAL, sys_updated_by: 'dev.user' },
        )
    })

    test('review covers the batch and flags scope mismatches and deletes', () => {
        const res = connect().call('sn_dev_review_update_set', { update_set_sys_id: US_PARENT })
        expect(res.isError).toBe(false)
        expect(res.json.sets.map((s: any) => s.update_set.sys_id)).toEqual([US_PARENT, US_HR, US_GLOBAL])
        const hr = res.json.sets[1]
        expect(hr.count).toBe(2)
        expect(hr.findings.join(' ')).toContain('another application')
        expect(res.json.sets[2].findings.join(' ')).toContain('DELETE')
    })

    test('complete refuses a batch child and completes the whole batch from its base', () => {
        const { call } = connect()
        const child = call('sn_dev_complete_update_set', { update_set_sys_id: US_HR })
        expect(child.isError).toBe(true)
        expect(child.text).toContain('Complete the batch base')

        const res = call('sn_dev_complete_update_set', { update_set_sys_id: US_PARENT })
        expect(res.isError).toBe(false)
        expect(res.json.completed).toHaveLength(3)
        for (const id of [US_PARENT, US_HR, US_GLOBAL]) expect(db.sys_update_set!.find((u) => u.sys_id === id)!.state).toBe('complete')
    })

    test('complete refuses empty work update sets', () => {
        db.sys_update_xml = []
        const res = connect().call('sn_dev_complete_update_set', { update_set_sys_id: US_PARENT })
        expect(res.isError).toBe(true)
        expect(res.text).toContain('captured nothing')
        expect(db.sys_update_set!.find((u) => u.sys_id === US_HR)!.state).toBe('in progress')
    })
})

describe('sn_dev_record_test_steps', () => {
    const plan = {
        story: 'STRY0010001',
        title: 'Onboarding task auto-assignment',
        acceptance_criteria: ["Tasks are assigned to the location's HR group"],
        preconditions: ['Impersonate an HR manager (role sn_hr_core.manager)'],
        steps: [{ action: 'Open HR > Onboarding > New and submit a case for a London employee', expected: "Each onboarding task's Assignment group is London HR" }],
        negative_steps: [{ action: 'Submit a case for an employee with no location', expected: 'Tasks fall back to the HR default group' }],
    }

    test('creates a testing task and a story work note with the formatted plan', () => {
        const res = connect().call('sn_dev_record_test_steps', plan)
        expect(res.isError).toBe(false)
        expect(res.json.saved.scrum_task.created).toBe(true)
        expect(res.json.saved.story_work_note).toBe(true)
        const task = db.rm_scrum_task![0]!
        expect(task.type).toBe('4')
        expect(task.description).toContain("Expected: Each onboarding task's Assignment group is London HR")
        expect(task.description).toContain('Requested by: Jane Dev (jane.dev)')
        const note = db.rm_story![0]!.work_notes!
        expect(note).toStartWith('[code]<h3>Manual test plan: Onboarding task auto-assignment</h3>')
        expect(note).toEndWith('[/code]')
        expect(note).toContain("<li>Open HR &gt; Onboarding &gt; New and submit a case for a London employee<br><em>Expected:</em> Each onboarding task's")
        expect(note).toContain('<strong>Requested by:</strong> Jane Dev (jane.dev)')
        expect(res.json.test_plan).toContain('MANUAL TEST PLAN')
    })

    test('updates the existing testing task instead of creating another', () => {
        db.rm_scrum_task!.push({ sys_id: '99999999999999999999999999999999', number: 'STSK0010009', story: STORY, type: '4' })
        const res = connect().call('sn_dev_record_test_steps', { ...plan, save_to: 'scrum_task' })
        expect(res.json.saved.scrum_task).toMatchObject({ sys_id: '99999999999999999999999999999999', created: false })
        expect(db.rm_scrum_task).toHaveLength(1)
        expect(db.rm_story![0]!.work_notes).toBeUndefined()
    })

    test('formatTestPlan numbers steps and lists update sets', () => {
        const text = formatTestPlan({ number: 'STRY1', short_description: 'x' }, { title: 'T', steps: [{ action: 'a1', expected: 'e1' }] }, ['US1 (Global, in progress)'])
        expect(text).toContain('1. a1\n   Expected: e1')
        expect(text).toContain('Update sets under test:\n1. US1 (Global, in progress)')
        expect(text).not.toContain('Requested by')
    })

    test('formatTestPlanHtml leaves out empty sections', () => {
        const html = formatTestPlanHtml({ number: 'STRY1', short_description: 'a & b' }, { title: 'T', steps: [{ action: 'a1', expected: 'e1' }] }, [])
        expect(html).toBe(
            '<h3>Manual test plan: T</h3><p><strong>Story:</strong> STRY1 - a &amp; b</p><h4>Steps</h4><ol><li>a1<br><em>Expected:</em> e1</li></ol>' +
                '<p><strong>Record PASS/FAIL for each step.</strong> A FAIL should note the actual result and a screenshot.</p>',
        )
    })
})

describe('sn_dev_attach_run_log', () => {
    const log = {
        story: 'STRY0010001',
        summary: 'Built the onboarding auto-assignment business rule in x_acme_hr.',
        agent: 'Claude Code',
        actions: [
            { tool: 'sn_dev_get_story', description: 'Read STRY0010001 requirements' },
            { tool: 'sn_dev_save_artifact', description: 'Created business rule Assign onboarding tasks', result: 'created, captured in STRY0010001 - x_acme_hr - Assignment' },
        ],
        artifacts: [{ table: 'sys_script', name: 'Assign onboarding tasks', change: 'created' }],
        open_items: ['Create the read ACL by hand'],
    }

    test("attaches a .txt log with the agent's actions, the caller and the story's captured changes, plus a work note", () => {
        db.rm_scrum_task!.push({ sys_id: '9'.repeat(32), number: 'STSK0010001', story: STORY, short_description: 'Build rule', type: '2', state: '3' })
        db.sys_update_xml!.push({
            sys_id: 'c'.repeat(32),
            name: 'sys_script_abc',
            type: 'Business Rule',
            target_name: 'Assign onboarding tasks',
            action: 'INSERT_OR_UPDATE',
            application: SCOPE_HR,
            update_set: US_HR,
            sys_updated_by: 'dev.user',
            sys_updated_on: '2026-12-22 10:00:00',
        })
        const { call, calls } = connect()
        const res = call('sn_dev_attach_run_log', log)
        expect(res.isError).toBe(false)
        const file = attachments[0]!
        expect(file).toMatchObject({ table_name: 'rm_story', table_sys_id: STORY, content_type: 'text/plain' })
        expect(file.file_name).toMatch(/^STRY0010001-agent-run-\d{8}-\d{6}\.txt$/)
        const text = new TextDecoder().decode(file.data)
        expect(text).toContain('AGENT RUN LOG: STRY0010001')
        expect(text).toContain('2. [sn_dev_save_artifact] Created business rule Assign onboarding tasks\n   Result: created')
        expect(text).toContain('- created: sys_script "Assign onboarding tasks"')
        expect(text).toContain('STSK0010001 [3] Build rule')
        expect(text).toContain('INSERT_OR_UPDATE Business Rule "Assign onboarding tasks" by dev.user')
        expect(text).toContain('Requested by: Jane Dev (jane.dev) (control instance)')
        expect(text).toContain('Run as: Dev User (dev.user)')
        expect(res.json.attachment.size_bytes).toBe(file.data!.length)
        expect(calls.find((c) => c.path === '/api/now/attachment/file')!.body).toBeUndefined()
        expect(db.rm_story![0]!.work_notes).toBe(
            `[code]<p><strong>Agent run log attached:</strong> <code>${file.file_name}</code></p><p>${log.summary}</p>` +
                '<p><strong>Files changed:</strong></p><ul><li>created: sys_script <code>Assign onboarding tasks</code></li></ul>' +
                `<p><strong>Open items:</strong></p><ul><li>Create the read ACL by hand</li></ul>${SIGNED}[/code]`,
        )
    })

    test('the work note keeps a bulleted summary as a list and caps long lists', () => {
        const artifacts = Array.from({ length: 17 }, (_, i) => ({ table: 'sys_script', name: `Rule ${i + 1}`, change: 'created' }))
        const { call } = connect()
        const res = call('sn_dev_attach_run_log', { ...log, summary: '- Built the rules\n- Moved 2 updates out of Default', artifacts, open_items: [] })
        expect(res.isError).toBe(false)
        const note = String(db.rm_story![0]!.work_notes)
        expect(note).toContain('</p><ul><li>Built the rules</li><li>Moved 2 updates out of Default</li></ul>')
        expect(note).toContain('<li>created: sys_script <code>Rule 15</code></li><li>… and 2 more (see the log)</li></ul>')
        expect(note).not.toContain('Rule 16')
        expect(note).not.toContain('Open items')
    })

    test('honours file_name and add_work_note=false, and refuses non-.txt names', () => {
        const { call } = connect()
        const bad = call('sn_dev_attach_run_log', { ...log, file_name: 'run.log' })
        expect(bad.isError).toBe(true)
        const res = call('sn_dev_attach_run_log', { ...log, file_name: 'run.txt', add_work_note: false })
        expect(res.isError).toBe(false)
        expect(attachments).toHaveLength(1)
        expect(attachments[0]!.file_name).toBe('run.txt')
        expect(db.rm_story![0]!.work_notes).toBeUndefined()
    })

    test('formatRunLog leaves out empty sections', () => {
        const text = formatRunLog({ number: 'STRY1', short_description: 'x' }, { summary: 's', actions: [{ description: 'did a' }] }, { generated_at: 't', scrum_tasks: [], update_sets: [] })
        expect(text).toContain('1. did a')
        expect(text).not.toContain('Scrum tasks')
        expect(text).not.toContain('Decisions')
        expect(text).not.toContain('Requested by')
    })
})

describe('helpers', () => {
    test('utf8Length matches TextEncoder', () => {
        for (const s of ['', 'ascii', 'café', '→ ✓', '😀 emoji', 'mixed é → 😀']) expect(utf8Length(s)).toBe(new TextEncoder().encode(s).length)
    })

    test('checkBase64 sizes padded and unpadded content and strips data: prefixes', () => {
        expect(checkBase64('aGVsbG8=').bytes).toBe(5)
        expect(checkBase64('aGVsbG8').bytes).toBe(5)
        expect(checkBase64('aGVs\nbG8h').bytes).toBe(6)
        expect(checkBase64('data:image/png;base64,iVBORw0KGgo=')).toEqual({ base64: 'iVBORw0KGgo=', bytes: 8 })
        expect(() => checkBase64('a')).toThrow(/not valid base64/)
        expect(() => checkBase64('ab$c')).toThrow(/not valid base64/)
    })
})

// ---------------------------------------------------------------------------
// Flow authoring. A fake Flow Designer API and a test-only adapter for it: the real adapters are release-specific
// and are added only after the spike (docs/flow_designer_rest.md §7).

const ACTION_LOOKUP = 'b93f42810b30030085c083eb37673a63'
const ACTION_LOG = '0e0ae8c2531003003bf1d9109ec587c8'

/** Set to make the fake Flow Designer fail a route, e.g. 'PUT' to fail the save after the create. */
let fdFail: string | undefined

function seedFlows() {
    fdFail = undefined
    db.sys_properties = [{ sys_id: 'p'.repeat(32), name: 'glide.war', value: 'glide-brazil-08-25-2026__patch1-09-21-2026_10-05-2026_1244.zip' }]
    db.sys_hub_action_type_definition = [
        { sys_id: ACTION_LOOKUP, name: 'Look Up Record', internal_name: 'look_up_record', sys_scope: 'global', active: 'true', state: 'published', description: 'Look up a record' },
        { sys_id: ACTION_LOG, name: 'Log', internal_name: 'log', sys_scope: 'global', active: 'true', state: 'published', description: 'Log a message' },
    ]
    db.sys_hub_action_input = [
        { sys_id: 'i1'.padEnd(32, '0'), model: ACTION_LOOKUP, element: 'table', label: 'Table', internal_type: 'table_name', mandatory: 'true', order: '0' },
        { sys_id: 'i2'.padEnd(32, '0'), model: ACTION_LOOKUP, element: 'conditions', label: 'Conditions', internal_type: 'conditions', mandatory: 'false', order: '1' },
        { sys_id: 'i3'.padEnd(32, '0'), model: ACTION_LOG, element: 'message', label: 'Message', internal_type: 'string', mandatory: 'true', order: '0' },
    ]
    db.sys_hub_action_output = [{ sys_id: 'o1'.padEnd(32, '0'), model: ACTION_LOOKUP, element: 'Record', label: 'Record', internal_type: 'document_id', order: '0' }]
    db.sys_hub_flow = []
    db.sys_hub_flow_input = []
    db.sys_hub_flow_output = []
    db.sys_update_set!.push({ sys_id: US_GLOBAL.replace(/6/g, '7'), name: 'STRY0010001 - Global - Flows', state: 'in progress', application: 'global', parent: '', is_default: 'false' })
}

/** The fake Flow Designer API: stores the payload on the sys_hub_flow row and captures it like a real save. */
const flowDesignerHandler: Handler = (call) => {
    if (fdFail === call.method) return { status: 500, body: { error: { message: 'Flow Designer failed' } } }
    const m = /^\/api\/now\/processflow\/flow(?:\/([0-9a-f]{32}))?(\/publish)?$/.exec(call.path)
    if (!m) return undefined
    const [, id, publish] = m
    const scope = db.sys_user_preference!.find((p) => p.name === 'apps.current_app')?.value ?? 'global'
    if (call.method === 'POST' && !id) {
        const body = call.body as { name: string }
        const rec: Rec = { sys_id: String(nextId++).padStart(32, 'c'), name: body.name, type: 'flow', status: 'draft', active: 'false', sys_scope: scope, payload: '{}' }
        db.sys_hub_flow!.push(rec)
        capture('sys_hub_flow', rec, 'INSERT_OR_UPDATE')
        return { status: 201, body: { result: { id: rec.sys_id } } }
    }
    const rec = db.sys_hub_flow!.find((r) => r.sys_id === id)
    if (!rec) return undefined
    if (call.method === 'GET') return { body: { result: JSON.parse(rec.payload!) } }
    if (call.method === 'PUT') {
        rec.payload = JSON.stringify(call.body)
        capture('sys_hub_flow', rec, 'INSERT_OR_UPDATE')
        return { body: { result: { id } } }
    }
    if (call.method === 'POST' && publish) {
        Object.assign(rec, { status: 'published', master_snapshot: 'd'.repeat(32), version: '1' }, (call.body as { activate: boolean }).activate ? { active: 'true' } : {})
        capture('sys_hub_flow', rec, 'INSERT_OR_UPDATE')
        return { body: { result: { status: 'published', version: '1' } } }
    }
    return undefined
}

/** Serializes resolved steps with component sys_ids, the way a real adapter maps refs to Flow Designer's ids. */
const toPayloadSteps = (steps: ResolvedStep[]): unknown[] =>
    steps.map((s) =>
        s.kind === 'action' || s.kind === 'subflow'
            ? { id: s.id, kind: s.kind, component: s.component.sys_id, inputs: Object.fromEntries(Object.entries(s.inputs).map(([k, v]) => [k, v.kind === 'literal' ? v.value : v.kind === 'pill' ? v.pill.text : v.text])) }
            : s.kind === 'if'
              ? { id: s.id, kind: 'if', condition: s.condition.text, then: toPayloadSteps(s.then), else: toPayloadSteps(s.else) }
              : s.kind === 'for_each'
                ? { id: s.id, kind: 'for_each', items: s.items.text, do: toPayloadSteps(s.do) }
                : { id: s.id, kind: 'end' },
    )

const fakeAdapter: FlowAdapter = {
    family: 'brazil',
    verifiedBuilds: ['test'],
    routes: {
        create: { method: 'POST', path: '/api/now/processflow/flow' },
        load: { method: 'GET', path: '/api/now/processflow/flow/{sys_id}' },
        save: { method: 'PUT', path: '/api/now/processflow/flow/{sys_id}' },
        publish: { method: 'POST', path: '/api/now/processflow/flow/{sys_id}/publish' },
    },
    triggers: ['record_created', 'record_updated'],
    load: (fd, id) => fd.call('load', [id]),
    toSpec(raw, byId) {
        const p = raw as { spec: FlowSpec; steps: any[] }
        const back = (steps: any[]): FlowSpec['steps'] =>
            steps.map((s) =>
                s.kind === 'action' ? { id: s.id, action: byId('action', s.component).ref, inputs: s.inputs } : s.kind === 'if' ? { id: s.id, if: s.condition, then: back(s.then), else: back(s.else) } : { id: s.id, end: true },
            )
        return { ...p.spec, steps: back(p.steps) }
    },
    save(fd, flow, existing, progress) {
        let id = existing
        if (!id) {
            id = fd.call<{ id: string }>('create', [], { body: { name: flow.spec.name } }).id
            progress.created(id)
            progress.done('create')
        }
        const { steps: _s, ...spec } = flow.spec
        fd.call('save', [id], { body: { spec, steps: toPayloadSteps(flow.steps) } })
        progress.done('save')
        return { sys_id: id }
    },
    publish(fd, id, { activate }) {
        const r = fd.call<{ status: 'published'; version: string }>('publish', [id], { body: { activate } })
        return { status: r.status, version: r.version, errors: [] }
    },
}

const FLOWS: Partial<TargetRow> = { ...WRITES, allow_flow_authoring: true }
const US_FLOWS = US_GLOBAL.replace(/6/g, '7')

const SPEC: FlowSpec = {
    name: 'Log P1 manager',
    scope: 'global',
    trigger: { type: 'record_created', table: 'incident', condition: 'priority=1' },
    steps: [
        { id: 's1', action: 'look_up_record', inputs: { table: 'sys_user_group', conditions: 'sys_id={{trigger.current.assignment_group}}' } },
        { id: 's2', if: '{{s1.record.manager}} is not empty', then: [{ id: 's3', action: 'log', inputs: { message: 'Manager {{s1.Record.manager}}' } }] },
    ],
}

const fdCalls = (calls: RecordedCall[]) => calls.filter((c) => c.path.startsWith('/api/now/processflow/')).map((c) => `${c.method} ${c.path}`)

describe('flow authoring: no verified release', () => {
    beforeEach(seedFlows)

    test('sn_dev_flow_actions works from the Table API and says the release is unverified', () => {
        const res = connect(FLOWS).call('sn_dev_flow_actions', {})
        expect(res.isError).toBe(false)
        expect(res.json.actions.map((a: { ref: string }) => a.ref)).toEqual(['look_up_record', 'log'])
        expect(res.json.release).toEqual({ family: 'brazil', build: db.sys_properties![0]!.value, flow_designer_calls_verified: false })
        const detail = connect(FLOWS).call('sn_dev_flow_actions', { names: ['look_up_record', 'nope'] })
        expect(detail.json.details[0]).toMatchObject({ ref: 'look_up_record', inputs: [{ name: 'table', mandatory: true }, { name: 'conditions' }], outputs: [{ name: 'Record' }] })
        expect(detail.json.details[1]).toMatchObject({ ref: 'nope', error: expect.stringMatching(/No published/) })
    })

    test('save, get and publish refuse before any Flow Designer call or context switch', () => {
        const { call, calls } = connect(FLOWS)
        const res = call('sn_dev_flow_save', { spec: SPEC })
        expect(res.isError).toBe(true)
        expect(res.text).toMatch(/isn't verified on the target's release \(brazil.*Verified releases: none yet/s)
        expect(call('sn_dev_flow_get', { sys_id: SYS_ID_FLOW }).text).toMatch(/isn't verified/)
        expect(call('sn_dev_flow_publish', { sys_id: SYS_ID_FLOW, activate: true }).text).toMatch(/isn't verified/)
        expect(fdCalls(calls)).toEqual([])
        expect(calls.some((c) => c.method !== 'GET')).toBe(false)
    })
})

const SYS_ID_FLOW = 'c'.repeat(32)

describe('flow authoring: verified release (fake adapter)', () => {
    let unregister: () => void
    beforeEach(() => {
        seedFlows()
        unregister = registerFlowAdapter(fakeAdapter)
    })
    afterEach(() => unregister())

    test('save creates a draft in the scope and update set, reads it back and checks capture', () => {
        const { call, calls, audits } = connect(FLOWS)
        const res = call('sn_dev_flow_save', { spec: SPEC, update_set_sys_id: US_FLOWS })
        expect(res.isError).toBe(false)
        expect(res.json).toMatchObject({
            name: 'Log P1 manager',
            action: 'created',
            status: 'draft',
            published: false,
            steps: 3,
            scope: 'global',
            update_set: { sys_id: US_FLOWS },
            captured: { update_set_sys_id: US_FLOWS },
            warnings: [],
            flow_designer_calls: ['POST create', 'PUT save'],
        })
        const id = res.json.sys_id
        expect(fdCalls(calls)).toEqual(['POST /api/now/processflow/flow', `PUT /api/now/processflow/flow/${id}`, `GET /api/now/processflow/flow/${id}`])
        // The pill's output name was normalized to the target's spelling before it was sent.
        const saved = JSON.parse(db.sys_hub_flow![0]!.payload!)
        expect(saved.steps[0].component).toBe(ACTION_LOOKUP)
        expect(saved.steps[1].condition).toBe('{{s1.record.manager}} is not empty')
        expect(audits.at(-1)!.audit).toMatchObject({ sys_id: id, fields: ['flow_spec', 'steps:3'] })
    })

    test('a bad spec changes nothing on the target', () => {
        const { call, calls } = connect(FLOWS)
        const res = call('sn_dev_flow_save', { spec: { ...SPEC, steps: [{ id: 's1', action: 'log', inputs: { message: '{{s9.x}}' } }] } })
        expect(res.text).toMatch(/Nothing was saved.*refers to "s9"/s)
        expect(calls.some((c) => c.method !== 'GET')).toBe(false)
    })

    test('unsupported trigger types are refused for the release', () => {
        const res = connect(FLOWS).call('sn_dev_flow_save', { spec: { ...SPEC, trigger: { type: 'daily', time: '08:00:00' } } })
        expect(res.text).toMatch(/daily trigger isn't supported on brazil yet/)
    })

    test('a second create with the same name is refused; updating by sys_id replaces the draft', () => {
        const first = connect(FLOWS).call('sn_dev_flow_save', { spec: SPEC, update_set_sys_id: US_FLOWS }).json
        const again = connect(FLOWS).call('sn_dev_flow_save', { spec: SPEC })
        expect(again.text).toMatch(new RegExp(`already exists in global \\(${first.sys_id}, draft\\)`))
        const edited = { ...SPEC, steps: [SPEC.steps[0]!] }
        const upd = connect(FLOWS).call('sn_dev_flow_save', { spec: edited, sys_id: first.sys_id })
        expect(upd.json).toMatchObject({ action: 'updated', steps: 1, sys_id: first.sys_id })
        expect(db.sys_hub_flow).toHaveLength(1)
    })

    test('a failure part-way says what completed and which draft to retry with', () => {
        fdFail = 'PUT'
        const res = connect(FLOWS).call('sn_dev_flow_save', { spec: SPEC, update_set_sys_id: US_FLOWS })
        expect(res.isError).toBe(true)
        const id = db.sys_hub_flow![0]!.sys_id
        expect(res.text).toMatch(/ServiceNow 500: Flow Designer failed/)
        expect(res.text).toMatch(/Completed Flow Designer calls: create\./)
        expect(res.text).toContain(`sn_dev_flow_save again with sys_id=${id}`)
    })

    test('get returns the flow as a spec', () => {
        const id = connect(FLOWS).call('sn_dev_flow_save', { spec: SPEC, update_set_sys_id: US_FLOWS }).json.sys_id
        const res = connect(FLOWS).call('sn_dev_flow_get', { sys_id: id })
        expect(res.json).toMatchObject({ sys_id: id, status: 'draft', steps: 3, spec: { name: SPEC.name, trigger: SPEC.trigger, steps: [{ id: 's1', action: 'look_up_record' }, { id: 's2' }] } })
    })

    test('publish activates in the flow\'s scope and reports the version', () => {
        const id = connect(FLOWS).call('sn_dev_flow_save', { spec: SPEC, update_set_sys_id: US_FLOWS }).json.sys_id
        const res = connect(FLOWS).call('sn_dev_flow_publish', { sys_id: id, activate: true })
        expect(res.json).toMatchObject({ status: 'published', active: true, published: true, version: '1', publish: { status: 'published' }, captured: { update_set_sys_id: US_FLOWS }, warnings: [] })
    })

    test('flows can\'t be written as plain application files', () => {
        dbObjects.sys_hub_flow = { name: 'sys_hub_flow', label: 'Flow', 'super_class.name': 'sys_metadata' }
        const res = connect(FLOWS).call('sn_dev_save_artifact', { table: 'sys_hub_flow', values: { name: 'x' }, scope: 'global' })
        expect(res.text).toMatch(/part of a Flow Designer flow.*sn_dev_flow_save/)
    })

    test('flow authoring off: the tools are not served, even with a verified adapter', () => {
        const res = connect({ ...WRITES }).call('sn_dev_flow_save', { spec: SPEC })
        expect(res.text).toBe('Unknown tool: sn_dev_flow_save')
    })
})
