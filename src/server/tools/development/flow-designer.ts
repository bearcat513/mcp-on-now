/**
 * Flow authoring through Flow Designer's own REST calls (docs/flow_designer_rest.md): get → edit → save → publish,
 * with the flow spec (flow-spec.ts) as the only format the model sees. Served by the dev profile when the target
 * record has "Allow flow authoring" on.
 *
 * sn_dev_flow_actions reads the Table API only. The other three make Flow Designer calls through the release
 * adapter for the target's release family (flow-adapters.ts) and refuse targets whose release isn't verified.
 */
import { inputError, type TaggedError } from '../../errors.ts'
import { searchText, sysId } from '../../helpers.ts'
import type { RegisterTool, ToolContext } from '../../mcp/registry.ts'
import { arr, bool, int, obj, oneOf, withOpts } from '../../schema.ts'
import { assertInScope, prepareWork, verifyCapture, workResult } from './artifacts.ts'
import { makeFlowDesignerClient, readRelease, requireAdapter, verifiedFamilies, type FlowAdapter } from './flow-adapters.ts'
import { FLOW_TABLE, findFlowsByName, getFlow, listComponents, makeCatalog, type FlowRecord } from './flow-catalog.ts'
import {
    CONDITION_OPERATORS,
    checkFlowSpec,
    componentRef,
    countSteps,
    DEFAULT_TRIGGER_OUTPUTS,
    flowSpecSchema,
    TRIGGER_TYPES,
    type FlowSpec,
} from './flow-spec.ts'
import { GLOBAL_SCOPE_ID, resolveScope } from './shared.ts'

const SPEC_HELP =
    'Steps run in order; each is exactly one of: {id, action, inputs}, {id, subflow, inputs}, {id, if, then, else_if?, else?}, ' +
    '{id, for_each, do}, {id, end: true}. Data pills: {{trigger.<output>}} or {{<earlier step id>.<output>[.<field>…]}}; inside a ' +
    'for_each, {{<loop id>.item}}. Conditions: "<pill> <operator> <value>" joined by "and" or by "or", e.g. ' +
    '"{{s1.Record.manager}} is not empty and {{trigger.current.priority}} is 1". Quote values containing " and "/" or ".'

const flowSysId = withOpts(sysId, { description: 'The flow (sys_hub_flow, type flow)' })

const updateSetArg = withOpts(sysId, { description: "Update set to capture the change in; default the scope's current update set" })

/** Re-tags an error from a partly-done save with what had happened, keeping its kind and status for the audit. */
function partialSaveError(err: unknown, flowSysId: string | undefined, done: string[]): Error {
    const e = (err instanceof Error ? err : new Error(String(err))) as TaggedError
    const progress = done.length ? `Completed Flow Designer calls: ${done.join(', ')}.` : 'No Flow Designer call completed.'
    const retry = flowSysId
        ? ` The draft flow ${flowSysId} exists and may be incomplete: fix the problem and call sn_dev_flow_save again with sys_id=${flowSysId} to replace it, rather than creating another flow.`
        : ''
    e.message = `${e.message}\n${progress}${retry}`
    return e
}

function flowSummary(flow: FlowRecord) {
    return {
        sys_id: flow.sys_id,
        name: flow.name,
        scope: flow.scope,
        status: flow.status,
        active: flow.active,
        published: flow.published,
        ...(flow.version && { version: flow.version }),
        run_as: flow.run_as,
        updated_on: flow.updated_on,
    }
}

/** The scope argument prepareWork takes for a flow record's scope. */
const scopeOf = (flow: FlowRecord) => (flow.scope_sys_id === GLOBAL_SCOPE_ID ? GLOBAL_SCOPE_ID : flow.scope_sys_id)

function loadSpec(ctx: ToolContext, adapter: FlowAdapter, flowId: string) {
    const fd = makeFlowDesignerClient(ctx, adapter)
    const catalog = makeCatalog(ctx)
    const raw = adapter.load(fd, flowId)
    return adapter.toSpec(raw, catalog.byId)
}

// ---------------------------------------------------------------------------

