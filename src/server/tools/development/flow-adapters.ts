/**
 * Release pinning and the Flow Designer adapters (docs/flow_designer_rest.md §6).
 *
 * Flow Designer's REST calls are internal and change between releases, so everything that knows their paths and
 * payloads lives in one adapter per release family. The flow tools refuse a target whose release family has no
 * adapter, before any Flow Designer call, so an unverified release can't half-write a flow.
 *
 * An adapter is added only after the spike (§7) passes on that family: capture Flow Designer's calls (HAR), replay
 * them with the agent account's credentials from the control instance, and confirm capture, publish and read-back.
 * Then implement FlowAdapter in `flow-adapters/<family>.ts`, list the verified builds, and add it to ADAPTERS below.
 *
 * Status: no family is verified yet (the spike hasn't run), so ADAPTERS is empty and the Flow Designer tools
 * (sn_dev_flow_get, sn_dev_flow_save, sn_dev_flow_publish) refuse every target. sn_dev_flow_actions works: it
 * reads the action catalog through the Table API.
 */
import { inputError } from '../../errors.ts'
import type { ToolContext } from '../../mcp/registry.ts'
import { flowDesignerPath, graphqlLiteral, graphqlQuery, makeFlowDesignerGuard, type FlowDesignerRoute } from '../../policy.ts'
import type { Component, FlowSpec, ResolvedFlow, TriggerType } from './flow-spec.ts'

// ---------------------------------------------------------------------------
// The target's release

export interface TargetRelease {
    /** Release family, e.g. brazil; '' when the build can't be read. */
    family: string
    /** The build string it was read from (glide.war / glide.buildtag / glide.buildname). */
    build: string
}

/** Reads the family from a build string such as glide-brazil-08-25-2026__patch1-09-21-2026_10-05-2026_1244.zip. */
export function parseRelease(build: string): string {
    const m = /glide-([a-z]+)-/i.exec(build)
    return m ? m[1]!.toLowerCase() : ''
}

export function readRelease(ctx: Pick<ToolContext, 'meta'>): TargetRelease {
    const info = ctx.meta.buildInfo()
    const build = info['glide.war'] || info['glide.buildtag'] || info['glide.buildname'] || ''
    return { family: parseRelease(build), build }
}

// ---------------------------------------------------------------------------
// The adapter contract

/** Calls one of the adapter's routes. Paths come only from route templates and sys_ids, never from the model. */
export interface FlowDesignerClient {
    call<T = unknown>(route: string, ids?: string[], opts?: { body?: unknown; params?: Record<string, string | number | boolean> }): T
    /**
     * Calls a graphql route with `arg` written by policy.graphqlLiteral. Returns `data.global.snFlowDesigner.<field>`;
     * throws when the response has errors or no data.
     */
    graphql<T = unknown>(route: string, arg: unknown): T
}

/** What publish reported. `pending`: the platform publishes in the background; sn_dev_flow_get shows when it is done. */
export interface PublishOutcome {
    status: 'published' | 'pending' | 'failed'
    version?: string
    errors: string[]
}

/** Lets an adapter record each Flow Designer call that completed, so a failure can say how far a save got. */
export interface SaveProgress {
    done(step: string): void
    /** Call as soon as a new flow's sys_id is known, so a retry can update that draft instead of creating another. */
    created(sysId: string): void
}

/** Turns component sys_ids in a loaded flow back into catalog entries. */
export type ComponentById = (kind: Component['kind'], sysId: string) => Component

export interface FlowAdapter {
    /** Release family, e.g. brazil. */
    family: string
    /** Builds the spike passed on, for the record (glide.war values). */
    verifiedBuilds: readonly string[]
    /** Every Flow Designer call the adapter makes, by name. Checked by policy.makeFlowDesignerGuard. */
    routes: Readonly<Record<string, FlowDesignerRoute>>
    /** Trigger types this adapter can translate. */
    triggers: readonly TriggerType[]
    /** Trigger outputs, where they differ from flow-spec DEFAULT_TRIGGER_OUTPUTS. */
    triggerOutputs?: Partial<Record<TriggerType, readonly string[]>>
    /** Loads a flow the way Flow Designer does; returns its raw payload. */
    load(fd: FlowDesignerClient, flowSysId: string): unknown
    /** Translates a loaded payload into a flow spec (scope and name included). */
    toSpec(raw: unknown, byId: ComponentById): FlowSpec
    /** Creates (no existing sys_id) or replaces a draft flow from a checked spec. Returns the flow's sys_id. */
    save(fd: FlowDesignerClient, flow: ResolvedFlow, existingSysId: string | undefined, progress: SaveProgress): { sys_id: string }
    /** Publishes a saved flow, activating it when asked. */
    publish(fd: FlowDesignerClient, flowSysId: string, opts: { activate: boolean }): PublishOutcome
}

