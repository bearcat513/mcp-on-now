/**
 * Brazil (glide-brazil-*) Flow Designer calls, as captured from Flow Designer on dev295575 (glide-brazil patch1,
 * 2026-12-29; docs/flow_designer_rest.md §10).
 *
 * NOT REGISTERED. This file holds the routes and request builders the capture verified: create a flow, insert and
 * update a trigger, insert an action and set its inputs (literal values only), save, publish, and the version
 * history entries the UI writes. The capture had no flow load, no data pills, no flow logic and no subflow, so
 * load/toSpec and the save of a resolved spec can't be written yet. Register a FlowAdapter for brazil only after
 * the second capture and the replay (§7 step 2) pass.
 *
 * How Flow Designer edits a flow on brazil:
 *   1. POST processflow/flow?param_only_properties=true   creates the draft sys_hub_flow; returns its id.
 *   2. GraphQL snFlowDesigner.flow(flowPatch)            inserts/updates triggers and steps one change at a time;
 *                                                        returns the sys_ids it inserted/updated.
 *   3. POST processflow/versioning/create_version         after each change ("Autosave"), save ("Save") and
 *                                                        publish ("Activate/Publish"): the flow's version history.
 *   4. PUT processflow/flow                               Save: the whole flow model.
 *   5. POST processflow/flow/{id}/snapshot                Publish + activate: the whole flow model; the response
 *                                                        has status published, active true, masterSnapshotId set.
 * The definitions the UI builds inserts from: GET hub/triggerpicker/basic (trigger types), hub/triggerpicker/{id}
 * (a trigger's inputs/outputs) and processflow/action/action_types/{id} (an action's inputs/outputs).
 */
import type { FlowDesignerRoute } from '../../../policy.ts'

export const BRAZIL_FAMILY = 'brazil'

/** The build the capture came from. */
export const BRAZIL_CAPTURED_BUILD = 'glide-brazil-08-25-2026__patch1'

const FLOW_PATCH_SELECTION = (kind: 'triggerInstances' | 'actions' | 'flowLogics' | 'subflows') =>
    `{ id ${kind} { inserts { sysId uiUniqueIdentifier __typename } updates deletes __typename } __typename }`

/**
 * Routes. `verified` routes were in the capture; the others are the expected shape and must be confirmed by the
 * second capture before anything calls them.
 */
export const BRAZIL_ROUTES = {
    // verified
    createFlow: { method: 'POST', path: '/api/now/processflow/flow' },
    saveFlow: { method: 'PUT', path: '/api/now/processflow/flow' },
    publishFlow: { method: 'POST', path: '/api/now/processflow/flow/{sys_id}/snapshot' },
    createVersion: { method: 'POST', path: '/api/now/processflow/versioning/create_version' },
    listVersions: { method: 'GET', path: '/api/now/processflow/versioning/{sys_id}' },
    triggerTypes: { method: 'GET', path: '/api/now/hub/triggerpicker/basic' },
    triggerDefinition: { method: 'GET', path: '/api/now/hub/triggerpicker/{sys_id}' },
    actionType: { method: 'GET', path: '/api/now/processflow/action/action_types/{sys_id}' },
    flowLogicTypes: { method: 'GET', path: '/api/now/processflow/flow_logic/types' },
    patchTriggers: {
        method: 'POST',
        path: '/api/now/graphql',
        graphql: { operation: 'mutation', field: 'flow', arg: 'flowPatch', selection: FLOW_PATCH_SELECTION('triggerInstances') },
    },
    patchActions: {
        method: 'POST',
        path: '/api/now/graphql',
        graphql: { operation: 'mutation', field: 'flow', arg: 'flowPatch', selection: FLOW_PATCH_SELECTION('actions') },
    },
    // unverified: not in the capture
    loadFlow: { method: 'GET', path: '/api/now/processflow/flow/{sys_id}' },
} as const satisfies Record<string, FlowDesignerRoute>

/** Every Flow Designer call carries the scope it runs in, like the UI does. */
export const transactionScope = (scope: string) => ({ sysparm_transaction_scope: scope })

// ---------------------------------------------------------------------------
// Definitions as the picker / action type calls return them

export interface FdParameterDef {
    id: string
    name: string
    label: string
    type: string
    type_label?: string
    order?: number
    mandatory?: boolean
    defaultValue?: string
    defaultDisplayValue?: string | null
    attributes?: Record<string, string> | string
    choices?: { label: string; value: string; order: number }[]
    defaultChoices?: { label: string; value: string; order: number }[]
    [key: string]: unknown
}

