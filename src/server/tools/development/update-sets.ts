import { inputError } from '../../errors.ts'
import { searchText, sysId } from '../../helpers.ts'
import type { RegisterTool, ToolContext } from '../../mcp/registry.ts'
import { arr, bool, int, obj, oneOf, str as strSchema, withOpts } from '../../schema.ts'
import { READ } from '../shared.ts'
import {
    assertWorkable,
    callerLabel,
    currentUser,
    getUpdateSet,
    GLOBAL_SCOPE_ID,
    PREF_CURRENT_APP,
    prefUpdateSetForScope,
    queryUpdateSets,
    readDevContext,
    readPreferences,
    REQUESTED_BY,
    requestedBy,
    resolveScope,
    resolveStory,
    SCOPE_TABLE,
    scopeRef,
    storyRef,
    str,
    switchContext,
    UPDATE_SET_STATE,
    UPDATE_SET_TABLE,
    UPDATE_XML_TABLE,
    writePreferences,
    type Row,
    type Scope,
    type UpdateSet,
} from './shared.ts'

/** sys_update_set.name is 80 characters. */
const NAME_MAX = 80
const MAX_BATCH_DEPTH = 5
const BATCH_LABEL = ' - Batch - '

const brief = (u: UpdateSet) => {
    const by = requestedBy(u)
    return {
        sys_id: u.sys_id,
        name: u.name,
        state: u.state,
        application: u.application_name || u.application,
        application_sys_id: u.application,
        ...(u.parent ? { parent: u.parent_name || u.parent, parent_sys_id: u.parent } : {}),
        ...(by ? { requested_by: by } : {}),
    }
}

const briefScope = (s: Scope | null) => (s ? { sys_id: s.sys_id, scope: s.scope, name: s.name } : null)

/** Every update set in the batch below `root` (children, grandchildren, ...), root first. */
function batchTree(ctx: ToolContext, root: UpdateSet): UpdateSet[] {
    const all = [root]
    let level = [root]
    for (let depth = 0; depth < MAX_BATCH_DEPTH && level.length; depth++) {
        const children = queryUpdateSets(ctx, `parentIN${level.map((u) => u.sys_id).join(',')}^ORDERBYname`, 100)
        const fresh = children.filter((c) => !all.some((a) => a.sys_id === c.sys_id))
        all.push(...fresh)
        level = fresh
    }
    return all
}

/** The update set at the top of `us`'s batch. */
function batchBase(ctx: ToolContext, us: UpdateSet): UpdateSet {
    let current = us
    const seen = new Set([us.sys_id])
    while (current.parent && seen.size <= MAX_BATCH_DEPTH) {
        if (seen.has(current.parent)) break
        seen.add(current.parent)
        current = getUpdateSet(ctx, current.parent)
    }
    return current
}

const SHARED_ACCOUNT_NOTE =
    'Every developer using this target works as the same agent account, so the current scope and update set are shared. ' +
    "If the current update set has another person's requested_by, check with the user before building."

// ---------------------------------------------------------------------------

