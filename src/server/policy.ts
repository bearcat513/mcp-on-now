import { inputError } from './errors.ts'
import type { Metadata } from './metadata.ts'
import type { FieldRule, TablePatterns } from './patterns.ts'

export interface PolicyConfig {
    /** null = every table. */
    allowedTables: TablePatterns | null
    deniedTables: TablePatterns | null
    /** null = no table is writable through the generic write tools. */
    writableTables: TablePatterns | null
    deniedFields: readonly FieldRule[]
}

// ---------------------------------------------------------------------------
// javascript: in encoded queries

const JS_ARG = String.raw`(?:-?\d{1,6}|'[0-9a-z:\- ]{0,20}')`
const JS_ARGS = String.raw`\(\s*(?:${JS_ARG}(?:\s*,\s*${JS_ARG})*)?\s*\)`
const JS_ALLOWED = new RegExp(
    '^(?:' +
        [
            String.raw`gs\.(?:getUserID|getUserName|beginningOf[A-Za-z0-9]+|endOf[A-Za-z0-9]+|(?:days|hours|minutes|months|quarters|years)Ago(?:Start|End)?|dateGenerate)${JS_ARGS}`,
            String.raw`gs\.getUser\(\)\.(?:getMyGroups|getID)\(\)`,
            String.raw`getMyGroups\(\)`,
            String.raw`getMyAssignmentGroups\(\)`,
        ].join('|') +
        String.raw`)\s*;?$`,
)

export const ALLOWED_JAVASCRIPT_HELP =
    'gs.getUserID(), gs.getUserName(), gs.getUser().getMyGroups(), getMyGroups(), gs.beginningOfToday() and the other ' +
    'gs.beginningOf…()/gs.endOf…() helpers, gs.daysAgo(n), gs.daysAgoStart(n), gs.daysAgoEnd(n), gs.hoursAgo(n), ' +
    "gs.monthsAgo(n), gs.yearsAgo(n) and gs.dateGenerate('yyyy-mm-dd','hh:mm:ss')"

/** Rejects any javascript: expression in an encoded query that isn't a known date or current-user helper. */
export function assertSafeJavascript(query: string) {
    const re = /javascript:/gi
    let m: RegExpExecArray | null
    while ((m = re.exec(query))) {
        const rest = query.slice(m.index + m[0].length)
        const expr = /^[^@^]*/.exec(rest)![0]
        // `^^` is an escaped caret inside a value, so the expression would continue past it.
        if (rest.slice(expr.length).startsWith('^^') || !JS_ALLOWED.test(expr.trim())) {
            throw inputError(`javascript:${expr.slice(0, 80)} is not allowed in queries. Allowed expressions: ${ALLOWED_JAVASCRIPT_HELP}.`)
        }
    }
}

// ---------------------------------------------------------------------------
// Encoded query parsing

/**
 * Lists the field names (including dot-walked paths) an encoded query refers to.
 * Field names are lowercase and operators are uppercase or symbols, which makes the split reliable.
 */
export function queryFields(query: string): { fields: string[]; relatedListQuery: boolean } {
    const fields = new Set<string>()
    let relatedListQuery = false
    for (let token of query.replaceAll('^^', '\u0000').split('^')) {
        if (token.startsWith('RLQUERY') || token.startsWith('ENDRLQUERY')) {
            relatedListQuery = true
            continue
        }
        const order = /^(?:ORDERBYDESC|ORDERBY|GROUPBY)([a-z0-9_.]+)/.exec(token)
        if (order) {
            fields.add(order[1]!)
            continue
        }
        token = token.replace(/^(?:NQ|OR)/, '')
        if (/^(?:123TEXTQUERY321|IR_)/.test(token)) continue
        const cond = /^([a-z0-9_]+(?:\.[a-z0-9_]+)*)([\s\S]*)$/.exec(token)
        if (!cond) continue
        fields.add(cond[1]!)
        // Operators that compare against another field carry a field name as their value.
        const other = /^(?:N?SAMEAS|GT_FIELD|LT_FIELD|GT_OR_EQUALS_FIELD|LT_OR_EQUALS_FIELD)([a-z0-9_.]+)/.exec(cond[2]!)
        if (other) fields.add(other[1]!)
    }
    return { fields: [...fields], relatedListQuery }
}

