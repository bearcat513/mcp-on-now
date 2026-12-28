import { inputError, isServiceNowError } from '../../errors.ts'
import { recordNumber, sysId, tableName, truncateValues } from '../../helpers.ts'
import type { RegisterTool, ToolContext } from '../../mcp/registry.ts'
import { int, obj, oneOf, str, withOpts } from '../../schema.ts'
import { htmlWorkNote, usesHtmlWorkNotes } from '../../work-notes.ts'
import { READ, resolveTarget } from '../shared.ts'

const ELEMENTS = { comments: 'comment', work_notes: 'work_note' } as const
type Element = keyof typeof ELEMENTS

const target = {
    table: withOpts(tableName, { description: 'Table name, e.g. incident. Required with sys_id; inferred from a number.' }),
    sys_id: sysId,
    number: recordNumber,
}

interface Target {
    table?: string
    sys_id?: string
    number?: string
}

/** The journal fields of `table` that aren't denied on this target. */
function visibleElements(ctx: ToolContext, table: string, wanted: Element[]): Element[] {
    return wanted.filter((e) => !ctx.policy.isFieldDenied(table, e))
}

export const registerGetJournal: RegisterTool = (ctx) => {
    const { tool, sn } = ctx
    tool(
        'sn_get_journal',
        {
            title: 'Get comments and work notes',
            description:
                "Get a record's comments (customer-visible) and work notes (internal), newest first. Identify the record by number " +
                '(e.g. INC0010023) or by table + sys_id. Returns { table, sys_id, number, entries: [{ type, at, by, text }] }.',
            inputSchema: obj({
                ...target,
                type: oneOf(['all', 'comments', 'work_notes'], { default: 'all' }),
                limit: int({ minimum: 1, maximum: 100, default: 20 }),
            }),
            annotations: READ,
        },
        ({ table, sys_id, number, type, limit }: Target & { type: 'all' | Element; limit: number }) => {
            const rec = resolveTarget(ctx, { table, sys_id, number })
            const elements = visibleElements(ctx, rec.table, type === 'all' ? ['comments', 'work_notes'] : [type])
            if (!elements.length) throw inputError('Those journal fields are denied on this target.')

            try {
                const rows: Array<Record<string, string>> = sn('/api/now/table/sys_journal_field', {
                    params: {
                        sysparm_query: `element_id=${rec.sys_id}^elementIN${elements.join(',')}^ORDERBYDESCsys_created_on`,
                        sysparm_fields: 'element,value,sys_created_by,sys_created_on',
                        sysparm_limit: limit,
                    },
                })
                const entries = rows.map((r) => ({
                    type: ELEMENTS[r.element as Element] ?? r.element,
                    at: r.sys_created_on,
                    by: r.sys_created_by,
                    text: r.value,
                }))
                return truncateValues({ ...rec, entries }, 4000)
            } catch (err) {
                if (!isServiceNowError(err, 403)) throw err
                // Some instances don't let accounts read sys_journal_field directly; the record's journal fields
                // give the same history as formatted text.
                const record = sn<Record<string, string>>(`/api/now/table/${rec.table}/${rec.sys_id}`, {
                    params: { sysparm_fields: elements.join(','), sysparm_display_value: 'true' },
                })
                return truncateValues({ ...rec, format: 'text', ...record }, 8000)
            }
        },
    )
}

function registerAdd(ctx: ToolContext, name: string, element: Element, title: string, description: string) {
    const { tool, sn, meta, policy } = ctx
    tool(
        name,
        {
            title,
            description,
            inputSchema: obj({ ...target, text: str({ minLength: 1, maxLength: 4000 }) }, ['text']),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
        },
        ({ table, sys_id, number, text }: Target & { text: string }, call) => {
            const rec = resolveTarget(ctx, { table, sys_id, number })
            const hierarchy = meta.hierarchy(rec.table)
            if (!hierarchy.includes('task')) {
                throw inputError(`${rec.table} is not a task table, so it has no ${element}.`)
            }
            if (policy.isFieldDenied(rec.table, element)) {
                throw inputError(`${rec.table}.${element} is denied on this target.`)
            }
            call.audit({ sys_id: rec.sys_id, fields: [element] })
            const updated = sn<Record<string, string>>(`/api/now/table/${rec.table}/${rec.sys_id}`, {
                method: 'PATCH',
                // Story and scrum task work notes are posted as HTML in [code]…[/code], like the dev toolkit's.
                body: { [element]: element === 'work_notes' && usesHtmlWorkNotes(hierarchy) ? htmlWorkNote(text) : text },
                params: { sysparm_fields: 'sys_id,number' },
            })
            return { table: rec.table, sys_id: rec.sys_id, number: updated?.number ?? rec.number, added: ELEMENTS[element] }
        },
    )
}

export const registerAddComment: RegisterTool = (ctx) =>
    registerAdd(
        ctx,
        'sn_add_comment',
        'comments',
        'Add a comment',
        'Add a customer-visible comment to a task record (incident, request item, change, ...). The caller of the record sees it. ' +
            'Show the user the exact text and get their confirmation before calling. For internal notes use sn_add_work_note.',
    )

export const registerAddWorkNote: RegisterTool = (ctx) =>
    registerAdd(
        ctx,
        'sn_add_work_note',
        'work_notes',
        'Add a work note',
        'Add an internal work note (not visible to the caller) to a task record. Show the user the exact text and get their ' +
            'confirmation before calling. On stories (rm_story) and scrum tasks (rm_scrum_task) the plain text is posted as HTML in ' +
            "[code]…[/code]: write them as short '- ' bullet lines, one fact each, rather than a paragraph ('1. ' lines make numbered " +
            'items, blank lines separate paragraphs).',
    )
