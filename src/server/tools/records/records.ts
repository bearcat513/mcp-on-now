import { sysId, tableName } from '../../helpers.ts'
import type { RegisterTool } from '../../mcp/registry.ts'
import { obj } from '../../schema.ts'
import { fieldValues } from '../shared.ts'
import { assertWritableFields, writeSummary } from '../write-shared.ts'

type Values = Record<string, string | number | boolean | null>

export const registerCreateRecord: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_create_record',
        {
            title: 'Create a record',
            description:
                "Create a record in a writable table. Summarize the values and get the user's confirmation before calling. " +
                'Returns { table, sys_id, number, values } with the values as ServiceNow stored them.',
            inputSchema: obj({ table: tableName, values: fieldValues }, ['table', 'values']),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
        },
        ({ table, values }: { table: string; values: Values }, call) => {
            policy.assertWrite(table)
            const keys = Object.keys(values)
            assertWritableFields(ctx, table, keys)
            call.audit({ fields: keys })
            const record = sn(`/api/now/table/${table}`, {
                method: 'POST',
                body: values,
                params: { sysparm_display_value: 'all', sysparm_fields: ['sys_id', 'number', ...keys].join(',') },
            })
            const summary = writeSummary(table, record, keys)
            call.audit({ sys_id: summary.sys_id })
            return summary
        },
    )
}

export const registerUpdateRecord: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_update_record',
        {
            title: 'Update a record',
            description:
                "Update fields on a record in a writable table (only the given fields change). Summarize the change and get the user's " +
                'confirmation before calling. Returns { table, sys_id, number, values } with the values as ServiceNow stored them.',
            inputSchema: obj({ table: tableName, sys_id: sysId, values: fieldValues }, ['table', 'sys_id', 'values']),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
        },
        ({ table, sys_id, values }: { table: string; sys_id: string; values: Values }, call) => {
            policy.assertWrite(table)
            const keys = Object.keys(values)
            assertWritableFields(ctx, table, keys)
            call.audit({ sys_id, fields: keys })
            const record = sn(`/api/now/table/${table}/${sys_id}`, {
                method: 'PATCH',
                body: values,
                params: { sysparm_display_value: 'all', sysparm_fields: ['sys_id', 'number', ...keys].join(',') },
            })
            return { ...writeSummary(table, record, keys), sys_id }
        },
    )
}
