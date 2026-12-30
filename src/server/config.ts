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
    /**
     * Flow authoring through Flow Designer's own (internal) REST calls: the sn_dev_flow_* tools in the dev profile.
     * Off by default; see docs/flow_designer_rest.md.
     */
    allowFlowAuthoring: boolean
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
    /** sys_id of the Connection & Credential alias holding the Anthropic API key for chats with this target, or ''. */
    chat_credential_alias: string
    profiles: string
    allowed_tables: string
    denied_tables: string
    denied_fields: string
    writable_tables: string
    write_tools: string
    read_only: boolean
    /** Serve the sn_dev_flow_* tools (Flow Designer's internal REST calls) in the dev profile. */
    allow_flow_authoring?: boolean
}

export type TargetAuth = { type: 'basic' | 'oauth2'; profileSysId: string }

export interface Target {
    sysId: string
    name: string
    environment: string
    auth: TargetAuth
    /** Profiles this target serves at /{target}/{profile}. */
    profiles: readonly ProfileName[]
    /** sys_id of the credential alias whose API Key credential the chat uses for this target; '' = no chat. */
    chatCredentialAlias: string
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

/** The profile that changes configuration on the target: never served by a production target. */
export const DEV_PROFILE: ProfileName = 'dev'

function parseProfiles(raw: string, environment: string): ProfileName[] {
    const production = environment === 'production'
    const list = splitList(raw)
    if (!list.length) return PROFILE_NAMES.filter((p) => !(production && p === DEV_PROFILE))
    for (const p of list) {
        if (!isProfileName(p)) throw new Error(`Profiles served: "${p}" is not one of ${PROFILE_NAMES.join(', ')}`)
        if (production && p === DEV_PROFILE) {
            throw new Error(`Profiles served: "${DEV_PROFILE}" is for sub-production targets only; remove it or change Environment.`)
        }
    }
    return list as ProfileName[]
}

/**
 * Why this target refuses this profile outright, or null. The dev profile is never served on a production
 * target, whatever the target record says: the development toolkit changes configuration and update sets.
 */
export function profileRefusal(target: Pick<Target, 'name' | 'environment'>, profile: string): string | null {
    if (profile === DEV_PROFILE && target.environment === 'production') {
        return `The ${DEV_PROFILE} profile is never served on a production target ("${target.name}"). Use a sub-production target.`
    }
    return null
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
    const environment = row.environment || 'development'
    return {
        sysId: row.sys_id,
        name: row.name,
        environment,
        auth: parseAuth(row),
        profiles: parseProfiles(row.profiles, environment),
        chatCredentialAlias: String(row.chat_credential_alias ?? '').trim(),
        config: {
            baseUrl: resolveBaseUrl(row.url),
            readOnly,
            allowedTables: parseTablePatterns('Allowed tables', row.allowed_tables),
            deniedTables: parseTablePatterns('Denied tables', row.denied_tables),
            writableTables: parseTablePatterns('Writable tables', row.writable_tables),
            deniedFields: parseFieldRules('Denied fields', row.denied_fields),
            writeTools: readOnly ? new Set() : writeTools,
            allowFlowAuthoring: row.allow_flow_authoring === true,
        },
    }
}

export type Resolved = { target: Target; profile: ProfileName } | { status: 403 | 404 | 500; message: string; misconfigured?: boolean }

/**
 * The target and profile a request names, or why it is refused: 404 for anything not served, 403 for the dev profile
 * on a production target, 500 for a target record that doesn't parse. `load` reads the active target record by name.
 * Used by the MCP endpoint and the chat, so both apply the same rules.
 */
export function resolveTarget(targetName: string, profileName: string, load: (name: string) => TargetRow | null): Resolved {
    const name = String(targetName ?? '').toLowerCase()
    const profile = String(profileName ?? '').toLowerCase()
    const notFound = { status: 404 as const, message: `No MCP endpoint at /${name}/${profile}` }
    if (!isProfileName(profile)) return notFound
    const row = load(name)
    if (!row) return notFound
    let target: Target
    try {
        target = parseTarget(row)
    } catch (err) {
        const why = err instanceof Error ? err.message : String(err)
        return { status: 500, misconfigured: true, message: `Target "${name}" is misconfigured: ${why} Ask an MCP admin to fix the target record.` }
    }
    const refusal = profileRefusal(target, profile)
    if (refusal) return { status: 403, message: refusal }
    if (!target.profiles.includes(profile)) return notFound
    return { target, profile }
}
