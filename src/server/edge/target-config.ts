/** Reads x_1040823_mcp_now_target: replaces loadConfig(env) in src/config.ts. */
import { GlideRecord } from '@servicenow/glide'
import type { TargetRow } from '../config.ts'

export const TARGET_TABLE = 'x_1040823_mcp_now_target'

/** The active target record whose name is `name` (the {target} URL segment), or null. */
export function loadTargetRow(name: string): TargetRow | null {
    if (!/^[a-z0-9_-]{1,40}$/.test(name)) return null
    const gr = new GlideRecord(TARGET_TABLE)
    gr.addQuery('name', name)
    gr.addQuery('active', true)
    gr.setLimit(1)
    gr.query()
    if (!gr.next()) return null

    const v = (field: string) => {
        const value = gr.getValue(field)
        return value === null || value === undefined ? '' : String(value)
    }
    const readOnly = v('read_only')
    return {
        sys_id: String(gr.getUniqueValue()),
        name: v('name'),
        url: v('url'),
        environment: v('environment'),
        auth_mode: v('auth_mode'),
        basic_profile: v('basic_profile'),
        oauth_profile: v('oauth_profile'),
        profiles: v('profiles'),
        allowed_tables: v('allowed_tables'),
        denied_tables: v('denied_tables'),
        denied_fields: v('denied_fields'),
        writable_tables: v('writable_tables'),
        write_tools: v('write_tools'),
        // Read-only unless explicitly switched off.
        read_only: !(readOnly === '0' || readOnly === 'false'),
    }
}