export const registerDevContext: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_context',
        {
            title: 'Current development context',
            description:
                "Show where development changes will land: the agent account's application scope and current update set, with warnings " +
                '(Default update set, update set from another scope), plus in-progress update sets (the story\'s, or the agent account\'s). ' +
                'Pass scope_search to find an application scope by name. Check this before building anything.',
            inputSchema: obj({
                story: storyRef.story,
                scope_search: withOpts(searchText, { description: 'Find application scopes whose name or namespace contains this text' }),
            }),
            annotations: READ,
        },
        ({ story, scope_search }: { story?: string; scope_search?: string }) => {
            policy.assertRead(UPDATE_SET_TABLE)
            const user = currentUser(ctx)
            const current = readDevContext(ctx)

            const warnings: string[] = []
            if (!current.update_set) warnings.push("No current update set could be read; changes would go to the scope's Default update set.")
            else {
                if (current.update_set.is_default || current.update_set.name === 'Default') {
                    warnings.push('The current update set is Default. Create or switch to a named update set for the story before building.')
                }
                if (current.update_set.state !== UPDATE_SET_STATE.inProgress) warnings.push(`The current update set is ${current.update_set.state}.`)
                if (current.scope && current.update_set.application !== current.scope.sys_id) {
                    warnings.push('The current update set belongs to a different application than the current scope.')
                }
                const owner = requestedBy(current.update_set)
                const me = callerLabel(ctx)
                if (owner && me && owner !== me) {
                    warnings.push(`The current update set was requested by ${owner}, not ${me}. Another developer may be working on this target.`)
                }
            }

            const filter = story ? `nameLIKE${story}` : `sys_created_by=${user.user_name}`
            const inProgress = queryUpdateSets(ctx, `${filter}^state=${UPDATE_SET_STATE.inProgress}^ORDERBYDESCsys_updated_on`, 30)

            let scopes: unknown
            if (scope_search) {
                scopes = sn<Row[]>(`/api/now/table/${SCOPE_TABLE}`, {
                    params: {
                        sysparm_query: `nameLIKE${scope_search}^ORscopeLIKE${scope_search}^ORDERBYname`,
                        sysparm_fields: 'sys_id,scope,name,version',
                        sysparm_limit: 20,
                    },
                })
            }

            const who = callerLabel(ctx)
            return {
                agent_account: { user_name: user.user_name, name: user.name },
                ...(who ? { caller: who } : {}),
                note: SHARED_ACCOUNT_NOTE,
                current_scope: briefScope(current.scope),
                current_update_set: current.update_set ? brief(current.update_set) : null,
                warnings,
                in_progress_update_sets: inProgress.map(brief),
                ...(scopes ? { scopes } : {}),
            }
        },
    )
}

export const registerDevSwitchContext: RegisterTool = (ctx) => {
    const { tool, policy } = ctx
    tool(
        'sn_dev_switch_context',
        {
            title: 'Switch application scope and update set',
            description:
                'Make an application scope current together with its update set, in one call, before creating or changing records in ' +
                "that scope. Pass update_set_sys_id (its scope is used), or scope (+ story) to pick the scope's in-progress update set " +
                'for the story or the one last used in that scope. Refuses Default and completed update sets and scope mismatches. ' +
                'Only preferences that differ are written, so calling it when already in context is cheap.',
            inputSchema: obj({ scope: scopeRef, update_set_sys_id: sysId, story: storyRef.story }),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
        },
        ({ scope, update_set_sys_id, story }: { scope?: string; update_set_sys_id?: string; story?: string }, call) => {
            policy.assertRead(UPDATE_SET_TABLE)
            if (!scope && !update_set_sys_id) throw inputError('Pass scope, update_set_sys_id or both.')

            let us: UpdateSet | undefined = update_set_sys_id ? getUpdateSet(ctx, update_set_sys_id) : undefined
            const target = resolveScope(ctx, scope ?? us!.application)

            if (!us) {
                const inScope = `application=${target.sys_id}^state=${UPDATE_SET_STATE.inProgress}^is_default=false`
                if (story) {
                    // Batch parents group work; they are not where changes should be captured.
                    const matches = queryUpdateSets(ctx, `${inScope}^nameLIKE${story}^ORDERBYDESCsys_updated_on`, 10).filter(
                        (m) => !m.name.includes(BATCH_LABEL),
                    )
                    if (matches.length > 1) {
                        throw inputError(
                            `${matches.length} in-progress update sets in ${target.scope} match ${story}; pass update_set_sys_id: ` +
                                matches.map((m) => `${m.name} (${m.sys_id})`).join('; '),
                        )
                    }
                    us = matches[0]
                } else {
                    const lastUsed = readPreferences(ctx, [prefUpdateSetForScope(target.sys_id)]).get(prefUpdateSetForScope(target.sys_id))?.value
                    if (lastUsed && /^[0-9a-f]{32}$/.test(lastUsed)) {
                        let candidate: UpdateSet | undefined
                        try {
                            candidate = getUpdateSet(ctx, lastUsed)
                        } catch {
                            candidate = undefined
                        }
                        if (candidate && candidate.state === UPDATE_SET_STATE.inProgress && !candidate.is_default) us = candidate
                    }
                }
                if (!us) {
                    throw inputError(
                        `No in-progress update set${story ? ` for ${story}` : ''} in ${target.name} (${target.scope}). ` +
                            'Create one with sn_dev_create_update_set (it can make itself current).',
                    )
                }
            }

            call.audit({ sys_id: us.sys_id, fields: ['apps.current_app', 'sys_update_set'] })
            const result = switchContext(ctx, target, us)
            return { scope: briefScope(result.scope), update_set: brief(result.update_set), switched: result.switched }
        },
    )
}