export interface FdTriggerDefinition {
    id: string
    name: string
    type: string
    category: string
    inputs: FdParameterDef[]
    outputs: FdParameterDef[]
}

export interface FdActionType {
    id: string
    name: string
    internal_name: string
    scope: string
    inputs: FdParameterDef[]
    outputs: FdParameterDef[]
}

/** The keys of a definition the UI copies into an instance's `parameter`, in the UI's order. */
const PARAMETER_KEYS = [
    'id', 'label', 'name', 'type', 'type_label', 'hint', 'order', 'extended', 'mandatory', 'readonly', 'maxsize',
    'data_structure', 'reference', 'reference_display', 'ref_qual', 'choiceOption', 'table', 'columnName',
    'defaultValue', 'defaultDisplayValue', 'use_dependent', 'dependent_on', 'internal_link', 'show_ref_finder',
    'local', 'attributes', 'sys_class_name', 'choices', 'defaultChoices', 'children', 'dynamic',
] as const

/** Attributes as the UI sends them: `k=v,` pairs. */
export function attributesString(a: FdParameterDef['attributes']): string {
    if (!a) return ''
    if (typeof a === 'string') return a
    return Object.entries(a).map(([k, v]) => `${k}=${v},`).join('')
}

/** A definition's parameter object for an insert. Inputs carry `children: []`; outputs don't. */
export function toParameter(def: FdParameterDef, kind: 'input' | 'output' = 'input'): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    for (const k of PARAMETER_KEYS) {
        if (!(k in def)) continue
        const v = def[k]
        if (k === 'internal_link' && v === null) continue
        if (k === 'defaultDisplayValue' && (v === null || v === undefined)) continue
        out[k] = k === 'attributes' ? attributesString(v as FdParameterDef['attributes']) : v
    }
    if (kind === 'input') out.children = []
    else delete out.children
    return out
}

/** A literal value as Flow Designer stores it. */
export const literal = (value: string) => ({ schemaless: false, schemalessValue: '', value })

// ---------------------------------------------------------------------------
// Request builders

export interface NewFlowProps {
    name: string
    description?: string
    /** Scope as the UI sends it: 'global' for Global. Scoped apps: to confirm in the second capture (name or sys_id). */
    scope: string
    runAs?: 'user' | 'system'
}

/** POST processflow/flow?param_only_properties=true body. */
export function createFlowBody(p: NewFlowProps) {
    return {
        access: 'public',
        description: p.description ?? '',
        flowPriority: 'MEDIUM',
        name: p.name,
        protection: '',
        runAs: p.runAs ?? 'user',
        runWithRoles: { value: '', displayValue: '' },
        allowHighSecurityRoles: false,
        type: 'flow',
        active: false,
        deleted: false,
        security: { can_read: true, can_write: true },
        scope: p.scope,
        scopeName: '',
        scopeDisplayName: '',
        status: 'draft',
        userHasRolesAssignedToFlow: true,
    }
}

export const createFlowParams = (scope: string) => ({ param_only_properties: true, ...transactionScope(scope) })

/** flowPatch inserting a trigger, built from hub/triggerpicker/{id}; inputs start at their defaults, like the UI. */
export function insertTriggerPatch(flowId: string, def: FdTriggerDefinition) {
    return {
        flowId,
        triggerInstances: {
            insert: [
                {
                    flowSysId: flowId,
                    name: def.name,
                    triggerType: def.category,
                    triggerDefinitionId: def.id,
                    type: def.type,
                    hasDynamicOutputs: false,
                    metadata: '{"predicates":[]}',
                    inputs: def.inputs.map((d) => ({
                        name: d.name,
                        label: d.label,
                        internalType: d.type,
                        mandatory: d.mandatory ?? false,
                        order: d.order ?? 100,
                        valueSysId: '',
                        field_name: d.name,
                        type: d.type,
                        children: [],
                        ...(d.choices && { choiceList: d.choices.map(({ label, value }) => ({ label, value })) }),
                        displayValue: { value: '' },
                        value: d.type === 'conditions' ? literal('^EQ') : d.defaultValue ? literal(d.defaultValue) : { value: '' },
                        parameter: toParameter(d),
                    })),
                    outputs: def.outputs.map((d) => ({
                        name: d.name,
                        value: '',
                        displayValue: '',
                        type: d.type,
                        order: d.order ?? 100,
                        label: d.label,
                        children: [],
                        parameter: toParameter(d, 'output'),
                    })),
                },
            ],
        },
    }
}