// ---------------------------------------------------------------------------

/** Table, field and query checks for one request. */
export function makePolicy(config: PolicyConfig, meta: Pick<Metadata, 'hierarchy' | 'fields'>) {
    /** True when any table or field restriction is configured, so field paths need checking. */
    const restricted = Boolean(config.allowedTables || config.deniedTables || config.deniedFields.length)

    const canRead = (table: string) =>
        (config.allowedTables === null || config.allowedTables.matches(table)) && !config.deniedTables?.matches(table)

    const canWrite = (table: string) => canRead(table) && Boolean(config.writableTables?.matches(table))

    function assertRead(table: string) {
        if (canRead(table)) return
        const allowed = config.allowedTables ? ` Allowed tables: ${config.allowedTables.entries.join(', ')}` : ''
        throw inputError(`Table "${table}" is not allowed.${allowed}`)
    }

    function assertWrite(table: string) {
        assertRead(table)
        if (!canWrite(table)) {
            const writable = config.writableTables?.entries.join(', ') || 'none'
            throw inputError(`Table "${table}" is not writable. Writable tables: ${writable}`)
        }
    }

    function isFieldDenied(table: string, field: string): boolean {
        const rules = config.deniedFields.filter((r) => r.field === field)
        if (!rules.length) return false
        if (rules.some((r) => r.table.matches(table))) return true
        // A rule on a parent table (e.g. task.work_notes) also covers its children (incident).
        const chain = meta.hierarchy(table)
        return rules.some((r) => chain.some((t) => r.table.matches(t)))
    }

    /** Checks one field path: denied fields at every hop, and that each dot-walk lands on an allowed table. */
    function assertFieldPath(table: string, path: string) {
        const segments = path.split('.')
        let current = table
        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i]!
            if (isFieldDenied(current, seg)) {
                throw inputError(`Field "${path}" is not allowed (${current}.${seg} is a denied field on this target).`)
            }
            if (i === segments.length - 1) break

            let info
            try {
                info = meta.fields(current).fields.get(seg)
            } catch (err) {
                const why = err instanceof Error ? err.message : String(err)
                throw inputError(`Can't check the dot-walked field "${path}" (${why}). Use fields without dots instead.`)
            }
            if (!info) {
                throw inputError(`"${seg}" is not a field on ${current} (in "${path}"). Check names with sn_describe_table.`)
            }
            if (!info.reference || info.type === 'glide_list') {
                throw inputError(`"${seg}" on ${current} is not a reference field, so "${path}" can't dot-walk through it.`)
            }
            if (!canRead(info.reference)) {
                throw inputError(`"${path}" dot-walks into table "${info.reference}", which is not allowed.`)
            }
            current = info.reference
        }
    }

    function assertFields(table: string, paths: readonly string[] | undefined) {
        if (!restricted || !paths?.length) return
        for (const p of new Set(paths)) assertFieldPath(table, p)
    }

    function assertQuery(table: string, query: string | undefined) {
        if (!query) return
        assertSafeJavascript(query)
        if (!restricted) return
        const { fields, relatedListQuery } = queryFields(query)
        if (relatedListQuery) {
            throw inputError('Related-list conditions (RLQUERY) are not supported while table restrictions are configured.')
        }
        assertFields(table, fields)
    }

    /** Drops plain (non-dotted) field names that are denied. */
    function allowedFields(table: string, fields: readonly string[]): string[] {
        return fields.filter((f) => f.includes('.') || !isFieldDenied(table, f))
    }

    /** Removes denied top-level fields from records, e.g. when ServiceNow returns more than was asked for. */
    function stripDenied<T>(table: string, records: T[]): T[] {
        if (!config.deniedFields.length) return records
        const keys = new Set<string>()
        for (const r of records) if (r && typeof r === 'object') for (const k of Object.keys(r)) keys.add(k)
        const denied = new Set<string>()
        for (const k of keys) if (!k.includes('.') && isFieldDenied(table, k)) denied.add(k)
        if (!denied.size) return records
        return records.map((r) => {
            if (!r || typeof r !== 'object') return r
            const copy: Record<string, unknown> = { ...(r as Record<string, unknown>) }
            for (const k of denied) delete copy[k]
            return copy as T
        })
    }

    return { restricted, canRead, canWrite, assertRead, assertWrite, isFieldDenied, assertFields, assertQuery, allowedFields, stripDenied }
}