interface CreateArgs {
    story?: string
    story_sys_id?: string
    scope: string
    title: string
    description?: string
    role: 'work' | 'batch_parent'
    parent_sys_id?: string
    make_current?: boolean
}

export const registerDevCreateUpdateSet: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_create_update_set',
        {
            title: 'Create an update set for a story',
            description:
                'Create a named update set in an application scope for a story, following the convention "<STORY> - <scope> - <title>" ' +
                'with the story (and who asked for it) in the description. Use one update set per story per application scope (changes are ' +
                'captured in the update set of their own scope). For a story that spans scopes, create a batch parent (role batch_parent, ' +
                "usually in global) and pass its sys_id as parent_sys_id for each scope's update set. Returns the existing set instead if an " +
                'in-progress one with the same name exists. make_current switches scope and update set to it.',
            inputSchema: obj(
                {
                    ...storyRef,
                    scope: scopeRef,
                    title: strSchema({ minLength: 3, maxLength: 60, description: "Short summary of the change, e.g. 'Auto-assign onboarding tasks'" }),
                    description: strSchema({ maxLength: 4000 }),
                    role: oneOf(['work', 'batch_parent'], { default: 'work', description: "batch_parent: a parent that groups each scope's update sets" }),
                    parent_sys_id: withOpts(sysId, { description: 'Batch parent to add this update set to' }),
                    make_current: bool({ description: 'Default true for work update sets, false for batch parents' }),
                },
                ['scope', 'title'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
        },
        ({ story, story_sys_id, scope, title, description, role, parent_sys_id, make_current }: CreateArgs, call) => {
            policy.assertRead(UPDATE_SET_TABLE)
            const s = resolveStory(ctx, { story, story_sys_id })
            const target = resolveScope(ctx, scope)
            const label = role === 'batch_parent' ? BATCH_LABEL : ` - ${target.sys_id === GLOBAL_SCOPE_ID ? 'Global' : target.scope} - `
            const name = `${s.number}${label}${title}`.slice(0, NAME_MAX).trim()
            const switchNow = make_current ?? role === 'work'

            let parent: UpdateSet | undefined
            if (parent_sys_id) {
                parent = getUpdateSet(ctx, parent_sys_id)
                if (parent.state !== UPDATE_SET_STATE.inProgress) throw inputError(`Batch parent "${parent.name}" is ${parent.state}.`)
            }

            const [existing] = queryUpdateSets(ctx, `name=${name}^application=${target.sys_id}^state=${UPDATE_SET_STATE.inProgress}`, 1)
            let us: UpdateSet
            let created = false
            if (existing) {
                us = existing
                if (parent && us.parent !== parent.sys_id) {
                    call.audit({ sys_id: us.sys_id, fields: ['parent'] })
                    sn(`/api/now/table/${UPDATE_SET_TABLE}/${us.sys_id}`, { method: 'PATCH', body: { parent: parent.sys_id }, params: { sysparm_fields: 'sys_id' } })
                    us = { ...us, parent: parent.sys_id, parent_name: parent.name }
                }
            } else {
                const who = callerLabel(ctx)
                const body: Row = {
                    name,
                    application: target.sys_id,
                    state: UPDATE_SET_STATE.inProgress,
                    description: [`Story: ${s.number} - ${s.short_description}`, description, who && `${REQUESTED_BY}${who} via MCP`]
                        .filter(Boolean)
                        .join('\n\n'),
                    ...(parent && { parent: parent.sys_id }),
                }
                // ServiceNow gives a new update set the session's current application, whatever the body says,
                // so make the target scope current for the insert (and put the previous one back afterwards).
                const previousApp = readPreferences(ctx, [PREF_CURRENT_APP]).get(PREF_CURRENT_APP)?.value || GLOBAL_SCOPE_ID
                if (previousApp !== target.sys_id) writePreferences(ctx, { [PREF_CURRENT_APP]: target.sys_id })
                call.audit({ fields: Object.keys(body) })
                try {
                    const rec = sn<Row>(`/api/now/table/${UPDATE_SET_TABLE}`, { method: 'POST', body, params: { sysparm_fields: 'sys_id' } })
                    us = getUpdateSet(ctx, str(rec?.sys_id))
                } finally {
                    if (previousApp !== target.sys_id && !switchNow) writePreferences(ctx, { [PREF_CURRENT_APP]: previousApp })
                }
                call.audit({ sys_id: us.sys_id })
                if (us.application !== target.sys_id) {
                    // ServiceNow doesn't let an update set change application afterwards.
                    throw inputError(
                        `Update set "${us.name}" (${us.sys_id}) was created in ${us.application_name || us.application}, not ${target.name}: the agent account ` +
                            `couldn't make ${target.scope} its current application. Check its access to that application, then set this update set to Ignore and create it again.`,
                    )
                }
                created = true
            }

            const switched = switchNow ? switchContext(ctx, target, us) : undefined
            return {
                update_set: brief(us),
                created,
                story: s.number,
                current: Boolean(switched),
                ...(switched ? { scope: briefScope(switched.scope) } : {}),
            }
        },
    )
}

