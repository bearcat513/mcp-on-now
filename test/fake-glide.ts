/**
 * A small in-memory stand-in for the parts of the platform the chat Script Includes use: GlideRecord, GlideAggregate,
 * GlideDateTime, gs, Class.create, RESTMessageV2 (for the Anthropic API only) and the credentials provider.
 * Values are stored as strings like the platform's (booleans as '1'/'0'); getValue() returns null for empty.
 * Reference fields listed in REFS can be dot-walked in queries ('chat.user') and on records (gr.target.name).
 */
import { readFileSync } from 'node:fs'

type Row = Record<string, string>
type Cond = { field: string; op: string; value: string }

const REFS: Record<string, Record<string, string>> = {
    x_1040823_mcp_now_chat: { user: 'sys_user', target: 'x_1040823_mcp_now_target' },
    x_1040823_mcp_now_chat_message: { chat: 'x_1040823_mcp_now_chat' },
    x_1040823_mcp_now_chat_call: { chat: 'x_1040823_mcp_now_chat', message: 'x_1040823_mcp_now_chat_message', decided_by: 'sys_user', audit: 'x_1040823_mcp_now_audit' },
    x_1040823_mcp_now_audit: { user: 'sys_user', target: 'x_1040823_mcp_now_target' },
    x_1040823_mcp_now_transaction: { user: 'sys_user', target: 'x_1040823_mcp_now_target', audit: 'x_1040823_mcp_now_audit' },
    sys_user_has_role: { user: 'sys_user', role: 'sys_user_role' },
}

const str = (v: unknown): string => (v === true ? '1' : v === false ? '0' : v === null || v === undefined ? '' : String(v))
const pad = (n: number) => String(n).padStart(2, '0')
const hex32 = (n: number) => n.toString(16).padStart(32, '0')

export interface ModelRequest {
    endpoint: string
    headers: Record<string, string>
    body: string
    json: any
}

export class FakeInstance {
    tables = new Map<string, Row[]>()
    clock = Date.UTC(2026, 11, 29, 12, 0, 0)
    ids = 0
    userId = ''
    props: Record<string, string> = {}
    events: Array<{ name: string; parm1: string; parm2: string }> = []
    errors: string[] = []
    modelRequests: ModelRequest[] = []
    /** Answers the next Messages API call: { status, body } (body is JSON-encoded unless it's a string). */
    modelReplies: Array<(req: ModelRequest) => { status: number; body: unknown }> = []
    /** The api_key attribute of the API Key credential on each Connection & Credential alias, by alias sys_id. */
    apiKeys: Record<string, string> = {}

    now(): string {
        const d = new Date(this.clock)
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
    }

    rows(table: string): Row[] {
        if (!this.tables.has(table)) this.tables.set(table, [])
        return this.tables.get(table)!
    }

    insert(table: string, values: Record<string, unknown>): string {
        this.clock += 1000
        const row: Row = { sys_id: hex32(++this.ids), sys_created_on: this.now(), sys_updated_on: this.now() }
        for (const [k, v] of Object.entries(values)) if (v !== undefined) row[k] = str(v)
        this.rows(table).push(row)
        return row.sys_id!
    }

    find(table: string, sysId: string): Row | undefined {
        return this.rows(table).find((r) => r.sys_id === sysId)
    }

    /** A field's value, following references for dotted names. */
    resolve(table: string, row: Row | undefined, field: string): string {
        if (!row) return ''
        const [head, ...rest] = field.split('.')
        if (!rest.length) return row[head!] ?? ''
        const refTable = REFS[table]?.[head!]
        if (!refTable) return ''
        return this.resolve(refTable, this.find(refTable, row[head!] ?? ''), rest.join('.'))
    }

    matches(table: string, row: Row, conds: Cond[]): boolean {
        return conds.every(({ field, op, value }) => {
            const v = this.resolve(table, row, field)
            const num = v !== '' && value !== '' && isFinite(Number(v)) && isFinite(Number(value))
            const a = num ? Number(v) : v
            const b = num ? Number(value) : value
            switch (op) {
                case '=':
                    return v === value
                case '!=':
                    return v !== value
                case 'IN':
                    return value.split(',').includes(v)
                case '>':
                    return a > b
                case '>=':
                    return a >= b
                case '<':
                    return a < b
                case '<=':
                    return a <= b
                default:
                    throw new Error(`fake GlideRecord: operator ${op}`)
            }
        })
    }

