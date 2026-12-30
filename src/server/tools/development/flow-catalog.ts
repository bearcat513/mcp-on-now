/**
 * What a flow can use on the target: published, active actions and subflows with their inputs and outputs.
 * Read through the Table API only (supported, release-independent), so sn_dev_flow_actions works without a
 * verified Flow Designer adapter. Verified on a Brazil instance: action types live in sys_hub_action_type_definition
 * (internal_name is unique per scope, not globally), inputs and outputs in sys_hub_action_input / _output (model =
 * the action), subflows in sys_hub_flow (type=subflow) with sys_hub_flow_input / _output.
 */
import { inputError } from '../../errors.ts'
import type { ToolContext } from '../../mcp/registry.ts'
import { componentRefOf, splitComponentRef, type Component, type ComponentLookup, type ComponentVar } from './flow-spec.ts'
import { str, type Row } from './shared.ts'

export const ACTION_TABLE = 'sys_hub_action_type_definition'
export const ACTION_INPUT_TABLE = 'sys_hub_action_input'
export const ACTION_OUTPUT_TABLE = 'sys_hub_action_output'
export const FLOW_TABLE = 'sys_hub_flow'
export const FLOW_INPUT_TABLE = 'sys_hub_flow_input'
export const FLOW_OUTPUT_TABLE = 'sys_hub_flow_output'

/** Tables the flow tools read through the Table API; the target's allowlist must include them. */
export const FLOW_READ_TABLES = [ACTION_TABLE, ACTION_INPUT_TABLE, ACTION_OUTPUT_TABLE, FLOW_TABLE, FLOW_INPUT_TABLE, FLOW_OUTPUT_TABLE] as const

const USABLE_ACTIONS = 'active=true^state=published'
const USABLE_SUBFLOWS = 'type=subflow^active=true^status=published'

export interface ComponentSummary {
    kind: Component['kind']
    ref: string
    name: string
    scope: string
    description: string
    category: string
}

const firstLine = (s: string, max = 200) => {
    const t = s.replace(/\s+/g, ' ').trim()
    return t.length > max ? `${t.slice(0, max)}…` : t
}

/** Lists usable actions or subflows, optionally filtered by text in the name or internal name. */
export function listComponents(ctx: ToolContext, kind: Component['kind'], search: string | undefined, limit: number): { items: ComponentSummary[]; hasMore: boolean } {
    const table = kind === 'action' ? ACTION_TABLE : FLOW_TABLE
    ctx.policy.assertRead(table)
    const text = search ? `^nameLIKE${search}^ORinternal_nameLIKE${search}` : ''
    const rows: Row[] = ctx.sn(`/api/now/table/${table}`, {
        params: {
            sysparm_query: `${kind === 'action' ? USABLE_ACTIONS : USABLE_SUBFLOWS}${text}^ORDERBYname`,
            sysparm_fields: 'sys_id,name,internal_name,sys_scope.scope,description,category.name',
            sysparm_limit: limit + 1,
        },
    })
    const items = rows.slice(0, limit).map((r) => ({
        kind,
        ref: componentRefOf(str(r['sys_scope.scope']), str(r.internal_name)),
        name: str(r.name),
        scope: str(r['sys_scope.scope']) || 'global',
        description: firstLine(str(r.description)),
        category: str(r['category.name']),
    }))
    return { items: items.filter((i) => i.ref), hasMore: rows.length > limit }
}

function readVars(ctx: ToolContext, table: string, modelId: string): ComponentVar[] {
    ctx.policy.assertRead(table)
    const rows: Row[] = ctx.sn(`/api/now/table/${table}`, {
        params: {
            sysparm_query: `model=${modelId}^ORDERBYorder`,
            sysparm_fields: 'element,label,internal_type,mandatory,reference,default_value',
            sysparm_limit: 200,
        },
    })
    return rows
        .filter((r) => str(r.element))
        .map((r) => ({
            name: str(r.element),
            label: str(r.label),
            type: str(r.internal_type),
            mandatory: str(r.mandatory) === 'true',
            ...(str(r.reference) && { reference: str(r.reference) }),
            ...(str(r.default_value) && { default_value: str(r.default_value) }),
        }))
}

function toComponent(ctx: ToolContext, kind: Component['kind'], r: Row): Component {
    const id = str(r.sys_id)
    const scope = str(r['sys_scope.scope']) || 'global'
    return {
        kind,
        ref: componentRefOf(scope, str(r.internal_name)),
        sys_id: id,
        name: str(r.name),
        scope,
        inputs: readVars(ctx, kind === 'action' ? ACTION_INPUT_TABLE : FLOW_INPUT_TABLE, id),
        outputs: readVars(ctx, kind === 'action' ? ACTION_OUTPUT_TABLE : FLOW_OUTPUT_TABLE, id),
    }
}

const COMPONENT_FIELDS = 'sys_id,name,internal_name,sys_scope.scope'

