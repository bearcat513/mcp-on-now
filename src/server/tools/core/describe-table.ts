import { tableName } from '../../helpers.ts'
import type { RegisterTool } from '../../mcp/registry.ts'
import { arr, bool, obj, str } from '../../schema.ts'
import { READ } from '../shared.ts'

interface Args {
    table: string
    search?: string
    include_inherited: boolean
    types?: string[]
}

export const registerDescribeTable: RegisterTool = ({ tool, meta, policy }) => {
    tool(
        'sn_describe_table',
        {
            title: 'Describe a ServiceNow table',
            description:
                "List a table's fields, including inherited ones (e.g. incident -> task). Use search/types to narrow big tables. " +
                'Returns { table, hierarchy, total, fields: [{ name, label, type, reference?, mandatory?, read_only?, definedOn }] }.',
            inputSchema: obj(
                {
                    table: tableName,
                    search: str({
                        maxLength: 80,
                        description: 'Only fields whose name or label contains this text (case-insensitive), e.g. resolution',
                    }),
                    include_inherited: bool({ default: true, description: 'false = only fields defined on this table itself' }),
                    types: arr(str({ pattern: '^[a-z0-9_]{1,40}$', $message: 'field type, e.g. reference' }), {
                        maxItems: 10,
                        description: 'Only these field types, e.g. ["reference", "glide_date_time"]',
                    }),
                },
                ['table'],
            ),
            annotations: READ,
        },
        ({ table, search, include_inherited, types }: Args) => {
            policy.assertRead(table)
            const info = meta.fields(table)
            const needle = search?.toLowerCase()
            const fields = []
            for (const f of info.fields.values()) {
                if (!include_inherited && f.definedOn !== table) continue
                if (types?.length && !types.includes(f.type)) continue
                if (needle && !f.name.toLowerCase().includes(needle) && !f.label?.toLowerCase().includes(needle)) continue
                if (policy.isFieldDenied(table, f.name)) continue
                fields.push({
                    name: f.name,
                    label: f.label,
                    type: f.type,
                    ...(f.reference && { reference: f.reference }),
                    ...(f.mandatory && { mandatory: true }),
                    ...(f.read_only && { read_only: true }),
                    definedOn: f.definedOn,
                })
            }
            fields.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
            return {
                table,
                hierarchy: info.hierarchy,
                total: fields.length,
                ...(info.truncated && { truncated: true, note: 'The dictionary has more fields than were read; use search to narrow.' }),
                fields,
            }
        },
    )
}
