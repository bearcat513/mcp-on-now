import { inputError } from '../../errors.ts'
import { display, raw, sysId, tableName } from '../../helpers.ts'
import type { RegisterTool, ToolContext } from '../../mcp/registry.ts'
import { arr, obj, str as strSchema, withOpts } from '../../schema.ts'
import type { StagedFile, Upload } from '../../types.ts'
import { fieldValues } from '../shared.ts'
import { assertWritableFields } from '../write-shared.ts'
import {
    assertArtifactTable,
    assertWorkable,
    getUpdateSet,
    GLOBAL_SCOPE_ID,
    readDevContext,
    resolveScope,
    scopeRef,
    str,
    switchContext,
    UPDATE_SET_STATE,
    UPDATE_SET_TABLE,
    UPDATE_XML_TABLE,
    type Row,
    type Scope,
    type UpdateSet,
} from './shared.ts'

type Values = Record<string, string | number | boolean | null>

const artifactTable = withOpts(tableName, {
    description:
        'Application file table: any table that extends sys_metadata, e.g. sys_script (business rule), sys_script_include, ' +
        'sys_ui_policy, sys_properties, sys_dictionary, sp_theme, sp_portal, sp_widget, sp_css, sc_cat_item. Not ACLs.',
})

const updateSetArg = (what: string) => withOpts(sysId, { description: `Update set to capture ${what} in; default the scope's current update set` })

/** Largest file sn_dev_attach_file copies. */
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

/** Uploaded content travels inside the JSON-RPC body, which the endpoint caps at 1 MB. */
export const MAX_UPLOAD_BYTES = 700 * 1024

/** Field types whose value is an image stored as an attachment on the record (ZZ_YY<table>). */
const IMAGE_FIELD_TYPES = new Set(['user_image'])

// ---------------------------------------------------------------------------
// Shared steps: scope and update set, ownership, capture

/** Makes `scope` and an in-progress, non-Default update set in it current. */
export function prepareWork(ctx: ToolContext, scope: string, updateSetId: string | undefined): { target: Scope; us: UpdateSet; switched: boolean } {
    ctx.policy.assertRead(UPDATE_SET_TABLE)
    const target = resolveScope(ctx, scope)
    let us = updateSetId ? getUpdateSet(ctx, updateSetId) : undefined
    if (!us) {
        const current = readDevContext(ctx)
        if (current.scope?.sys_id === target.sys_id && current.update_set) us = current.update_set
    }
    if (!us) {
        throw inputError(
            `No update set is current for ${target.name} (${target.scope}). Call sn_dev_switch_context or sn_dev_create_update_set first, or pass update_set_sys_id.`,
        )
    }
    const context = switchContext(ctx, target, us)
    return { target, us, switched: context.switched }
}

/** An existing record must already belong to the target scope; returns its name. */
export function assertInScope(ctx: ToolContext, table: string, id: string, target: Scope): string {
    const [existing] = ctx.sn<Row[]>(`/api/now/table/${table}`, {
        params: { sysparm_query: `sys_id=${id}`, sysparm_fields: 'sys_id,sys_scope,sys_name', sysparm_display_value: 'all', sysparm_limit: 1 },
    })
    if (!existing) throw inputError(`No ${table} record ${id} was found.`)
    const recScope = str(raw(existing.sys_scope)) || GLOBAL_SCOPE_ID
    if (recScope !== target.sys_id) {
        throw inputError(
            `${table} ${id} belongs to ${str(display(existing.sys_scope)) || recScope}, not ${target.scope}. Switch to that scope ` +
                "(and an update set in it), or create the change in your own scope instead of customizing another application's file.",
        )
    }
    return str(display(existing.sys_name))
}

/** The newest sys_update_xml row that captured a record: names are <table>_<sys_id> for most application files. */
function captureOf(ctx: ToolContext, id: string): Row | undefined {
    const rows: Row[] = ctx.sn(`/api/now/table/${UPDATE_XML_TABLE}`, {
        params: {
            sysparm_query: `nameENDSWITH${id}^ORDERBYDESCsys_updated_on`,
            sysparm_fields: 'sys_id,name,action,update_set,update_set.name,application,sys_updated_on',
            sysparm_limit: 1,
        },
    })
    return rows[0]
}