    /** The platform globals for `new Function`. */
    globals() {
        const inst = this
        class GlideRecord {
            _table: string
            _conds: Cond[] = []
            _order: Array<{ field: string; desc: boolean }> = []
            _limit = Infinity
            _results: Row[] = []
            _i = -1
            _cur: Row | null = null
            _isNew = false
            constructor(table: string) {
                this._table = table
            }
            initialize() {
                this._cur = {}
                this._isNew = true
            }
            addQuery(field: string, op: unknown, value?: unknown) {
                if (value === undefined) this._conds.push({ field, op: '=', value: str(op) })
                else this._conds.push({ field, op: String(op), value: str(value) })
            }
            orderBy(field: string) {
                this._order.push({ field, desc: false })
            }
            orderByDesc(field: string) {
                this._order.push({ field, desc: true })
            }
            setLimit(n: number) {
                this._limit = n
            }
            query() {
                const rows = inst.rows(this._table).filter((r) => inst.matches(this._table, r, this._conds))
                rows.sort((x, y) => {
                    for (const { field, desc } of this._order) {
                        const a = inst.resolve(this._table, x, field)
                        const b = inst.resolve(this._table, y, field)
                        const num = isFinite(Number(a)) && isFinite(Number(b)) && a !== '' && b !== ''
                        const c = num ? Number(a) - Number(b) : a < b ? -1 : a > b ? 1 : 0
                        if (c) return desc ? -c : c
                    }
                    return 0
                })
                this._results = rows.slice(0, this._limit)
                this._i = -1
            }
            next() {
                this._i++
                const row = this._results[this._i]
                if (!row) return false
                this._load(row)
                return true
            }
            get(id: string) {
                const row = inst.find(this._table, id)
                if (!row) return false
                this._load(row)
                return true
            }
            _load(row: Row) {
                this._cur = { ...row }
                this._isNew = false
                for (const [field, refTable] of Object.entries(REFS[this._table] ?? {})) {
                    ;(this as any)[field] = { ...(inst.find(refTable, row[field] ?? '') ?? {}) }
                }
            }
            getValue(field: string) {
                const v = this._cur?.[field]
                return v === undefined || v === '' ? null : v
            }
            setValue(field: string, value: unknown) {
                if (!this._cur) throw new Error('fake GlideRecord: no current record')
                this._cur[field] = str(value)
            }
            getUniqueValue() {
                return this._cur?.sys_id ?? null
            }
            getDisplayValue(field: string) {
                const refTable = REFS[this._table]?.[field]
                if (!refTable) return this.getValue(field)
                return inst.find(refTable, this._cur?.[field] ?? '')?.name ?? ''
            }
            insert() {
                if (!this._cur) return null
                const { sys_id: _, ...values } = this._cur
                const id = inst.insert(this._table, values)
                this._cur = { ...inst.find(this._table, id)! }
                return id
            }
            update() {
                const row = inst.find(this._table, this._cur?.sys_id ?? '')
                if (!row) return null
                inst.clock += 1000
                Object.assign(row, this._cur, { sys_updated_on: inst.now() })
                return row.sys_id
            }
        }

        class GlideAggregate extends GlideRecord {
            _aggs: Array<{ type: string; field: string }> = []
            _done = false
            addAggregate(type: string, field = '') {
                this._aggs.push({ type, field })
            }
            setGroup() {}
            next() {
                if (this._done) return false
                this._done = true
                return true
            }
            getAggregate(type: string, field = '') {
                if (type === 'COUNT') return String(this._results.length)
                if (type === 'SUM') return String(this._results.reduce((n, r) => n + (Number(r[field]) || 0), 0))
                throw new Error(`fake GlideAggregate: ${type}`)
            }
        }

        class GlideDateTime {
            getValue() {
                return inst.now()
            }
        }

        const gs = {
            getUserID: () => inst.userId,
            getUserName: () => inst.find('sys_user', inst.userId)?.user_name ?? '',
            getUserDisplayName: () => inst.find('sys_user', inst.userId)?.name ?? '',
            generateGUID: () => hex32(++inst.ids + 0xabc000),
            getProperty: (name: string, fallback?: string) => inst.props[name] ?? fallback,
            eventQueue: (name: string, _gr: unknown, parm1: string, parm2: string) => inst.events.push({ name, parm1, parm2 }),
            error: (m: string) => inst.errors.push(m),
            info: () => {},
            beginningOfToday: () => `${inst.now().slice(0, 10)} 00:00:00`,
        }

        class RESTMessageV2 {
            endpoint = ''
            headers: Record<string, string> = {}
            body = ''
            setEndpoint(e: string) {
                this.endpoint = e
            }
            setHttpMethod() {}
            setHttpTimeout() {}
            setRequestHeader(k: string, v: string) {
                this.headers[k] = v
            }
            setRequestBody(b: string) {
                this.body = b
            }
            execute() {
                if (!this.endpoint.startsWith('https://api.anthropic.com/')) throw new Error(`fake RESTMessageV2: unexpected ${this.endpoint}`)
                const req: ModelRequest = { endpoint: this.endpoint, headers: { ...this.headers }, body: this.body, json: JSON.parse(this.body) }
                inst.modelRequests.push(req)
                const next = inst.modelReplies.shift()
                if (!next) throw new Error('fake Anthropic API: no reply scripted')
                const { status, body } = next(req)
                const text = typeof body === 'string' ? body : JSON.stringify(body)
                return { getStatusCode: () => status, getBody: () => text, getErrorMessage: () => '', getHeader: () => 'application/json' }
            }
        }

        const sn_ws = { RESTMessageV2 }
        const sn_cc = {
            StandardCredentialsProvider: class {
                getCredentialByAliasID(aliasSysId: string) {
                    const key = inst.apiKeys[aliasSysId]
                    return key === undefined ? null : { getAttribute: (k: string) => (k === 'api_key' ? key : null) }
                }
            },
        }
        const Class = { create: () => function (this: any, ...args: unknown[]) { this.initialize?.(...args) } }
        class GlideSysAttachment {
            deleteAttachment() {}
        }
        return { Class, gs, GlideRecord, GlideAggregate, GlideDateTime, GlideSysAttachment, sn_ws, sn_cc }
    }
}

/** Evaluates Script Include sources together with the platform globals and extra stand-ins; returns the named classes. */
export function loadScriptIncludes(inst: FakeInstance, files: string[], extra: Record<string, unknown>, names: string[]): Record<string, any> {
    const sources = files.map((f) => readFileSync(new URL(`../src/script-includes/${f}.js`, import.meta.url), 'utf8')).join('\n')
    const globals: Record<string, unknown> = { ...inst.globals(), ...extra }
    const keys = Object.keys(globals)
    return new Function(...keys, `${sources}\nreturn { ${names.join(', ')} };`)(...keys.map((k) => globals[k]))
}