export type Policy = ReturnType<typeof makePolicy>

// ---------------------------------------------------------------------------
// Flow Designer's own REST calls (docs/flow_designer_rest.md)

/**
 * Prefixes every Flow Designer call must start with. These aren't Table API calls, so the table policy can't
 * cover them: each call must match one of a release adapter's fixed path templates under these prefixes.
 */
export const FLOW_DESIGNER_PREFIXES = ['/api/now/processflow/', '/api/now/hub/', '/api/sn_flow_designer/'] as const

/**
 * Flow Designer's GraphQL endpoint. It serves every GraphQL schema on the instance, so a route may use it only as a
 * `graphql` route: one operation on one field of `global.snFlowDesigner`, whose query the client builds from the route
 * and a literal made by graphqlLiteral (docs/flow_designer_rest.md §10).
 */
export const FLOW_DESIGNER_GRAPHQL_PATH = '/api/now/graphql'

/** A GraphQL route: `<operation> { global { snFlowDesigner { <field>(<arg>: <literal>) <selection> } } }`. */
export interface FlowDesignerGraphql {
    operation: 'query' | 'mutation'
    field: string
    arg: string
    /** Fixed selection set, names and braces only, e.g. `{ id actions { inserts { sysId } } }`. */
    selection: string
}

/** One allowed call: a method and a path template whose only variables are `{sys_id}` (32 hex characters). */
export interface FlowDesignerRoute {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    path: string
    graphql?: FlowDesignerGraphql
}

const TEMPLATE_VAR = /\{sys_id\}/g
const GRAPHQL_NAME = /^[_A-Za-z][_0-9A-Za-z]*$/

function templatePattern(path: string): RegExp {
    const literal = path.split('{sys_id}').map((p) => p.replace(/[.*+?^$()|[\]\\]/g, '\\$&'))
    return new RegExp(`^${literal.join('[0-9a-f]{32}')}$`)
}

/**
 * Writes a value as a GraphQL input literal. Strings go through JSON.stringify (a valid GraphQL string, so a value
 * can't close the literal); keys must be GraphQL names; undefined is left out. Anything else is refused.
 */
export function graphqlLiteral(value: unknown): string {
    if (value === null) return 'null'
    if (typeof value === 'string') return JSON.stringify(value)
    if (typeof value === 'boolean') return String(value)
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) throw new Error(`GraphQL literal: ${value} is not a finite number`)
        return String(value)
    }
    if (Array.isArray(value)) return `[${value.map(graphqlLiteral).join(', ')}]`
    if (typeof value === 'object') {
        const parts: string[] = []
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (v === undefined) continue
            if (!GRAPHQL_NAME.test(k)) throw new Error(`GraphQL literal: "${k}" is not a GraphQL name`)
            parts.push(`${k}: ${graphqlLiteral(v)}`)
        }
        return `{${parts.join(', ')}}`
    }
    throw new Error(`GraphQL literal: can't write a ${typeof value}`)
}

/** The query a GraphQL route sends for an argument literal. */
export function graphqlQuery(g: FlowDesignerGraphql, literal: string): string {
    return `${g.operation} { global { snFlowDesigner { ${g.field}(${g.arg}: ${literal}) ${g.selection} } } }`
}

/**
 * True when `text` is one input literal and nothing else: strings closed, brackets balanced, and outside strings only
 * names, numbers, `: , { } [ ]` and spaces, so it can't end the argument list and add another field or operation.
 */
