import { parseTarget, type TargetRow } from '../src/server/config.ts'
import { handleRpc, type CallRecord, type RpcReply } from '../src/server/mcp/dispatch.ts'
import { buildServer } from '../src/server/mcp/server.ts'
import type { ProfileName } from '../src/server/profiles.ts'
import { interpretResponse } from '../src/server/response.ts'
import type { Caller, RequestOptions, SnClient, StagedFile } from '../src/server/types.ts'

export interface RecordedCall {
    method: string
    path: string
    params: Record<string, string>
    body: unknown
    /** A raw upload, decoded to bytes whichever way it was sent (text, base64 or a staged file). */
    upload?: { contentType: string; data: Uint8Array }
    download?: boolean
}

/** Return `file` to answer a download with raw bytes. */
export type Handler = (call: RecordedCall) => { status?: number; body?: unknown; file?: { data: Uint8Array; contentType: string } } | undefined

/**
 * A fake target instance: routes by "METHOD /path" or "/path" and records every call. Responses go through
 * the same interpretResponse as the RESTMessageV2 client. Unmatched requests return 404 like the Table API.
 */
export function mockServiceNow(routes: Record<string, Handler | unknown>) {
    const calls: RecordedCall[] = []
    /** Files "staged on the control instance" by downloads, like the McpStaging Script Include. */
    const staged = new Map<string, Uint8Array>()
    const sn = ((path: string, { method = 'GET', params = {}, body, upload, download }: RequestOptions = {}) => {
        const call: RecordedCall = {
            method,
            path,
            params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])),
            body: body === undefined ? undefined : JSON.parse(JSON.stringify(body)),
            ...(download && { download: true }),
        }
        if (upload) {
            const data =
                'text' in upload
                    ? new TextEncoder().encode(upload.text)
                    : 'base64' in upload
                      ? Uint8Array.from(Buffer.from(upload.base64, 'base64'))
                      : staged.get(upload.staged.staged_id)
            if (!data) throw new Error(`mock: nothing staged as ${'staged' in upload ? upload.staged.staged_id : '?'}`)
            call.upload = { contentType: upload.contentType, data }
        }
        calls.push(call)
        const route = routes[`${method} ${path}`] ?? routes[path]
        const out = typeof route === 'function' ? (route as Handler)(call) : route !== undefined ? { body: { result: route } } : undefined
        if (!out) return interpretResponse(404, JSON.stringify({ error: { message: 'No Record found', detail: path }, status: 'failure' }), method)
        if (download && out.file && (out.status ?? 200) < 300) {
            const id = `staged${staged.size + 1}`
            staged.set(id, out.file.data)
            return { staged_id: id, content_type: out.file.contentType } satisfies StagedFile
        }
        if (out.status === 204) return interpretResponse(204, '', method)
        return interpretResponse(out.status ?? 200, JSON.stringify(out.body), method)
    }) as SnClient
    return { sn, calls, staged }
}

export const SYS_ID = '0123456789abcdef0123456789abcdef'
export const SYS_ID2 = 'fedcba9876543210fedcba9876543210'

/** A target record with service-account Basic auth and nothing else configured. */
export const baseRow: TargetRow = {
    sys_id: 'aaaabbbbccccddddeeeeffff00001111',
    name: 'dev1',
    url: 'dev1',
    environment: 'development',
    auth_mode: 'service',
    basic_profile: '11112222333344445555666677778888',
    oauth_profile: '',
    chat_credential_alias: '',
    profiles: '',
    allowed_tables: '',
    denied_tables: '',
    denied_fields: '',
    writable_tables: '',
    write_tools: '',
    read_only: true,
}

/** Speaks JSON-RPC to the dispatcher, one request per call like the Scripted REST endpoint. */
export function connect(routes: Record<string, Handler | unknown>, fields: Partial<TargetRow> = {}, profile: ProfileName = 'default', caller?: Caller) {
    const mock = mockServiceNow(routes)
    const target = parseTarget({ ...baseRow, ...fields })
    const audits: CallRecord[] = []
    let nextId = 1

    const post = (body: unknown) =>
        handleRpc(JSON.stringify(body), {
            server: () => buildServer(mock.sn, target.config, profile, { caller }),
            onCall: (c) => audits.push(c),
        })

    const rpc = (method: string, params?: unknown) => post({ jsonrpc: '2.0', id: nextId++, method, params }).body as RpcReply & { result?: any; error?: any }

    const call = (name: string, args: Record<string, unknown> = {}) => {
        const reply = rpc('tools/call', { name, arguments: args })
        if (reply.error) return { isError: true, text: String(reply.error.message), json: undefined as any }
        const res = reply.result
        const text: string = res.content?.[0]?.text ?? ''
        return { isError: Boolean(res.isError), text, json: res.isError ? undefined : JSON.parse(text) }
    }

    const listTools = () => (rpc('tools/list').result.tools as Array<{ name: string }>).map((t) => t.name).sort()

    return { call, calls: mock.calls, listTools, rpc, post, audits }
}