/** Checks that the change to `id` was captured in `us`; returns what was found and adds warnings. */
export function verifyCapture(ctx: ToolContext, id: string, us: UpdateSet, warnings: string[], action?: string) {
    if (!ctx.policy.canRead(UPDATE_XML_TABLE) || !id) return null
    let xml: Row | undefined
    try {
        xml = captureOf(ctx, id)
    } catch {
        xml = undefined
    }
    if (!xml) {
        warnings.push('No customer update was found for this record; check the update set with sn_dev_review_update_set.')
        return null
    }
    const captured = { update_set: str(xml['update_set.name']), update_set_sys_id: str(xml.update_set), action: str(xml.action) }
    if (captured.update_set_sys_id !== us.sys_id) {
        warnings.push(`Captured in "${captured.update_set}" instead of "${us.name}". Move it with sn_dev_move_updates.`)
    }
    if (action && captured.action !== action) warnings.push(`The latest customer update is ${captured.action || 'unknown'}, not ${action}.`)
    return captured
}

export const workResult = (target: Scope, us: UpdateSet, switched: boolean) => ({
    scope: target.scope,
    update_set: { sys_id: us.sys_id, name: us.name },
    context_switched: switched,
})

const BEST_PRACTICE =
    'Follow platform best practices: scoped APIs, no hard-coded sys_ids, GlideAjax instead of synchronous client calls, conditions ' +
    'instead of script where possible, after/async business rules for side effects, configuration over code, and clear names and descriptions.'

// ---------------------------------------------------------------------------