// ---------------------------------------------------------------------------
// Registry

/** Verified adapters by release family. Empty until a spike passes; see the header. */
const ADAPTERS: Record<string, FlowAdapter> = {}

/** Adds an adapter (verified families, and tests). Checks its routes against the Flow Designer path policy. */
export function registerFlowAdapter(adapter: FlowAdapter): () => void {
    makeFlowDesignerGuard(adapter.routes)
    const previous = ADAPTERS[adapter.family]
    ADAPTERS[adapter.family] = adapter
    return () => {
        if (previous) ADAPTERS[adapter.family] = previous
        else delete ADAPTERS[adapter.family]
    }
}

export const verifiedFamilies = () => Object.keys(ADAPTERS).sort()

/** The adapter for the target's release, or an input error saying the release isn't verified. */
export function requireAdapter(ctx: Pick<ToolContext, 'meta'>): { adapter: FlowAdapter; release: TargetRelease } {
    const release = readRelease(ctx)
    if (!release.family) {
        throw inputError(
            "Can't tell the target's release (glide.war / glide.buildtag in sys_properties aren't readable by the agent account), so " +
                "Flow Designer calls are refused. Allow sys_properties on the target record, or build the flow in Flow Designer by hand.",
        )
    }
    const adapter = ADAPTERS[release.family]
    if (!adapter) {
        const known = verifiedFamilies()
        throw inputError(
            `Flow authoring isn't verified on the target's release (${release.family}, build ${release.build}), so no Flow Designer call was made. ` +
                `Verified releases: ${known.length ? known.join(', ') : 'none yet'}. Re-run the spike for ${release.family} ` +
                '(docs/flow_designer_rest.md §7) and add its adapter. Until then, tell the user to build the flow in Flow Designer by hand; ' +
                'you can still design it with sn_dev_flow_actions and give them the steps.',
        )
    }
    return { adapter, release }
}

/** The Flow Designer client for one tool call: every call goes through the path guard, and is listed in `calls`. */
export function makeFlowDesignerClient(ctx: Pick<ToolContext, 'sn' | 'config'>, adapter: FlowAdapter): FlowDesignerClient & { calls: string[] } {
    const guard = makeFlowDesignerGuard(adapter.routes)
    const calls: string[] = []
    const routeOf = (name: string) => {
        const route = adapter.routes[name]
        if (!route) throw new Error(`Flow Designer adapter ${adapter.family} has no route "${name}"`)
        return route
    }
    return {
        calls,
        call<T>(name: string, ids: string[] = [], opts: { body?: unknown; params?: Record<string, string | number | boolean> } = {}): T {
            const route = routeOf(name)
            if (route.graphql) throw new Error(`Flow Designer route ${name} is a graphql route: use graphql()`)
            const path = flowDesignerPath(route, ...ids)
            guard(ctx.config, route.method, path, opts.body)
            const result = ctx.sn<T>(path, {
                method: route.method,
                ...(opts.body !== undefined && { body: opts.body }),
                ...(opts.params && { params: opts.params }),
            })
            calls.push(`${route.method} ${name}`)
            return result
        },
        graphql<T>(name: string, arg: unknown): T {
            const route = routeOf(name)
            const g = route.graphql
            if (!g) throw new Error(`Flow Designer route ${name} is not a graphql route`)
            const body = { variables: {}, query: graphqlQuery(g, graphqlLiteral(arg)) }
            guard(ctx.config, route.method, route.path, body)
            const res = ctx.sn<{ data?: { global?: { snFlowDesigner?: Record<string, unknown> } } | null; errors?: { message?: string }[] }>(
                route.path,
                { method: 'POST', body },
            )
            calls.push(`${g.operation} ${name}`)
            const errors = (res?.errors ?? []).map((e) => e?.message || 'unknown error')
            const value = res?.data?.global?.snFlowDesigner?.[g.field]
            if (errors.length || value === undefined || value === null) {
                throw new Error(`Flow Designer ${name} failed: ${errors.length ? errors.join('; ') : 'no data in the response'}`)
            }
            return value as T
        },
    }
}