/**
 * flowPatch setting a record trigger's table and condition. The UI sends the condition as displayValue only, and
 * `^EQ` for "no condition". A real condition (`<query>^EQ`?) is not captured yet.
 */
export function updateRecordTriggerPatch(flowId: string, triggerId: string, table: { name: string; label: string }, condition = '') {
    return {
        flowId,
        triggerInstances: {
            update: [
                {
                    id: triggerId,
                    inputs: [
                        { name: 'table', displayField: 'number', displayValue: literal(table.label), value: literal(table.name) },
                        { name: 'condition', displayValue: literal(condition ? `${condition}^EQ` : '^EQ') },
                    ],
                },
            ],
        },
    }
}

/**
 * flowPatch inserting an action step, built from processflow/action/action_types/{id}. `uiId` is the client's id for
 * the step (a UUID); later updates address the step by it. Literal values only: data pills aren't captured yet.
 */
export function insertActionPatch(
    flowId: string,
    type: FdActionType,
    step: { uiId: string; order: number; parentUiId?: string; values?: Record<string, string> },
) {
    return {
        flowId,
        actions: {
            insert: [
                {
                    actionTypeSysId: type.id,
                    metadata: '{"predicates":[]}',
                    flowSysId: flowId,
                    generationSource: '',
                    order: String(step.order),
                    parent: '',
                    uiUniqueIdentifier: step.uiId,
                    type: 'action',
                    parentUiId: step.parentUiId ?? '',
                    inputs: type.inputs.map((d) => {
                        const v = step.values?.[d.name] ?? d.defaultValue ?? ''
                        return {
                            id: d.id,
                            name: d.name,
                            children: [],
                            displayValue: { value: '' },
                            value: v ? literal(v) : { value: '' },
                            parameter: toParameter(d),
                        }
                    }),
                },
            ],
        },
    }
}

/** flowPatch setting an action step's inputs to literal values. */
export function updateActionInputsPatch(flowId: string, uiId: string, values: Record<string, string>) {
    return {
        flowId,
        actions: {
            update: [{ uiUniqueIdentifier: uiId, type: 'action', inputs: Object.entries(values).map(([name, v]) => ({ name, value: literal(v) })) }],
        },
    }
}

export type VersionType = 'Autosave' | 'Save' | 'Activate/Publish'

/** POST processflow/versioning/create_version body: one entry in the flow's version history. */
export const createVersionBody = (flowId: string, type: VersionType) => ({ item_sys_id: flowId, type, annotation: '', favorite: false })

// ---------------------------------------------------------------------------
// Responses

/** processflow responses wrap their payload as { result: { data, errorMessage, errorCode } }. */
export function processflowData<T>(res: unknown, what: string): T {
    const r = (res as { result?: { data?: T; errorMessage?: string; errorCode?: number } } | undefined)?.result
    if (!r) throw new Error(`Flow Designer ${what}: unexpected response`)
    if (r.errorCode || r.errorMessage) throw new Error(`Flow Designer ${what} failed: ${r.errorMessage || `error ${r.errorCode}`}`)
    if (r.data === undefined || r.data === null) throw new Error(`Flow Designer ${what}: no data in the response`)
    return r.data
}

/** What a flowPatch mutation returns for the component kind it changed. */
export interface FlowPatchResult {
    id: string
    [kind: string]: unknown
}

export function patchChanges(res: FlowPatchResult, kind: 'triggerInstances' | 'actions') {
    const c = res[kind] as { inserts?: { sysId: string; uiUniqueIdentifier: string | null }[]; updates?: string[]; deletes?: string[] } | undefined
    return { inserts: c?.inserts ?? [], updates: c?.updates ?? [], deletes: c?.deletes ?? [] }
}

/** Publish succeeded when the returned flow is published with a master snapshot. */
export function publishOutcome(flow: { status?: string; active?: boolean; masterSnapshotId?: string; nonCriticalErrors?: unknown[] }) {
    const ok = flow.status === 'published' && !!flow.masterSnapshotId
    return {
        status: ok ? ('published' as const) : ('failed' as const),
        ...(flow.masterSnapshotId && { version: flow.masterSnapshotId }),
        active: flow.active === true,
        errors: (flow.nonCriticalErrors ?? []).map((e) => (typeof e === 'string' ? e : JSON.stringify(e))),
    }
}