export const registerDevSaveArtifact: RegisterTool = (ctx) => {
    const { tool, sn } = ctx
    tool(
        'sn_dev_save_artifact',
        {
            title: 'Create or update an application file',
            description:
                'Create (no sys_id) or update (with sys_id) any application file (a record of a table that extends sys_metadata) inside a ' +
                'given application scope: business rules, script includes, client scripts, UI policies and actions, properties, tables, ' +
                'fields, choices, notifications, scheduled jobs, REST APIs, modules, roles, catalog items, and Service Portal configuration ' +
                'such as portals, themes (CSS variables, header, footer), widgets, pages and style sheets. It first makes that scope and an ' +
                'in-progress, non-Default update set current (switching if needed), then writes, then checks that the record landed in the ' +
                'scope and was captured in the expected update set. For images and files use sn_dev_attach_file. ' +
                BEST_PRACTICE +
                ' Check field names with sn_describe_table.',
            inputSchema: obj(
                {
                    table: artifactTable,
                    sys_id: withOpts(sysId, { description: 'Existing record to update; omit to create' }),
                    values: fieldValues,
                    scope: scopeRef,
                    update_set_sys_id: updateSetArg('the change'),
                },
                ['table', 'values', 'scope'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
        },
        ({ table, sys_id, values, scope, update_set_sys_id }: { table: string; sys_id?: string; values: Values; scope: string; update_set_sys_id?: string }, call) => {
            assertArtifactTable(ctx, table)
            const keys = Object.keys(values)
            if (keys.includes('sys_scope') || keys.includes('sys_package')) {
                throw inputError("Don't set sys_scope or sys_package: the record's scope comes from the scope argument.")
            }
            assertWritableFields(ctx, table, keys)

            const { target, us, switched } = prepareWork(ctx, scope, update_set_sys_id)
            if (sys_id) assertInScope(ctx, table, sys_id, target)

            call.audit({ ...(sys_id && { sys_id }), fields: keys })
            const fields = [...new Set(['sys_id', 'sys_scope', 'sys_name', ...keys])].join(',')
            const record = sn<Row>(sys_id ? `/api/now/table/${table}/${sys_id}` : `/api/now/table/${table}`, {
                method: sys_id ? 'PATCH' : 'POST',
                body: values,
                params: { sysparm_display_value: 'all', sysparm_fields: fields },
            })
            const id = str(raw(record?.sys_id)) || sys_id || ''
            call.audit({ sys_id: id })

            const warnings: string[] = []
            const landedScope = str(raw(record?.sys_scope)) || GLOBAL_SCOPE_ID
            if (record && 'sys_scope' in record && landedScope !== target.sys_id) {
                warnings.push(`The record was created in ${str(display(record.sys_scope)) || landedScope}, not ${target.scope}. Review it before continuing.`)
            }
            const captured = verifyCapture(ctx, id, us, warnings)

            const stored: Record<string, unknown> = {}
            for (const k of keys) if (record && k in record) stored[k] = display(record[k])
            return {
                table,
                sys_id: id,
                name: str(display(record?.sys_name)) || undefined,
                action: sys_id ? 'updated' : 'created',
                ...workResult(target, us, switched),
                captured,
                warnings,
                values: stored,
            }
        },
    )
}

export const registerDevDeleteArtifact: RegisterTool = (ctx) => {
    const { tool, sn } = ctx
    tool(
        'sn_dev_delete_artifact',
        {
            title: 'Delete an application file',
            description:
                'Delete an application file (a record of a table that extends sys_metadata) in its own application scope, so the deletion is ' +
                "captured as a DELETE in the story's update set and removed from other instances when the set is committed. Only for files " +
                'the story created or must remove; prefer deactivating (active=false) with sn_dev_save_artifact when that is enough. ' +
                'Tell the user exactly which record will be deleted and get their confirmation first.',
            inputSchema: obj(
                { table: artifactTable, sys_id: sysId, scope: scopeRef, update_set_sys_id: updateSetArg('the deletion') },
                ['table', 'sys_id', 'scope'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
        },
        ({ table, sys_id, scope, update_set_sys_id }: { table: string; sys_id: string; scope: string; update_set_sys_id?: string }, call) => {
            assertArtifactTable(ctx, table)
            const { target, us, switched } = prepareWork(ctx, scope, update_set_sys_id)
            const name = assertInScope(ctx, table, sys_id, target)
            call.audit({ sys_id, fields: [] })
            sn(`/api/now/table/${table}/${sys_id}`, { method: 'DELETE' })
            const warnings: string[] = []
            const captured = verifyCapture(ctx, sys_id, us, warnings, 'DELETE')
            return { table, sys_id, name: name || undefined, action: 'deleted', ...workResult(target, us, switched), captured, warnings }
        },
    )
}

// ---------------------------------------------------------------------------
// Attachments

interface AttachmentMeta {
    sys_id: string
    file_name: string
    content_type: string
    size_bytes: number
    table_name: string
    table_sys_id: string
}

function attachmentMeta(ctx: ToolContext, id: string): AttachmentMeta {
    const r = ctx.sn<Row>(`/api/now/attachment/${id}`)
    if (!r) throw inputError(`No attachment ${id} was found.`)
    return {
        sys_id: str(r.sys_id),
        file_name: str(r.file_name),
        content_type: str(r.content_type) || 'application/octet-stream',
        size_bytes: Number(r.size_bytes) || 0,
        table_name: str(r.table_name),
        table_sys_id: str(r.table_sys_id),
    }
}

/** Image fields store their file as an attachment on "ZZ_YY<table>"; the record's own table decides access. */
const parentTable = (attachmentTable: string) => attachmentTable.replace(/^ZZ_YY/, '')

/** Strips a data: prefix and whitespace, checks the alphabet, and returns the decoded size. */
export function checkBase64(b64: string): { base64: string; bytes: number } {
    const clean = b64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '')
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) throw inputError('content_base64 is not valid base64.')
    const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0
    return { base64: clean, bytes: Math.floor((clean.length * 3) / 4) - pad }
}

interface AttachArgs {
    table: string
    sys_id: string
    scope: string
    update_set_sys_id?: string
    source_attachment_sys_id?: string
    content_base64?: string
    file_name?: string
    content_type?: string
    image_field?: string
}

export const registerDevAttachFile: RegisterTool = (ctx) => {
    const { tool, sn, policy, meta } = ctx
    tool(
        'sn_dev_attach_file',
        {
            title: 'Attach a file or image to an application file',
            description:
                'Put a file on an application file, as an attachment or as the value of an image field (e.g. a logo on sp_portal or sp_theme, ' +
                'an icon on a catalog item). The file comes either from an existing attachment (for example one attached to the story: list ' +
                'them with sn_query on sys_attachment, table_sys_id=<story sys_id>; up to 5 MB) or from base64 content (up to about 700 KB, ' +
                'the request size limit). For an image field it uploads the image to the field and sets the field, which updates the record ' +
                'so the image is captured with it in the update set. It works in the record\'s scope and update set like sn_dev_save_artifact ' +
                'and reports where the change was captured.',
            inputSchema: obj(
                {
                    table: artifactTable,
                    sys_id: withOpts(sysId, { description: 'The application file to put the file on' }),
                    scope: scopeRef,
                    update_set_sys_id: updateSetArg('the change'),
                    source_attachment_sys_id: withOpts(sysId, { description: 'Copy this existing attachment' }),
                    content_base64: strSchema({ maxLength: Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 100, description: 'Or upload this content (base64)' }),
                    file_name: strSchema({
                        minLength: 1,
                        maxLength: 100,
                        pattern: '^[^/\\\\\\n\\r]+$',
                        $message: 'file name without folders',
                        description: "Default: the source attachment's name",
                    }),
                    content_type: strSchema({
                        pattern: '^[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+$',
                        $message: 'MIME type, e.g. image/png',
                        description: "e.g. image/png; default: the source's type",
                    }),
                    image_field: strSchema({
                        pattern: '^[a-z0-9_]{1,80}$',
                        $message: 'field name',
                        description: 'Image field (type user_image) to set, e.g. logo; omit for a plain attachment',
                    }),
                },
                ['table', 'sys_id', 'scope'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
        },
        (args: AttachArgs, call) => {
            const { table, sys_id, scope, update_set_sys_id, source_attachment_sys_id, content_base64, image_field } = args
            assertArtifactTable(ctx, table)
            if (Boolean(source_attachment_sys_id) === Boolean(content_base64)) {
                throw inputError('Pass exactly one of source_attachment_sys_id or content_base64.')
            }
            if (image_field) {
                const info = meta.fields(table).fields.get(image_field)
                if (!info) throw inputError(`${image_field} is not a field on ${table}. Check names with sn_describe_table.`)
                if (!IMAGE_FIELD_TYPES.has(info.type)) {
                    throw inputError(`${table}.${image_field} is a ${info.type} field, not an image field (${[...IMAGE_FIELD_TYPES].join(', ')}).`)
                }
                if (policy.isFieldDenied(table, image_field)) throw inputError(`${table}.${image_field} is a denied field on this target.`)
            }

            // 1. The file: checked before anything changes on the target.
            let source: AttachmentMeta | undefined
            let base64: { base64: string; bytes: number } | undefined
            if (source_attachment_sys_id) {
                source = attachmentMeta(ctx, source_attachment_sys_id)
                policy.assertRead(parentTable(source.table_name))
                if (!source.size_bytes) throw inputError('The attachment is empty.')
                if (source.size_bytes > MAX_ATTACHMENT_BYTES) {
                    throw inputError(`The attachment is ${source.size_bytes} bytes; the limit is ${MAX_ATTACHMENT_BYTES}.`)
                }
            } else {
                base64 = checkBase64(content_base64!)
                if (!base64.bytes) throw inputError('The file is empty.')
                if (base64.bytes > MAX_UPLOAD_BYTES) throw inputError(`The file is ${base64.bytes} bytes; the limit for uploaded content is ${MAX_UPLOAD_BYTES}.`)
            }
            const contentType = args.content_type ?? source?.content_type ?? 'application/octet-stream'
            if (image_field && !contentType.startsWith('image/')) throw inputError(`An image field needs an image; the content type is ${contentType}.`)
            const fileName = image_field ?? args.file_name ?? source?.file_name
            if (!fileName) throw inputError('Pass file_name for uploaded content.')

            // 2. Scope, update set and ownership.
            const { target, us, switched } = prepareWork(ctx, scope, update_set_sys_id)
            const name = assertInScope(ctx, table, sys_id, target)

            // 3. Copy or upload, then point the image field at it (which updates the record, so it's captured).
            let upload: Upload
            if (source) {
                const staged = sn<StagedFile>(`/api/now/attachment/${source.sys_id}/file`, { download: true })
                upload = { contentType, staged }
            } else {
                upload = { contentType, base64: base64!.base64 }
            }
            call.audit({ sys_id, fields: image_field ? [image_field] : [] })
            const uploaded = sn<Row>('/api/now/attachment/file', {
                method: 'POST',
                params: { table_name: image_field ? `ZZ_YY${table}` : table, table_sys_id: sys_id, file_name: fileName },
                upload,
            })
            const attachmentId = str(uploaded?.sys_id)
            if (image_field && attachmentId) {
                sn(`/api/now/table/${table}/${sys_id}`, { method: 'PATCH', body: { [image_field]: attachmentId }, params: { sysparm_fields: 'sys_id' } })
            }

            const warnings: string[] = []
            const captured = verifyCapture(ctx, sys_id, us, warnings)
            if (!image_field) {
                warnings.push('Plain attachments on application files may not travel with the update set; check the set with sn_dev_review_update_set.')
            }
            return {
                table,
                sys_id,
                name: name || undefined,
                attachment: {
                    sys_id: attachmentId,
                    file_name: fileName,
                    content_type: contentType,
                    size_bytes: Number(uploaded?.size_bytes) || source?.size_bytes || base64?.bytes || 0,
                },
                ...(image_field && { image_field }),
                ...(source && { copied_from: { sys_id: source.sys_id, table: source.table_name, record: source.table_sys_id } }),
                ...workResult(target, us, switched),
                captured,
                warnings,
            }
        },
    )
}

// ---------------------------------------------------------------------------
// Moving customer updates

export const registerDevMoveUpdates: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_move_updates',
        {
            title: 'Move customer updates to another update set',
            description:
                "Move captured changes (sys_update_xml) into the story's update set, e.g. changes made earlier in Default or in the wrong " +
                'set. Identify them by their sys_update_xml sys_ids, or by the records they captured (table + sys_id). The target must be an ' +
                'in-progress, non-Default update set of the same application scope as each change (create one per scope, batched, when ' +
                'changes span scopes). Source sets must be in progress. Tell the user which changes will move before calling.',
            inputSchema: obj(
                {
                    target_update_set_sys_id: sysId,
                    update_xml_sys_ids: arr(sysId, { maxItems: 100, description: 'Customer updates to move' }),
                    records: arr(obj({ table: tableName, sys_id: sysId }, ['table', 'sys_id']), {
                        maxItems: 50,
                        description: 'Or: records whose latest customer update should move',
                    }),
                },
                ['target_update_set_sys_id'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
        },
        (
            { target_update_set_sys_id, update_xml_sys_ids, records }: { target_update_set_sys_id: string; update_xml_sys_ids?: string[]; records?: Array<{ table: string; sys_id: string }> },
            call,
        ) => {
            policy.assertRead(UPDATE_SET_TABLE)
            policy.assertRead(UPDATE_XML_TABLE)
            if (!update_xml_sys_ids?.length && !records?.length) throw inputError('Pass update_xml_sys_ids or records.')
            const target = getUpdateSet(ctx, target_update_set_sys_id)
            assertWorkable(target)

            const fields = 'sys_id,name,type,target_name,action,application,application.name,update_set,update_set.name,update_set.state'
            const rows: Row[] = []
            const missing: string[] = []
            if (update_xml_sys_ids?.length) {
                const found: Row[] = sn(`/api/now/table/${UPDATE_XML_TABLE}`, {
                    params: { sysparm_query: `sys_idIN${update_xml_sys_ids.join(',')}`, sysparm_fields: fields, sysparm_limit: update_xml_sys_ids.length },
                })
                rows.push(...found)
                for (const id of update_xml_sys_ids) if (!found.some((r) => str(r.sys_id) === id)) missing.push(id)
            }
            for (const rec of records ?? []) {
                policy.assertRead(rec.table)
                const [row] = sn<Row[]>(`/api/now/table/${UPDATE_XML_TABLE}`, {
                    params: { sysparm_query: `name=${rec.table}_${rec.sys_id}^ORDERBYDESCsys_updated_on`, sysparm_fields: fields, sysparm_limit: 1 },
                })
                if (row) rows.push(row)
                else missing.push(`${rec.table}_${rec.sys_id}`)
            }
            if (missing.length) throw inputError(`Nothing was moved. No customer update was found for: ${missing.join(', ')}.`)

            // Check everything before moving anything.
            const unique = [...new Map(rows.map((r) => [str(r.sys_id), r])).values()]
            const problems: string[] = []
            for (const r of unique) {
                const app = str(r.application) || GLOBAL_SCOPE_ID
                if (app !== target.application) {
                    problems.push(`${str(r.name)} belongs to ${str(r['application.name']) || app}, but "${target.name}" is in ${target.application_name || target.application}`)
                }
                if (str(r.update_set) !== target.sys_id && str(r['update_set.state']) !== UPDATE_SET_STATE.inProgress) {
                    problems.push(`${str(r.name)} is in "${str(r['update_set.name'])}", which is ${str(r['update_set.state']) || 'not in progress'}`)
                }
            }
            if (problems.length) throw inputError(`Nothing was moved. ${problems.join('; ')}.`)

            const moved: unknown[] = []
            for (const r of unique) {
                const entry = { sys_id: str(r.sys_id), name: str(r.name), type: str(r.type), target_name: str(r.target_name), action: str(r.action) }
                if (str(r.update_set) === target.sys_id) {
                    moved.push({ ...entry, changed: false })
                    continue
                }
                call.audit({ sys_id: entry.sys_id, fields: ['update_set'] })
                sn(`/api/now/table/${UPDATE_XML_TABLE}/${entry.sys_id}`, {
                    method: 'PATCH',
                    body: { update_set: target.sys_id },
                    params: { sysparm_fields: 'sys_id' },
                })
                moved.push({ ...entry, changed: true, from: str(r['update_set.name']) })
            }
            return { target: { sys_id: target.sys_id, name: target.name }, updates: moved }
        },
    )
}