/** One usable action or subflow by ref, with its inputs and outputs, or undefined. */
export function getComponent(ctx: ToolContext, kind: Component['kind'], ref: string): Component | undefined {
    const table = kind === 'action' ? ACTION_TABLE : FLOW_TABLE
    ctx.policy.assertRead(table)
    const { scope, internal_name } = splitComponentRef(ref)
    if (!/^[a-z0-9_]+$/.test(internal_name) || !/^[a-z0-9_]+$/.test(scope)) return undefined
    const rows: Row[] = ctx.sn(`/api/now/table/${table}`, {
        params: {
            sysparm_query: `${kind === 'action' ? USABLE_ACTIONS : USABLE_SUBFLOWS}^internal_name=${internal_name}^sys_scope.scope=${scope}`,
            sysparm_fields: COMPONENT_FIELDS,
            sysparm_limit: 1,
        },
    })
    return rows[0] ? toComponent(ctx, kind, rows[0]) : undefined
}

/** An action or subflow by sys_id (used when translating a loaded flow back into a spec), whatever its state. */
export function getComponentById(ctx: ToolContext, kind: Component['kind'], sysId: string): Component {
    if (!/^[0-9a-f]{32}$/.test(sysId)) throw inputError(`"${sysId}" is not a sys_id.`)
    const table = kind === 'action' ? ACTION_TABLE : FLOW_TABLE
    ctx.policy.assertRead(table)
    const rows: Row[] = ctx.sn(`/api/now/table/${table}`, {
        params: { sysparm_query: `sys_id=${sysId}`, sysparm_fields: COMPONENT_FIELDS, sysparm_limit: 1 },
    })
    if (!rows[0]) throw inputError(`The flow uses ${kind} ${sysId}, which the agent account can't read on the target.`)
    return toComponent(ctx, kind, rows[0])
}

/** A per-call cache in front of getComponent / getComponentById, for checking and translating one flow. */
export function makeCatalog(ctx: ToolContext): { lookup: ComponentLookup; byId: (kind: Component['kind'], sysId: string) => Component } {
    const byRef = new Map<string, Component | undefined>()
    const byIdCache = new Map<string, Component>()
    return {
        lookup: (kind, ref) => {
            const key = `${kind}:${ref}`
            if (!byRef.has(key)) byRef.set(key, getComponent(ctx, kind, ref))
            return byRef.get(key)
        },
        byId: (kind, sysId) => {
            const key = `${kind}:${sysId}`
            if (!byIdCache.has(key)) byIdCache.set(key, getComponentById(ctx, kind, sysId))
            return byIdCache.get(key)!
        },
    }
}

// ---------------------------------------------------------------------------
// Flows on the target

export interface FlowRecord {
    sys_id: string
    name: string
    internal_name: string
    type: string
    status: string
    active: boolean
    scope_sys_id: string
    scope: string
    version: string
    run_as: string
    published: boolean
    updated_on: string
}

const FLOW_FIELDS = 'sys_id,name,internal_name,type,status,active,sys_scope,sys_scope.scope,version,run_as,master_snapshot,sys_updated_on'

function toFlow(r: Row): FlowRecord {
    return {
        sys_id: str(r.sys_id),
        name: str(r.name),
        internal_name: str(r.internal_name),
        type: str(r.type),
        status: str(r.status),
        active: str(r.active) === 'true',
        scope_sys_id: str(r.sys_scope) || 'global',
        scope: str(r['sys_scope.scope']) || 'global',
        version: str(r.version),
        run_as: str(r.run_as),
        // Flow Designer points master_snapshot at the published snapshot.
        published: str(r.status) === 'published' && Boolean(str(r.master_snapshot)),
        updated_on: str(r.sys_updated_on),
    }
}

/** A flow (not a subflow or action) by sys_id. */
export function getFlow(ctx: ToolContext, sysId: string): FlowRecord {
    ctx.policy.assertRead(FLOW_TABLE)
    const rows: Row[] = ctx.sn(`/api/now/table/${FLOW_TABLE}`, {
        params: { sysparm_query: `sys_id=${sysId}`, sysparm_fields: FLOW_FIELDS, sysparm_limit: 1 },
    })
    if (!rows[0]) throw inputError(`No flow ${sysId} was found in ${FLOW_TABLE} (or the agent account can't read it).`)
    const flow = toFlow(rows[0])
    if (flow.type !== 'flow') throw inputError(`${sysId} is a ${flow.type || 'non-flow'} record; the flow tools only handle flows (type flow), not subflows or actions.`)
    return flow
}

/** Flows in a scope with exactly this name. */
export function findFlowsByName(ctx: ToolContext, name: string, scopeSysId: string): FlowRecord[] {
    ctx.policy.assertRead(FLOW_TABLE)
    if (/[\^\n\r]/.test(name)) throw inputError('The flow name must not contain ^ or new lines.')
    const rows: Row[] = ctx.sn(`/api/now/table/${FLOW_TABLE}`, {
        params: { sysparm_query: `type=flow^name=${name}^sys_scope=${scopeSysId}`, sysparm_fields: FLOW_FIELDS, sysparm_limit: 5 },
    })
    return rows.map(toFlow)
}
