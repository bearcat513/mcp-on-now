import { DEFAULT_FIELDS, displayValue, fieldList, fieldName, tableName, truncateValues } from '../../helpers.ts'
import type { RegisterTool, ToolContext } from '../../mcp/registry.ts'
import { bool, int, obj, withOpts } from '../../schema.ts'
import { encodedQuery, READ } from '../shared.ts'

export const DEFAULT_FIELDS_NOTE = 'No fields were requested, so a default set was returned. Pass fields for others.'

/** The fields to ask ServiceNow for: the caller's (checked against the policy) or the default set. */
export function chooseFields(
    ctx: Pick<ToolContext, 'policy'>,
    table: string,
    fields: string[] | undefined,
): { fields: string[]; defaulted: boolean } {
    if (fields?.length) {
        ctx.policy.assertFields(table, fields)
        return { fields, defaulted: false }
    }
    return { fields: ctx.policy.allowedFields(table, DEFAULT_FIELDS), defaulted: true }
}

interface Args {
    table: string
    query?: string
    fields?: string[]
    order_by?: string
    order_desc: boolean
    limit: number
    offset: number
    display_value: string
}

export const registerQuery: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_query',
        {
            title: 'Query records',
            description:
                'Query records from an allowed table with an encoded query. Long text values are truncated. ' +
                'Returns { count, offset, hasMore, records }.',
            inputSchema: obj(
                {
                    table: tableName,
                    query: encodedQuery,
                    fields: fieldList,
                    order_by: withOpts(fieldName, { description: 'Field to sort by, e.g. sys_updated_on' }),
                    order_desc: bool({ default: false, description: 'Sort descending (newest first for dates)' }),
                    limit: int({ minimum: 1, maximum: 100, default: 20 }),
                    offset: int({ minimum: 0, default: 0 }),
                    display_value: displayValue,
                },
                ['table'],
            ),
            annotations: READ,
        },
        ({ table, query, fields, order_by, order_desc, limit, offset, display_value }: Args) => {
            policy.assertRead(table)
            policy.assertQuery(table, query)
            if (order_by) policy.assertFields(table, [order_by])
            const chosen = chooseFields(ctx, table, fields)

            const order = order_by ? `${order_desc ? 'ORDERBYDESC' : 'ORDERBY'}${order_by}` : ''
            const fullQuery = [query, order].filter(Boolean).join('^') || undefined

            // Ask for one extra row to learn whether there is another page.
            const rows: unknown[] = sn(`/api/now/table/${table}`, {
                params: {
                    sysparm_query: fullQuery,
                    sysparm_fields: chosen.fields.join(','),
                    sysparm_limit: limit + 1,
                    sysparm_offset: offset,
                    sysparm_display_value: display_value,
                },
            })
            const records = truncateValues(policy.stripDenied(table, rows.slice(0, limit)))
            return {
                count: records.length,
                offset,
                hasMore: rows.length > limit,
                ...(chosen.defaulted && { note: DEFAULT_FIELDS_NOTE }),
                records,
            }
        },
    )
}