export const registerDevBatchUpdateSets: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_batch_update_sets',
        {
            title: 'Batch update sets',
            description:
                'Group update sets into a batch by making them children of a parent update set, so they are completed, retrieved, ' +
                'previewed and committed together in the right order. Children may be in different application scopes. All sets must ' +
                'be in progress; cycles are refused.',
            inputSchema: obj({ parent_sys_id: sysId, child_sys_ids: arr(sysId, { minItems: 1, maxItems: 30 }) }, ['parent_sys_id', 'child_sys_ids']),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
        },
        ({ parent_sys_id, child_sys_ids }: { parent_sys_id: string; child_sys_ids: string[] }, call) => {
            policy.assertRead(UPDATE_SET_TABLE)
            const parent = getUpdateSet(ctx, parent_sys_id)
            if (parent.state !== UPDATE_SET_STATE.inProgress) throw inputError(`Parent "${parent.name}" is ${parent.state}.`)
            if (parent.is_default) throw inputError("A Default update set can't be a batch parent.")

            // The parent's ancestors: none of them may become its child.
            const ancestors = new Set<string>([parent.sys_id])
            for (let p = parent; p.parent && ancestors.size <= MAX_BATCH_DEPTH; ) {
                ancestors.add(p.parent)
                p = getUpdateSet(ctx, p.parent)
            }

            const results: unknown[] = []
            for (const id of new Set(child_sys_ids)) {
                const child = getUpdateSet(ctx, id)
                if (ancestors.has(child.sys_id)) throw inputError(`"${child.name}" is the parent or one of its ancestors; that would make a cycle.`)
                assertWorkable(child)
                if (child.parent === parent.sys_id) {
                    results.push({ ...brief(child), changed: false })
                    continue
                }
                call.audit({ sys_id: child.sys_id, fields: ['parent'] })
                sn(`/api/now/table/${UPDATE_SET_TABLE}/${child.sys_id}`, { method: 'PATCH', body: { parent: parent.sys_id }, params: { sysparm_fields: 'sys_id' } })
                results.push({
                    ...brief({ ...child, parent: parent.sys_id, parent_name: parent.name }),
                    changed: true,
                    ...(child.parent ? { previous_parent: child.parent_name || child.parent } : {}),
                })
            }
            return { parent: brief(parent), children: results }
        },
    )
}

// ---------------------------------------------------------------------------
// Review and completion

const XML_FIELDS = 'sys_id,name,type,target_name,action,application,application.name,update_set,sys_updated_on,sys_updated_by'

interface Entry {
    name: string
    type: string
    target_name: string
    action: string
    application: string
    application_name: string
    updated_by: string
    updated_on: string
}