/** sys_db_object rows for a small hierarchy. */
export const dbObjects: Record<string, { name: string; label: string; 'super_class.name': string }> = {
    task: { name: 'task', label: 'Task', 'super_class.name': '' },
    incident: { name: 'incident', label: 'Incident', 'super_class.name': 'task' },
    problem: { name: 'problem', label: 'Problem', 'super_class.name': 'task' },
    planned_task: { name: 'planned_task', label: 'Planned Task', 'super_class.name': 'task' },
    rm_scrum_task: { name: 'rm_scrum_task', label: 'Scrum Task', 'super_class.name': 'planned_task' },
    cmdb_ci_server: { name: 'cmdb_ci_server', label: 'Server', 'super_class.name': 'cmdb_ci' },
    cmdb_ci: { name: 'cmdb_ci', label: 'Configuration Item', 'super_class.name': '' },
    sys_user: { name: 'sys_user', label: 'User', 'super_class.name': '' },
    sys_user_group: { name: 'sys_user_group', label: 'Group', 'super_class.name': '' },
    kb_knowledge: { name: 'kb_knowledge', label: 'Knowledge', 'super_class.name': '' },
}

export const sysDbObjectHandler: Handler = ({ params }) => {
    const q = params.sysparm_query ?? ''
    const exact = /^name=([a-z0-9_]+)$/.exec(q)
    if (exact) {
        const row = dbObjects[exact[1]!]
        return { body: { result: row ? [row] : [] } }
    }
    const like = /nameLIKE([^^]+)/.exec(q)?.[1] ?? ''
    return { body: { result: Object.values(dbObjects).filter((r) => r.name.includes(like) || r.label.toLowerCase().includes(like)) } }
}

const f = (
    name: string,
    element: string,
    type: string,
    extra: { reference?: string; read_only?: boolean; mandatory?: boolean; label?: string } = {},
) => ({
    name,
    element,
    column_label: extra.label ?? element,
    'internal_type.name': type,
    'reference.name': extra.reference ?? '',
    mandatory: String(Boolean(extra.mandatory)),
    read_only: String(Boolean(extra.read_only)),
})

/** sys_dictionary rows for the tables above. */
export const dictionary = [
    f('task', 'sys_id', 'GUID', { read_only: true }),
    f('task', 'number', 'string', { read_only: true, label: 'Number' }),
    f('task', 'short_description', 'string', { label: 'Short description' }),
    f('task', 'state', 'integer', { label: 'State' }),
    f('task', 'priority', 'integer'),
    f('task', 'assigned_to', 'reference', { reference: 'sys_user' }),
    f('task', 'assignment_group', 'reference', { reference: 'sys_user_group' }),
    f('task', 'comments', 'journal_input'),
    f('task', 'work_notes', 'journal_input'),
    f('task', 'close_notes', 'string', { label: 'Resolution notes' }),
    f('incident', 'state', 'integer', { label: 'Incident state', mandatory: true }),
    f('incident', 'caller_id', 'reference', { reference: 'sys_user', label: 'Caller' }),
    f('incident', 'u_ssn', 'string'),
    f('sys_user', 'sys_id', 'GUID', { read_only: true }),
    f('sys_user', 'name', 'string'),
    f('sys_user', 'email', 'email'),
    f('sys_user', 'mobile_phone', 'ph_number'),
    f('sys_user', 'manager', 'reference', { reference: 'sys_user' }),
    f('sys_user', 'roles', 'user_roles'),
    f('sys_user_group', 'name', 'string'),
]

/** Filters `dictionary` by the nameIN list in the query, like the real table. */
export const dictionaryHandler: Handler = ({ params }) => {
    const tables = /nameIN([^^]+)/.exec(params.sysparm_query ?? '')?.[1]?.split(',') ?? []
    return { body: { result: dictionary.filter((r) => tables.includes(r.name)) } }
}

/** Routes every test needs for metadata lookups. */
export const metadataRoutes = {
    '/api/now/table/sys_db_object': sysDbObjectHandler,
    '/api/now/table/sys_dictionary': dictionaryHandler,
}
