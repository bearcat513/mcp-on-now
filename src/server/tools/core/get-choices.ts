import { plainFieldName, tableName } from '../../helpers.ts'
import type { RegisterTool } from '../../mcp/registry.ts'
import { obj, withOpts } from '../../schema.ts'
import { READ } from '../shared.ts'

export const registerGetChoices: RegisterTool = ({ tool, sn, meta, policy }) => {
    tool(
        'sn_get_choices',
        {
            title: 'Get choice values',
            description:
                'List valid values for a choice field (e.g. incident.state). Checks parent tables automatically. Returns { definedOn, choices: [{ value, label }] }.',
            inputSchema: obj({ table: tableName, field: withOpts(plainFieldName, { description: 'Field name, e.g. state' }) }, ['table', 'field']),
            annotations: READ,
        },
        ({ table, field }: { table: string; field: string }) => {
            policy.assertRead(table)
            policy.assertFields(table, [field])
            const language = meta.userLanguage()
            for (const t of meta.hierarchy(table)) {
                const rows: Array<Record<string, string>> = sn('/api/now/table/sys_choice', {
                    params: {
                        sysparm_query: `name=${t}^element=${field}^inactive=false^ORDERBYsequence`,
                        sysparm_fields: 'value,label,language',
                        sysparm_limit: 500,
                    },
                })
                if (rows.length) {
                    // sys_choice has one row per language: prefer the account's language, then English, then the first.
                    const best = new Map<string, { label: string; score: number }>()
                    for (const r of rows) {
                        if (r.value === undefined) continue
                        const score = r.language === language ? 2 : r.language === 'en' ? 1 : 0
                        const cur = best.get(r.value)
                        if (!cur || score > cur.score) best.set(r.value, { label: r.label ?? '', score })
                    }
                    return { definedOn: t, choices: [...best].map(([value, { label }]) => ({ value, label })) }
                }
            }
            return { definedOn: null, choices: [] }
        },
    )
}
