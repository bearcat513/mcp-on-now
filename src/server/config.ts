/**
 * Turns an x_1040823_mcp_now_target record (as plain values) into the config the tools use.
 * Pure: the McpTargetConfig Script Include reads the record, this module checks and parses it.
 */
import { parseFieldRules, parseTablePatterns, splitList, type FieldRule, type TablePatterns } from './patterns.ts'
import { isProfileName, PROFILE_NAMES, type ProfileName } from './profiles.ts'

export const WRITE_TOOL_GROUPS = ['generic', 'comments', 'approvals', 'development'] as const
export type WriteToolGroup = (typeof WRITE_TOOL_GROUPS)[number]

export interface ServerConfig {
    /** The target's origin, e.g. https://dev12345.service-now.com (no trailing slash). */
    baseUrl: string
    readOnly: boolean
    /** null = every table the agent account can read (not recommended). */
    allowedTables: TablePatterns | null
    /** Always blocked, even if the allowlist matches. */
    deniedTables: TablePatterns | null
    /** Tables the generic sn_create_record / sn_update_record may write. null = none. */
    writableTables: TablePatterns | null
    /** Fields never returned, queried or written. */
    deniedFields: readonly FieldRule[]
    /** Write tool groups to register; always empty when readOnly. */
    writeTools: ReadonlySet<WriteToolGroup>
}

/** The target record's fields, as read from the instance. */
export interface TargetRow {
    sys_id: string
    name: string
    url: string
    environment: string
    auth_mode: string
    basic_profile: string
    oauth_profile: string
    profiles: string
    allowed_tables: string
    denied_tables: string
    denied_fields: string
    writable_tables: string
    write_tools: string
    read_only: boolean
}

export type TargetAuth = { type: 'basic' | 'oauth2'; profileSysId: string }

export interface Target {
    sysId: string
    name: string
    environment: string
    auth: TargetAuth
    /** Profiles this target serves at /{target}/{profile}. */
    profiles: readonly ProfileName[]
    config: ServerConfig
}

/** Accepts an instance name (acmedev) or an https origin; returns the origin. */
export function resolveBaseUrl(instance: string): string {
    const raw = (instance ?? '').trim().replace(/\/+$/, '')
    const m = /^https:\/\/([a-z0-9.-]+)(:\d{1,5})?$/i.exec(raw)
    if (m) return `https://${m[1]!.toLowerCase()}${m[2] ?? ''}`
    if (/^[a-z]+:\/\//i.test(raw)) throw new Error(`URL "${instance}" must be an https origin with no path, e.g. https://acmedev.service-now.com`)
    if (/^[a-z0-9-]+$/i.test(raw)) return `https://${raw.toLowerCase()}.service-now.com`
    throw new Error(`URL "${instance}" is not an instance name or https URL`)
}

function parseWriteTools(raw: string): Set<WriteToolGroup> {
    const list = splitList(raw || 'generic')
    for (const t of list) {
        if (!(WRITE_TOOL_GROUPS as readonly string[]).includes(t)) {
            throw new Error(`Write tools: "${t}" is not one of ${WRITE_TOOL_GROUPS.join(', ')}`)
        }
    }
    return new Set(list as WriteToolGroup[])
}

function parseProfiles(raw: string): ProfileName[] {
    const list = splitList(raw)
    if (!list.length) return [...PROFILE_NAMES]
    for (const p of list) {
        if (!isProfileName(p)) throw new Error(`Profiles served: "${p}" is not one of ${PROFILE_NAMES.join(', ')}`)
    }
    return list as ProfileName[]
}

function parseAuth(row: TargetRow): TargetAuth {
    const mode = row.auth_mode || 'service'
    if (mode === 'per_user') {
        throw new Error('Per-user OAuth is not supported yet. Set Auth mode to "Service account" and pick a credential profile.')
    }
    if (mode !== 'service') throw new Error(`Auth mode "${mode}" is not one of service, per_user`)
    if (row.oauth_profile) return { type: 'oauth2', profileSysId: row.oauth_profile }
    if (row.basic_profile) return { type: 'basic', profileSysId: row.basic_profile }
    throw new Error('No credentials: set a Basic auth profile or an OAuth profile on the target record.')
}

/** Checks and parses a target record. Throws an Error naming the field at fault. */
export function parseTarget(row: TargetRow): Target {
    const readOnly = row.read_only !== false
    // Typos in write tools are rejected even while read-only, so turning writes on later doesn't fail.
    const writeTools = parseWriteTools(row.write_tools)
    return {
        sysId: row.sys_id,
        name: row.name,
        environment: row.environment || 'development',
        auth: parseAuth(row),
        profiles: parseProfiles(row.profiles),
        config: {
            baseUrl: resolveBaseUrl(row.url),
            readOnly,
            allowedTables: parseTablePatterns('Allowed tables', row.allowed_tables),
            deniedTables: parseTablePatterns('Denied tables', row.denied_tables),
            writableTables: parseTablePatterns('Writable tables', row.writable_tables),
            deniedFields: parseFieldRules('Denied fields', row.denied_fields),
            writeTools: readOnly ? new Set() : writeTools,
        },
    }
}
