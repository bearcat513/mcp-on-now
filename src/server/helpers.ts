import { inputError } from './errors.ts'
import { arr, oneOf, str } from './schema.ts'
import type { SnClient } from './types.ts'

// Identifiers are interpolated into URLs and encoded queries, so they are strictly validated.
export const tableName = str({
    pattern: '^[a-z0-9_]{1,80}$',
    $message: 'lowercase table name, e.g. incident or cmdb_ci_server',
    description: 'Table name, e.g. incident',
})

export const plainFieldName = str({ pattern: '^[a-z0-9_]{1,80}$', $message: 'field name, e.g. short_description' })

export const fieldName = str({
    pattern: '^[a-z0-9_]{1,80}(\\.[a-z0-9_]{1,80}){0,4}$',
    $message: 'field name; dot-walking allowed, e.g. assigned_to.name',
})

export const sysId = str({ pattern: '^[0-9a-f]{32}$', $message: '32-character hex sys_id', description: '32-character sys_id' })

export const recordNumber = str({
    pattern: '^[A-Za-z]{2,12}\\d{3,12}$',
    $message: 'record number, e.g. INC0010023',
    $upper: true,
    description: 'Record number, e.g. INC0010023, CHG0030001, RITM0010001, KB0000012',
})

export const displayValue = oneOf(['true', 'false', 'all'], {
    default: 'true',
    description: 'true = labels, false = raw values, all = both',
})

export const fieldList = arr(fieldName, {
    maxItems: 50,
    description: 'Fields to return. If omitted, a short default set is returned (number, short_description, state, ...).',
})

/** Free text that goes into an encoded query: `^` would start a new condition. */
export const searchText = str({ minLength: 2, maxLength: 80, pattern: '^[^^=\\n\\r]+$', $message: 'must not contain ^, = or newlines' })

/** Fields returned when the caller doesn't ask for any; ServiceNow skips names a table doesn't have. */
export const DEFAULT_FIELDS = ['sys_id', 'number', 'name', 'short_description', 'state', 'priority', 'assigned_to', 'sys_updated_on']

const MAX_TEXT = 2000

/** Shortens long string values (descriptions, notes) so one record can't flood the model's context. */
export function truncateValues<T>(value: T, max = MAX_TEXT): T {
    if (typeof value === 'string') {
        return (value.length > max ? `${value.slice(0, max)}…[truncated]` : value) as T
    }
    if (Array.isArray(value)) return value.map((v) => truncateValues(v, max)) as T
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, truncateValues(v, max)])) as T
    }
    return value
}

/** Picks a display value out of a sysparm_display_value=all field ({ value, display_value }) or a plain value. */
export function display(v: unknown): unknown {
    if (v && typeof v === 'object' && 'display_value' in v) return (v as { display_value: unknown }).display_value
    return v
}

/** Picks the raw value out of a sysparm_display_value=all field or a plain value. */
export function raw(v: unknown): unknown {
    if (v && typeof v === 'object' && 'value' in v) return (v as { value: unknown }).value
    return v
}

const MAX_DEPTH = 10

/** Returns [table, parent, grandparent, ...] by walking sys_db_object.super_class. */
export function tableHierarchy(sn: SnClient, table: string): string[] {
    const chain: string[] = []
    let current: string | undefined = table
    while (current && chain.length < MAX_DEPTH && !chain.includes(current)) {
        const rows: Array<Record<string, string>> = sn('/api/now/table/sys_db_object', {
            params: {
                sysparm_query: `name=${current}`,
                sysparm_fields: 'name,super_class.name',
                sysparm_limit: 1,
            },
        })
        const row = rows[0]
        if (!row) {
            if (chain.length === 0) {
                throw inputError(`Table "${table}" was not found, or the agent account can't read sys_db_object. Try sn_find_tables.`)
            }
            break
        }
        chain.push(current)
        current = row['super_class.name'] || undefined
    }
    return chain
}