function isOneLiteral(text: string): boolean {
    const stack: string[] = []
    let i = 0
    while (i < text.length) {
        const c = text[i]!
        if (c === '"') {
            i++
            while (i < text.length && text[i] !== '"') {
                if (text[i] === '\\') i++
                else if (text.charCodeAt(i) < 0x20) return false
                i++
            }
            if (i >= text.length) return false
            i++
            continue
        }
        if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']')
        else if (c === '}' || c === ']') {
            if (stack.pop() !== c) return false
            if (stack.length === 0 && text.slice(i + 1).trim() !== '') return false
        } else if (!/[_0-9A-Za-z:,. \-]/.test(c)) return false
        i++
    }
    return stack.length === 0 && /^\s*[{\["0-9a-z-]/.test(text)
}

function checkGraphqlBody(g: FlowDesignerGraphql, body: unknown): boolean {
    if (!body || typeof body !== 'object') return false
    const { query, variables, ...rest } = body as Record<string, unknown>
    if (Object.keys(rest).length || typeof query !== 'string') return false
    if (variables !== undefined && (typeof variables !== 'object' || variables === null || Object.keys(variables).length)) return false
    const head = `${g.operation} { global { snFlowDesigner { ${g.field}(${g.arg}: `
    const tail = `) ${g.selection} } } }`
    if (!query.startsWith(head) || !query.endsWith(tail) || query.length < head.length + tail.length) return false
    return isOneLiteral(query.slice(head.length, query.length - tail.length))
}

/**
 * Checks a release adapter's routes once (fixed prefixes, no variables but `{sys_id}`, GraphQL only as a
 * snFlowDesigner route) and returns a guard that refuses any call that isn't one of them, and every call when flow
 * authoring is off for the target. The model never supplies a path or a query: adapters build them from their
 * routes, validated sys_ids and graphqlLiteral.
 */
export function makeFlowDesignerGuard(routes: Readonly<Record<string, FlowDesignerRoute>>) {
    const compiled = Object.entries(routes).map(([name, r]) => {
        if (r.graphql) {
            const g = r.graphql
            if (r.path !== FLOW_DESIGNER_GRAPHQL_PATH || r.method !== 'POST') {
                throw new Error(`Flow Designer route ${name}: a graphql route is POST ${FLOW_DESIGNER_GRAPHQL_PATH}`)
            }
            if (!GRAPHQL_NAME.test(g.field) || !GRAPHQL_NAME.test(g.arg) || !/^\{[_0-9A-Za-z{}\s]*\}$/.test(g.selection)) {
                throw new Error(`Flow Designer route ${name}: field, arg and selection must be GraphQL names and braces`)
            }
            // one selection set: the first brace closes only at the end
            let depth = 0
            for (let i = 0; i < g.selection.length; i++) {
                const c = g.selection[i]
                depth += c === '{' ? 1 : c === '}' ? -1 : 0
                if (depth <= 0 && i < g.selection.length - 1) depth = -1
                if (depth < 0) break
            }
            if (depth !== 0) throw new Error(`Flow Designer route ${name}: the selection must be one balanced { ... }`)
            return { name, method: r.method, re: /^\/api\/now\/graphql$/, graphql: g }
        }
        if (!FLOW_DESIGNER_PREFIXES.some((p) => r.path.startsWith(p))) {
            throw new Error(`Flow Designer route ${name} (${r.path}) is outside ${FLOW_DESIGNER_PREFIXES.join(', ')}`)
        }
        if (/[{}]/.test(r.path.replace(TEMPLATE_VAR, '')) || /[?#]/.test(r.path)) {
            throw new Error(`Flow Designer route ${name} (${r.path}) may only use {sys_id} and no query string`)
        }
        return { name, method: r.method, re: templatePattern(r.path), graphql: undefined }
    })
    return function assertFlowDesignerCall(config: { allowFlowAuthoring: boolean }, method: string, path: string, body?: unknown) {
        if (!config.allowFlowAuthoring) {
            throw inputError('Flow authoring is off for this target. An MCP admin can turn on "Allow flow authoring" on the target record.')
        }
        const ok = compiled.some((c) => c.method === method && c.re.test(path) && (!c.graphql || checkGraphqlBody(c.graphql, body)))
        if (!ok) {
            const what = path === FLOW_DESIGNER_GRAPHQL_PATH ? `${method} ${path} with this query` : `${method} ${path}`
            throw inputError(`${what} is not an allowed Flow Designer call.`)
        }
    }
}

/** Fills a route's `{sys_id}` placeholders in order, refusing anything that isn't a sys_id. */
export function flowDesignerPath(route: FlowDesignerRoute, ...ids: string[]): string {
    let i = 0
    const path = route.path.replace(TEMPLATE_VAR, () => {
        const id = ids[i++]
        if (!id || !/^[0-9a-f]{32}$/.test(id)) throw inputError(`"${id ?? ''}" is not a sys_id.`)
        return id
    })
    if (i !== ids.length) throw new Error(`${route.path} takes ${i} sys_id(s), got ${ids.length}`)
    return path
}
