import { inputError } from '../errors.ts'
import { plainFieldName } from '../helpers.ts'
import type { ToolContext } from '../mcp/registry.ts'
import { str, type JsonSchema } from '../schema.ts'

export const READ = { readOnlyHint: true, openWorldHint: true } as const

export const fieldValues: JsonSchema = {
    type: 'object',
    propertyNames: plainFieldName,
    additionalProperties: { anyOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }, { type: 'null' }] },
    minProperties: 1,
    description: 'Field -> value, e.g. { "short_description": "VPN down", "urgency": "2" }',
}

export const encodedQuery = str({ maxLength: 4000, description: 'Encoded query, e.g. active=true^priority=1' })

/** Splits INC0010023 into its prefix, INC. */
export const numberPrefix = (number: string) => /^[A-Z]+/.exec(number)![0]

/**
 * Finds a record from { table?, sys_id?, number? }. With a number and no table, the table is inferred
 * from the number's prefix. Checks the table against the read policy.
 */
export function resolveTarget(
    ctx: ToolContext,
    target: { table?: string; sys_id?: string; number?: string },
): { table: string; sys_id: string; number?: string } {
    const { table, sys_id, number } = target
    if (Boolean(sys_id) === Boolean(number)) throw inputError('Pass exactly one of sys_id or number.')
    if (sys_id) {
        if (!table) throw inputError('table is required with sys_id.')
        ctx.policy.assertRead(table)
        return { table, sys_id }
    }

    const found = findByNumber(ctx, table, number!, () => ['sys_id', 'number'], 'false')
    return { table: found.table, sys_id: String(found.record.sys_id), number: String(found.record.number ?? number) }
}

/** The allowed tables a record number could be in: the given table, or those using its prefix. */
export function candidateTables(ctx: Pick<ToolContext, 'meta' | 'policy'>, table: string | undefined, number: string): string[] {
    if (table) {
        ctx.policy.assertRead(table)
        return [table]
    }
    const prefix = numberPrefix(number)
    const all = ctx.meta.tablesForPrefix(prefix)
    if (!all.length) throw inputError(`Don't know which table uses the prefix ${prefix}. Pass table as well.`)
    const allowed = all.filter(ctx.policy.canRead)
    if (!allowed.length) throw inputError(`${prefix} numbers belong to ${all.join(', ')}, which is not allowed.`)
    return allowed
}

/** Fetches a record by number in one call per candidate table, with the fields `fieldsFor` picks for that table. */
export function findByNumber(
    ctx: ToolContext,
    table: string | undefined,
    number: string,
    fieldsFor: (table: string) => string[],
    display_value: string,
): { table: string; record: Record<string, unknown> } {
    const tables = candidateTables(ctx, table, number)
    for (const t of tables) {
        const fields = fieldsFor(t)
        const rows: Array<Record<string, unknown>> = ctx.sn(`/api/now/table/${t}`, {
            params: {
                sysparm_query: `number=${number}`,
                sysparm_fields: [...new Set(['sys_id', ...fields])].join(','),
                sysparm_display_value: display_value,
                sysparm_limit: 1,
            },
        })
        if (rows[0]) return { table: t, record: rows[0] }
    }
    throw inputError(`No record ${number} found in ${tables.join(', ')} (or the agent account can't see it).`)
}