function entriesFor(ctx: ToolContext, us: UpdateSet, limit: number): { entries: Entry[]; truncated: boolean } {
    const rows: Row[] = ctx.sn(`/api/now/table/${UPDATE_XML_TABLE}`, {
        params: { sysparm_query: `update_set=${us.sys_id}^ORDERBYtype^ORDERBYtarget_name`, sysparm_fields: XML_FIELDS, sysparm_limit: limit + 1 },
    })
    return {
        entries: rows.slice(0, limit).map((r) => ({
            name: str(r.name),
            type: str(r.type),
            target_name: str(r.target_name),
            action: str(r.action),
            application: str(r.application) || GLOBAL_SCOPE_ID,
            application_name: str(r['application.name']),
            updated_by: str(r.sys_updated_by),
            updated_on: str(r.sys_updated_on),
        })),
        truncated: rows.length > limit,
    }
}

interface SetReview {
    update_set: ReturnType<typeof brief>
    count: number
    truncated: boolean
    by_type: Record<string, number>
    entries: Array<Pick<Entry, 'type' | 'target_name' | 'action' | 'updated_by'>>
    findings: string[]
}

/** Reviews every set in `sets` and looks for the same records in other in-progress update sets. */
function reviewSets(ctx: ToolContext, sets: UpdateSet[], limit: number): { sets: SetReview[]; findings: string[] } {
    const reviews: SetReview[] = []
    const allNames: string[] = []
    const batchIds = new Set(sets.map((s) => s.sys_id))
    const findings: string[] = []

    for (const us of sets) {
        const { entries, truncated } = entriesFor(ctx, us, limit)
        const setFindings: string[] = []
        if (!entries.length) setFindings.push('Empty: no customer updates captured.')
        const wrongScope = entries.filter((e) => e.application !== us.application)
        if (wrongScope.length) {
            setFindings.push(
                `${wrongScope.length} update(s) belong to another application than the update set (${[...new Set(wrongScope.map((e) => e.application_name || e.application))].join(', ')}): ` +
                    wrongScope
                        .slice(0, 5)
                        .map((e) => e.target_name || e.name)
                        .join(', '),
            )
        }
        const deletes = entries.filter((e) => e.action === 'DELETE')
        if (deletes.length) {
            setFindings.push(
                `${deletes.length} DELETE update(s); confirm they are intended: ${deletes
                    .slice(0, 5)
                    .map((e) => e.target_name || e.name)
                    .join(', ')}`,
            )
        }
        // Everyone writes as the agent account, so several authors here means changes made outside MCP.
        const others = [...new Set(entries.map((e) => e.updated_by))]
        if (others.length > 1) setFindings.push(`Updates by several accounts: ${others.join(', ')}.`)
        if (us.state !== UPDATE_SET_STATE.inProgress) setFindings.push(`State is ${us.state}.`)

        const by_type: Record<string, number> = {}
        for (const e of entries) by_type[e.type || 'unknown'] = (by_type[e.type || 'unknown'] ?? 0) + 1
        allNames.push(...entries.map((e) => e.name))
        reviews.push({
            update_set: brief(us),
            count: entries.length,
            truncated,
            by_type,
            entries: entries.slice(0, 100).map((e) => ({ type: e.type, target_name: e.target_name || e.name, action: e.action, updated_by: e.updated_by })),
            findings: setFindings,
        })
    }

    // Collisions: the same record captured in another in-progress update set outside this batch.
    const names = [...new Set(allNames)].slice(0, 100)
    if (names.length) {
        try {
            const rows: Row[] = ctx.sn(`/api/now/table/${UPDATE_XML_TABLE}`, {
                params: {
                    sysparm_query: `nameIN${names.join(',')}^update_set.state=${UPDATE_SET_STATE.inProgress}`,
                    sysparm_fields: 'name,target_name,update_set,update_set.name',
                    sysparm_limit: 200,
                },
            })
            const outside = rows.filter((r) => !batchIds.has(str(r.update_set)))
            for (const r of outside.slice(0, 20)) {
                findings.push(
                    `Collision: ${str(r.target_name) || str(r.name)} is also in in-progress update set "${str(r['update_set.name'])}". Coordinate before moving.`,
                )
            }
        } catch {
            findings.push('Could not check other in-progress update sets for collisions.')
        }
    }
    return { sets: reviews, findings }
}