export const registerDevFlowActions: RegisterTool = (ctx) => {
    ctx.tool(
        'sn_dev_flow_actions',
        {
            title: 'List flow actions, subflows and triggers',
            description:
                'What a flow spec can use on the target: published, active actions and subflows (with refs to use in steps), the trigger ' +
                'types, flow logic and condition operators. Pass names (refs from a listing) to get their inputs and outputs, which the spec ' +
                'must use exactly; data pills name outputs. Call this before writing a flow spec for sn_dev_flow_save, and only use what it ' +
                'returns. ' +
                SPEC_HELP,
            inputSchema: obj({
                kind: oneOf(['all', 'actions', 'subflows'], { default: 'all' }),
                search: withOpts(searchText, { description: 'Text in the name or internal name, e.g. "record" or "approval"' }),
                names: arr(componentRef, { maxItems: 10, description: 'Refs to describe in full (inputs and outputs)' }),
                limit: int({ minimum: 1, maximum: 100, default: 30 }),
            }),
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        ({ kind, search, names, limit }: { kind: 'all' | 'actions' | 'subflows'; search?: string; names?: string[]; limit: number }) => {
            let release: { family: string; build: string; flow_designer_calls_verified: boolean } | undefined
            try {
                const r = readRelease(ctx)
                release = { ...r, flow_designer_calls_verified: verifiedFamilies().includes(r.family) }
            } catch {}

            if (names?.length) {
                const catalog = makeCatalog(ctx)
                const details = names.map((ref) => {
                    const c = catalog.lookup('action', ref) ?? catalog.lookup('subflow', ref)
                    if (!c) return { ref, error: 'No published, active action or subflow with this ref on the target.' }
                    return { kind: c.kind, ref: c.ref, name: c.name, scope: c.scope, inputs: c.inputs, outputs: c.outputs }
                })
                return { details, release }
            }

            const out: Record<string, unknown> = {}
            if (kind !== 'subflows') {
                const a = listComponents(ctx, 'action', search, limit)
                out.actions = a.items
                if (a.hasMore) out.actions_has_more = true
            }
            if (kind !== 'actions') {
                const s = listComponents(ctx, 'subflow', search, limit)
                out.subflows = s.items
                if (s.hasMore) out.subflows_has_more = true
            }
            return {
                ...out,
                triggers: TRIGGER_TYPES.map((t) => ({ type: t, outputs: DEFAULT_TRIGGER_OUTPUTS[t] })),
                flow_logic: ['if / else_if / else', 'for_each (item pill: {{<id>.item}})', 'end'],
                condition_operators: CONDITION_OPERATORS.map(([p]) => p),
                release,
                next: 'Pass names to see the inputs and outputs of the actions you plan to use.',
            }
        },
    )
}

export const registerDevFlowGet: RegisterTool = (ctx) => {
    ctx.tool(
        'sn_dev_flow_get',
        {
            title: 'Get a flow as a flow spec',
            description:
                "Loads a flow the way Flow Designer does and returns it as a flow spec, plus its status (draft or published, active, version). " +
                'To change a flow: get it, edit the spec, and save it with sn_dev_flow_save and the same sys_id. Find flows with sn_query on ' +
                `${FLOW_TABLE} (type=flow).`,
            inputSchema: obj({ sys_id: flowSysId }, ['sys_id']),
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        ({ sys_id }: { sys_id: string }) => {
            const { adapter, release } = requireAdapter(ctx)
            const flow = getFlow(ctx, sys_id)
            const spec = loadSpec(ctx, adapter, sys_id)
            return { ...flowSummary(flow), steps: countSteps(spec.steps), spec, release: release.family }
        },
    )
}

export const registerDevFlowSave: RegisterTool = (ctx) => {
    ctx.tool(
        'sn_dev_flow_save',
        {
            title: 'Create or update a flow (draft)',
            description:
                'Creates (no sys_id) or updates (with sys_id) a Flow Designer flow from a flow spec, as an unpublished draft: nothing runs ' +
                'until sn_dev_flow_publish. Checks the spec against the target first (actions, inputs, data pills) and reports every ' +
                "problem at once without changing anything. Then makes the spec's scope and an in-progress, non-Default update set current, " +
                'saves through Flow Designer, reads the flow back, and checks it was captured in that update set. Use names and inputs ' +
                'exactly as sn_dev_flow_actions returns them. Tell the user what the flow will do before saving. ' +
                SPEC_HELP,
            inputSchema: obj(
                {
                    spec: flowSpecSchema,
                    sys_id: withOpts(flowSysId, { description: 'Existing flow to replace with this spec; omit to create' }),
                    update_set_sys_id: updateSetArg,
                },
                ['spec'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
        },
        ({ spec, sys_id, update_set_sys_id }: { spec: FlowSpec; sys_id?: string; update_set_sys_id?: string }, call) => {
            // 1. Release and spec: nothing on the target changes if either fails.
            const { adapter, release } = requireAdapter(ctx)
            if (!adapter.triggers.includes(spec.trigger.type)) {
                throw inputError(
                    `The ${spec.trigger.type} trigger isn't supported on ${release.family} yet (supported: ${adapter.triggers.join(', ')}). Nothing was saved.`,
                )
            }
            const catalog = makeCatalog(ctx)
            const resolved = checkFlowSpec(spec, catalog.lookup, { ...(adapter.triggerOutputs && { triggerOutputs: adapter.triggerOutputs }) })
            const stepCount = countSteps(spec.steps)

            // 2. The flow being replaced, or no other flow of that name in the scope (so a retry doesn't make a second one).
            const scope = resolveScope(ctx, spec.scope)
            const existing = sys_id ? getFlow(ctx, sys_id) : undefined
            if (!sys_id) {
                const same = findFlowsByName(ctx, spec.name, scope.sys_id)
                if (same.length) {
                    throw inputError(
                        `A flow named "${spec.name}" already exists in ${scope.scope} (${same.map((f) => `${f.sys_id}, ${f.status}`).join('; ')}). ` +
                            'Pass its sys_id to replace it (get it first with sn_dev_flow_get), or choose another name. Nothing was saved.',
                    )
                }
            }

            // 3. Scope and update set, and ownership of an existing flow.
            const { target, us, switched } = prepareWork(ctx, spec.scope, update_set_sys_id)
            if (sys_id) assertInScope(ctx, FLOW_TABLE, sys_id, target)

            // 4. Flow Designer calls.
            const fd = makeFlowDesignerClient(ctx, adapter)
            const done: string[] = []
            let createdId: string | undefined = sys_id
            call.audit({ ...(sys_id && { sys_id }), fields: ['flow_spec', `steps:${stepCount}`] })
            let saved: { sys_id: string }
            try {
                saved = adapter.save(fd, resolved, sys_id, {
                    done: (s) => done.push(s),
                    created: (id) => {
                        createdId = id
                        call.audit({ sys_id: id })
                    },
                })
            } catch (err) {
                throw partialSaveError(err, createdId, done)
            }
            const id = saved.sys_id
            call.audit({ sys_id: id })

            // 5. Read back and capture.
            const warnings: string[] = []
            const flow = getFlow(ctx, id)
            try {
                const back = loadSpec(ctx, adapter, id)
                const n = countSteps(back.steps)
                if (n !== stepCount) warnings.push(`Read back ${n} step(s), but the spec has ${stepCount}. Check the flow with sn_dev_flow_get.`)
                if (back.trigger.type !== spec.trigger.type) warnings.push(`Read back a ${back.trigger.type} trigger, not ${spec.trigger.type}.`)
            } catch (err) {
                warnings.push(`Saved, but reading the flow back failed: ${err instanceof Error ? err.message : String(err)}`)
            }
            if (flow.scope_sys_id !== target.sys_id) warnings.push(`The flow is in ${flow.scope}, not ${target.scope}. Review it before continuing.`)
            const captured = verifyCapture(ctx, id, us, warnings)

            return {
                ...flowSummary(flow),
                action: sys_id ? 'updated' : 'created',
                steps: stepCount,
                ...workResult(target, us, switched),
                captured,
                flow_designer_calls: fd.calls,
                warnings,
                release: release.family,
                ...(existing && existing.status === 'published' && { note: 'The published version keeps running until this draft is published.' }),
                next: 'Summarize the flow for the user. Publish it with sn_dev_flow_publish only after they agree.',
            }
        },
    )
}

export const registerDevFlowPublish: RegisterTool = (ctx) => {
    ctx.tool(
        'sn_dev_flow_publish',
        {
            title: 'Publish a flow',
            description:
                'Publishes a saved flow so it runs, and activates it when activate is true. This makes the flow live on the target: first show ' +
                'the user the flow (sn_dev_flow_get: trigger, steps, run as) and get an explicit yes. Works in the flow\'s own scope and ' +
                'an in-progress, non-Default update set, and returns the published version and any errors Flow Designer reports. If the ' +
                'result is pending, the target is still publishing: check later with sn_dev_flow_get.',
            inputSchema: obj(
                {
                    sys_id: flowSysId,
                    activate: bool({ description: 'Also activate the flow so its trigger fires. Ask the user.' }),
                    update_set_sys_id: updateSetArg,
                },
                ['sys_id', 'activate'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
        },
        ({ sys_id, activate, update_set_sys_id }: { sys_id: string; activate: boolean; update_set_sys_id?: string }, call) => {
            const { adapter, release } = requireAdapter(ctx)
            const before = getFlow(ctx, sys_id)
            const { target, us, switched } = prepareWork(ctx, scopeOf(before), update_set_sys_id)

            call.audit({ sys_id, fields: activate ? ['status', 'active'] : ['status'] })
            const fd = makeFlowDesignerClient(ctx, adapter)
            const outcome = adapter.publish(fd, sys_id, { activate })

            const warnings: string[] = []
            const after = getFlow(ctx, sys_id)
            if (outcome.status === 'published' && !after.published) warnings.push('Flow Designer reported success, but the flow has no published snapshot yet.')
            if (outcome.status !== 'failed' && activate && !after.active) warnings.push('The flow is not active yet.')
            const captured = verifyCapture(ctx, sys_id, us, warnings)

            return {
                ...flowSummary(after),
                publish: outcome,
                ...workResult(target, us, switched),
                captured,
                flow_designer_calls: fd.calls,
                warnings,
                release: release.family,
            }
        },
    )
}
