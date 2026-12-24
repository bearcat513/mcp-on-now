import { inputError } from '../../errors.ts'
import { displayValue, fieldList, recordNumber, sysId, tableName, truncateValues } from '../../helpers.ts'
import type { RegisterTool } from '../../mcp/registry.ts'
import { obj, withOpts } from '../../schema.ts'
import { findByNumber, READ } from '../shared.ts'
import { chooseFields, DEFAULT_FIELDS_NOTE } from './query.ts'

interface Args {
    table?: string
    sys_id?: string
    number?: string
    fields?: string[]
    display_value: string
}

export const registerGetRecord: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_get_record',
        {
            title: 'Get a record',
            description:
                'Get one record by number, e.g. INC0010023, CHG0030001, RITM0010001, KB0000012 (the table is inferred from the prefix, ' +
                'so table can be left out), or by sys_id with table. Returns { table, record }; long text values are truncated.',
            inputSchema: obj({
                table: withOpts(tableName, { description: 'Table name, e.g. incident. Required with sys_id.' }),
                sys_id: sysId,
                number: recordNumber,
                fields: fieldList,
                display_value: displayValue,
            }),
            annotations: READ,
        },
        ({ table, sys_id, number, fields, display_value }: Args) => {
            if (Boolean(sys_id) === Boolean(number)) throw inputError('Pass exactly one of sys_id or number.')
            let defaulted = false as boolean // set inside fieldsFor
            const fieldsFor = (t: string) => {
                const chosen = chooseFields(ctx, t, fields)
                defaulted = chosen.defaulted
                return chosen.fields
            }

            let found: { table: string; record: unknown }
            if (number) {
                found = findByNumber(ctx, table, number, fieldsFor, display_value)
            } else {
                if (!table) throw inputError('table is required with sys_id.')
                policy.assertRead(table)
                const record = sn(`/api/now/table/${table}/${sys_id}`, {
                    params: { sysparm_fields: fieldsFor(table).join(','), sysparm_display_value: display_value },
                })
                found = { table, record }
            }

            const [clean] = policy.stripDenied(found.table, [found.record])
            return { table: found.table, ...(defaulted && { note: DEFAULT_FIELDS_NOTE }), record: truncateValues(clean) }
        },
    )
}