export const registerDevReviewUpdateSet: RegisterTool = (ctx) => {
    const { tool, policy } = ctx
    tool(
        'sn_dev_review_update_set',
        {
            title: 'Review an update set',
            description:
                'Review what an update set (and, for a batch, every child) captured before handing it over: updates by type, the ' +
                'records changed, and findings such as empty sets, updates from another application scope, DELETEs, several authors and ' +
                'collisions with other in-progress update sets. Identify it by sys_id or review every update set named after a story.',
            inputSchema: obj({
                update_set_sys_id: sysId,
                story: storyRef.story,
                include_children: bool({ default: true }),
                limit: int({ minimum: 1, maximum: 500, default: 200, description: 'Most updates to read per update set' }),
            }),
            annotations: READ,
        },
        ({ update_set_sys_id, story, include_children, limit }: { update_set_sys_id?: string; story?: string; include_children: boolean; limit: number }) => {
            policy.assertRead(UPDATE_SET_TABLE)
            policy.assertRead(UPDATE_XML_TABLE)
            if (Boolean(update_set_sys_id) === Boolean(story)) throw inputError('Pass exactly one of update_set_sys_id or story.')
            let sets: UpdateSet[]
            if (update_set_sys_id) {
                const root = getUpdateSet(ctx, update_set_sys_id)
                sets = include_children ? batchTree(ctx, root) : [root]
            } else {
                sets = queryUpdateSets(ctx, `nameLIKE${story}^state!=${UPDATE_SET_STATE.ignore}^ORDERBYsys_created_on`, 20)
                if (!sets.length) throw inputError(`No update sets are named after ${story}.`)
            }
            return reviewSets(ctx, sets, limit)
        },
    )
}

export const registerDevCompleteUpdateSet: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_complete_update_set',
        {
            title: 'Complete an update set or batch',
            description:
                'Mark an update set Complete so it can be retrieved by the next instance. For a batch, pass the base (top) parent: it ' +
                'and every child are completed together. Refuses a child of a batch, Default sets, and (unless allow_empty) empty sets, ' +
                'and returns the review findings. Completing is hard to undo, so show the user the review and get their confirmation first.',
            inputSchema: obj(
                {
                    update_set_sys_id: sysId,
                    allow_empty: bool({ default: false, description: 'Allow completing sets that captured nothing (e.g. a batch parent)' }),
                },
                ['update_set_sys_id'],
            ),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
        },
        ({ update_set_sys_id, allow_empty }: { update_set_sys_id: string; allow_empty: boolean }, call) => {
            policy.assertRead(UPDATE_SET_TABLE)
            policy.assertRead(UPDATE_XML_TABLE)
            const root = getUpdateSet(ctx, update_set_sys_id)
            if (root.is_default) throw inputError('Default update sets are never completed.')
            if (root.parent) {
                const base = batchBase(ctx, root)
                throw inputError(
                    `"${root.name}" is a child in the batch "${base.name}" (${base.sys_id}). Complete the batch base instead so the whole batch moves together.`,
                )
            }
            const tree = batchTree(ctx, root)
            const review = reviewSets(ctx, tree, 500)
            // A batch parent usually captures nothing itself; only its children must have content.
            const emptyWork = review.sets.filter((r, i) => r.count === 0 && !(i === 0 && tree.length > 1))
            if (emptyWork.length && !allow_empty) {
                throw inputError(
                    `Not completed: ${emptyWork.map((r) => `"${r.update_set.name}"`).join(', ')} captured nothing. Remove them from the batch or pass allow_empty.`,
                )
            }

            const toComplete = tree.filter((u) => u.state === UPDATE_SET_STATE.inProgress)
            call.audit({ sys_id: root.sys_id, fields: ['state'] })
            for (const u of toComplete) {
                // Completing the base completes its children on most releases; re-read so each is only patched if still open.
                const fresh = u === root ? u : getUpdateSet(ctx, u.sys_id)
                if (fresh.state !== UPDATE_SET_STATE.inProgress) continue
                sn(`/api/now/table/${UPDATE_SET_TABLE}/${u.sys_id}`, {
                    method: 'PATCH',
                    body: { state: UPDATE_SET_STATE.complete },
                    params: { sysparm_fields: 'sys_id' },
                })
            }
            return {
                completed: toComplete.map((u) => ({ sys_id: u.sys_id, name: u.name })),
                review,
                note: 'If one of these was the current update set, switch to another in-progress update set before making more changes.',
            }
        },
    )
}
