import { displayValue, fieldName, tableName } from '../../helpers.ts'
import type { RegisterTool } from '../../mcp/registry.ts'
import { arr, num as numSchema, obj, oneOf } from '../../schema.ts'
import { encodedQuery, READ } from '../shared.ts'

const STATS = ['avg', 'sum', 'min', 'max'] as const
const statFields = (what: string) => arr(fieldName, { maxItems: 10, description: `Fields to ${what}` })

/** Stats API values are strings; turn numeric ones into numbers and leave dates and labels alone. */
const num = (v: unknown) => (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v)

function statsOf(stats: any, wanted: ReadonlySet<string>) {
    const out: Record<string, unknown> = { count: Number(stats?.count ?? 0) }
    for (const s of STATS) {
        if (!wanted.has(s) || !stats?.[s]) continue
        out[s] = Object.fromEntries(Object.entries(stats[s]).map(([k, v]) => [k, num(v)]))
    }
    return out
}

interface Args {
    table: string
    query?: string
    group_by?: string[]
    avg_fields?: string[]
    sum_fields?: string[]
    min_fields?: string[]
    max_fields?: string[]
    having?: { aggregate: string; field: string; operator: string; value: number }
    display_value: string
}

export const registerAggregate: RegisterTool = ({ tool, sn, policy }) => {
    tool(
        'sn_aggregate',
        {
            title: 'Count and summarize records',
            description:
                'Count records, optionally grouped (e.g. open incidents by priority), and compute avg/sum/min/max of fields. Use this for "how many", ' +
                '"average", "oldest" questions. Returns { count, avg?, sum?, min?, max? } or { groups: [{ count, <field>: value, avg?, ... }] }.',
            inputSchema: obj(
                {
                    table: tableName,
                    query: encodedQuery,
                    group_by: arr(fieldName, { maxItems: 5, description: 'Fields to group by' }),
                    avg_fields: statFields('average, e.g. ["reassignment_count"]'),
                    sum_fields: statFields('sum'),
                    min_fields: statFields('take the minimum of, e.g. ["opened_at"] for the oldest'),
                    max_fields: statFields('take the maximum of'),
                    having: obj(
                        {
                            aggregate: oneOf(['count', 'avg', 'sum', 'min', 'max']),
                            field: { ...fieldName, description: 'Field the aggregate applies to (any field, e.g. sys_id, for count)' },
                            operator: oneOf(['>', '>=', '<', '<=', '=', '!=']),
                            value: numSchema(),
                        },
                        ['aggregate', 'field', 'operator', 'value'],
                        { description: 'Keep only groups matching this, e.g. { aggregate: count, field: sys_id, operator: >, value: 5 }' },
                    ),
                    display_value: displayValue,
                },
                ['table'],
            ),
            annotations: READ,
        },
        ({ table, query, group_by, avg_fields, sum_fields, min_fields, max_fields, having, display_value }: Args) => {
            policy.assertRead(table)
            policy.assertQuery(table, query)
            policy.assertFields(table, [
                ...(group_by ?? []),
                ...(avg_fields ?? []),
                ...(sum_fields ?? []),
                ...(min_fields ?? []),
                ...(max_fields ?? []),
                ...(having ? [having.field] : []),
            ])
            const wanted = new Set<string>(
                Object.entries({ avg: avg_fields, sum: sum_fields, min: min_fields, max: max_fields })
                    .filter(([, f]) => f?.length)
                    .map(([s]) => s),
            )

            const result: any = sn(`/api/now/stats/${table}`, {
                params: {
                    sysparm_count: true,
                    sysparm_query: query,
                    sysparm_group_by: group_by?.join(','),
                    sysparm_avg_fields: avg_fields?.join(','),
                    sysparm_sum_fields: sum_fields?.join(','),
                    sysparm_min_fields: min_fields?.join(','),
                    sysparm_max_fields: max_fields?.join(','),
                    sysparm_having: having ? `${having.aggregate}^${having.field}^${having.operator}^${having.value}` : undefined,
                    sysparm_display_value: display_value,
                },
            })
            if (!group_by?.length) return statsOf(result?.stats, wanted)

            const groups = (Array.isArray(result) ? result : []).map((g: any) => {
                const row: Record<string, unknown> = statsOf(g?.stats, wanted)
                for (const f of g?.groupby_fields ?? []) {
                    row[f.field] =
                        display_value === 'false'
                            ? f.value
                            : display_value === 'all'
                              ? { value: f.value, display_value: f.display_value ?? f.value }
                              : (f.display_value ?? f.value)
                }
                return row
            })
            groups.sort((a: any, b: any) => b.count - a.count)
            return { groups }
        },
    )
}
