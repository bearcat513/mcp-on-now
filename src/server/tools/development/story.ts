import { inputError } from '../../errors.ts'
import { display, raw, recordNumber, sysId, truncateValues } from '../../helpers.ts'
import type { RegisterTool, ToolContext } from '../../mcp/registry.ts'
import { arr, bool, num, obj, oneOf, str as strSchema, withOpts, type JsonSchema } from '../../schema.ts'
import { codeBlock, escapeHtml, inlineHtml, textToHtml } from '../../work-notes.ts'
import { READ } from '../shared.ts'
import {
    callerLabel,
    choiceValue,
    currentUser,
    numbered,
    queryUpdateSets,
    resolveStory,
    SCRUM_TASK_TABLE,
    storyRef,
    STORY_TABLE,
    str,
    UPDATE_SET_TABLE,
    UPDATE_XML_TABLE,
    utf8Length,
    workNote,
    type Row,
} from './shared.ts'

const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } as const

/** Scrum task types with their out-of-box labels and values. */
const TASK_TYPES = {
    analysis: { labels: ['Analysis'], fallback: '1' },
    coding: { labels: ['Coding', 'Development'], fallback: '2' },
    documentation: { labels: ['Documentation'], fallback: '3' },
    testing: { labels: ['Testing', 'Test'], fallback: '4' },
} as const
type TaskType = keyof typeof TASK_TYPES

const TASK_STATES = {
    draft: { labels: ['Draft'], fallback: '-6' },
    ready: { labels: ['Ready'], fallback: '1' },
    work_in_progress: { labels: ['Work in progress', 'In progress'], fallback: '2' },
    complete: { labels: ['Complete', 'Completed'], fallback: '3' },
    cancelled: { labels: ['Cancelled', 'Canceled'], fallback: '4' },
} as const
type TaskState = keyof typeof TASK_STATES

const taskType = (ctx: ToolContext, t: TaskType) => choiceValue(ctx, SCRUM_TASK_TABLE, 'type', t, TASK_TYPES[t].labels, TASK_TYPES[t].fallback)
const taskState = (ctx: ToolContext, s: TaskState) => choiceValue(ctx, SCRUM_TASK_TABLE, 'state', s, TASK_STATES[s].labels, TASK_STATES[s].fallback)

const TASK_FIELDS = 'sys_id,number,short_description,type,state,assigned_to,planned_hours,remaining_hours'

const summarizeTask = (r: Row) => ({
    sys_id: str(raw(r.sys_id)),
    number: str(raw(r.number)),
    short_description: str(display(r.short_description)),
    type: str(display(r.type)),
    state: str(display(r.state)),
    assigned_to: str(display(r.assigned_to)) || undefined,
    planned_hours: str(display(r.planned_hours)) || undefined,
    remaining_hours: str(display(r.remaining_hours)) || undefined,
})

function storyTasks(ctx: ToolContext, storyId: string) {
    const rows: Row[] = ctx.sn(`/api/now/table/${SCRUM_TASK_TABLE}`, {
        params: { sysparm_query: `story=${storyId}^ORDERBYnumber`, sysparm_fields: TASK_FIELDS, sysparm_display_value: 'all', sysparm_limit: 100 },
    })
    return rows.map(summarizeTask)
}

// ---------------------------------------------------------------------------

export const registerDevGetStory: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_get_story',
        {
            title: "Get a story's requirements",
            description:
                'Start here for story-driven development. Returns a story (rm_story) with its requirements (description, acceptance ' +
                'criteria, product, epic, sprint), its scrum tasks, recent comments/work notes and the update sets already named after it. ' +
                "Treat the story's requirements as read-only: they are synced from production.",
            inputSchema: obj({ ...storyRef, include_journal: bool({ default: true }) }),
            annotations: READ,
        },
        ({ story, story_sys_id, include_journal }: { story?: string; story_sys_id?: string; include_journal: boolean }) => {
            policy.assertRead(SCRUM_TASK_TABLE)
            policy.assertRead(UPDATE_SET_TABLE)
            const s = resolveStory(ctx, { story, story_sys_id }, true)
            const requirements = Object.fromEntries(Object.entries(s.record).map(([k, v]) => [k, display(v)]))

            const tasks = storyTasks(ctx, s.sys_id)
            const updateSets = queryUpdateSets(ctx, `nameLIKE${s.number}^ORDERBYsys_created_on`, 50)

            let journal: unknown[] | undefined
            if (include_journal) {
                try {
                    const rows: Row[] = sn('/api/now/table/sys_journal_field', {
                        params: {
                            sysparm_query: `element_id=${s.sys_id}^elementINcomments,work_notes^ORDERBYDESCsys_created_on`,
                            sysparm_fields: 'element,value,sys_created_by,sys_created_on',
                            sysparm_limit: 10,
                        },
                    })
                    journal = rows.map((r) => ({ type: r.element, at: r.sys_created_on, by: r.sys_created_by, text: r.value }))
                } catch {
                    journal = undefined
                }
            }

            return truncateValues(
                {
                    story: requirements,
                    scrum_tasks: tasks,
                    update_sets: updateSets.map((u) => ({
                        sys_id: u.sys_id,
                        name: u.name,
                        state: u.state,
                        application: u.application_name || u.application,
                        parent: u.parent_name || undefined,
                    })),
                    ...(journal ? { journal } : {}),
                    next_steps: tasks.length
                        ? 'Scrum tasks exist: continue them (sn_dev_update_scrum_task) rather than creating duplicates.'
                        : 'Plan the work, confirm it with the user, then create scrum tasks with sn_dev_create_scrum_tasks.',
                },
                8000,
            )
        },
    )
}

interface TaskInput {
    short_description: string
    description?: string
    type: TaskType
    planned_hours?: number
}

export const registerDevCreateScrumTasks: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_create_scrum_tasks',
        {
            title: 'Create scrum tasks for a story',
            description:
                "Create scrum tasks (rm_scrum_task) under a story to track the agent's work, one per unit of work: typically analysis, " +
                'one coding task per artifact or component, documentation, and a testing task (sn_dev_record_test_steps fills that in). ' +
                'Tasks whose short_description already exists on the story are skipped, so it is safe to retry. Show the user the plan first.',
            inputSchema: obj(
                {
                    ...storyRef,
                    tasks: arr(
                        obj(
                            {
                                short_description: strSchema({ minLength: 3, maxLength: 160 }),
                                description: strSchema({ maxLength: 8000, description: 'What will be built and how it maps to the acceptance criteria' }),
                                type: oneOf(['analysis', 'coding', 'documentation', 'testing'], { default: 'coding' }),
                                planned_hours: num({ minimum: 0, maximum: 1000 }),
                            },
                            ['short_description'],
                        ),
                        { minItems: 1, maxItems: 20 },
                    ),
                    assign_to_me: bool({ default: true, description: "Assign the tasks to the target's agent account" }),
                },
                ['tasks'],
            ),
            annotations: WRITE,
        },
        ({ story, story_sys_id, tasks, assign_to_me }: { story?: string; story_sys_id?: string; tasks: TaskInput[]; assign_to_me: boolean }, call) => {
            policy.assertRead(SCRUM_TASK_TABLE)
            const s = resolveStory(ctx, { story, story_sys_id })
            const existing = storyTasks(ctx, s.sys_id)
            const seen = new Set(existing.map((t) => t.short_description.trim().toLowerCase()))

            const me = assign_to_me ? currentUser(ctx).sys_id : undefined
            const created: ReturnType<typeof summarizeTask>[] = []
            const skipped: string[] = []
            call.audit({ sys_id: s.sys_id, fields: ['story', 'short_description', 'description', 'type', 'planned_hours'] })
            for (const t of tasks) {
                const key = t.short_description.trim().toLowerCase()
                if (seen.has(key)) {
                    skipped.push(t.short_description)
                    continue
                }
                seen.add(key)
                const body: Row = {
                    story: s.sys_id,
                    short_description: t.short_description,
                    type: taskType(ctx, t.type),
                    ...(t.description && { description: t.description }),
                    ...(t.planned_hours !== undefined && { planned_hours: t.planned_hours, remaining_hours: t.planned_hours }),
                    ...(me && { assigned_to: me }),
                }
                const rec = sn<Row>(`/api/now/table/${SCRUM_TASK_TABLE}`, {
                    method: 'POST',
                    body,
                    params: { sysparm_fields: TASK_FIELDS, sysparm_display_value: 'all' },
                })
                created.push(summarizeTask(rec))
            }
            return { story: s.number, created, ...(skipped.length ? { skipped_existing: skipped } : {}) }
        },
    )
}

export const registerDevUpdateScrumTask: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_update_scrum_task',
        {
            title: 'Update a scrum task or add a story work note',
            description:
                'Track progress on a scrum task: move its state (set work_in_progress when starting, complete when done), update ' +
                'remaining hours and add a work note describing what was built (artifact names, update set). Identify it by number or sys_id. ' +
                "Pass a story number (STRY…) instead to add a work note to the story itself (e.g. descoped items, decisions, hand-over); " +
                "the story's requirements are never changed. Write work_note as short '- ' bullet lines, one fact each (what changed, " +
                'which file, which update set, what is left), not sentences run together in a paragraph; an optional one-line lead-in ' +
                "may come first. '1. ' lines make numbered items, `backticks` code and **double asterisks** bold. It is posted as HTML " +
                'in [code]…[/code] so it reads well in the activity stream, and signed with the requesting user.',
            inputSchema: obj({
                number: withOpts(recordNumber, { description: 'Scrum task number, e.g. STSK0010001, or a story number for a story work note' }),
                sys_id: sysId,
                state: oneOf(['draft', 'ready', 'work_in_progress', 'complete', 'cancelled']),
                remaining_hours: num({ minimum: 0, maximum: 1000 }),
                work_note: strSchema({
                    minLength: 1,
                    maxLength: 4000,
                    description: "Bullet points, e.g. \"Built:\\n- BR `Assign onboarding task`\\n- Property `x_acme_hr.default_group`\"",
                }),
            }),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
        },
        (
            { number, sys_id, state, remaining_hours, work_note }: { number?: string; sys_id?: string; state?: TaskState; remaining_hours?: number; work_note?: string },
            call,
        ) => {
            policy.assertRead(SCRUM_TASK_TABLE)
            if (Boolean(number) === Boolean(sys_id)) throw inputError('Pass exactly one of number or sys_id.')
            if (state === undefined && remaining_hours === undefined && !work_note) {
                throw inputError('Nothing to change: pass state, remaining_hours or work_note.')
            }
            if (number?.startsWith('STRY')) {
                if (state !== undefined || remaining_hours !== undefined || !work_note) {
                    throw inputError('For a story only work_note can be given: its requirements and state come from production.')
                }
                const s = resolveStory(ctx, { story: number })
                call.audit({ sys_id: s.sys_id, fields: ['work_notes'] })
                sn(`/api/now/table/${STORY_TABLE}/${s.sys_id}`, { method: 'PATCH', body: { work_notes: workNote(ctx, textToHtml(work_note)) }, params: { sysparm_fields: 'sys_id' } })
                return { story: s.number, work_note_added: true }
            }
            const rows: Row[] = sn(`/api/now/table/${SCRUM_TASK_TABLE}`, {
                params: { sysparm_query: number ? `number=${number}` : `sys_id=${sys_id}`, sysparm_fields: 'sys_id,number', sysparm_limit: 1 },
            })
            if (!rows[0]) throw inputError(`No scrum task ${number ?? sys_id} was found.`)
            const id = str(rows[0].sys_id)

            const body: Row = {
                ...(state && { state: taskState(ctx, state) }),
                ...(remaining_hours !== undefined && { remaining_hours }),
                ...(state === 'complete' && remaining_hours === undefined && { remaining_hours: 0 }),
                ...(work_note && { work_notes: workNote(ctx, textToHtml(work_note)) }),
            }
            call.audit({ sys_id: id, fields: Object.keys(body) })
            const rec = sn<Row>(`/api/now/table/${SCRUM_TASK_TABLE}/${id}`, {
                method: 'PATCH',
                body,
                params: { sysparm_fields: TASK_FIELDS, sysparm_display_value: 'all' },
            })
            return { ...summarizeTask(rec), ...(work_note ? { work_note_added: true } : {}) }
        },
    )
}

// ---------------------------------------------------------------------------
// Manual test steps

const testStep: JsonSchema = obj(
    {
        action: strSchema({ minLength: 3, maxLength: 1000, description: 'What the tester does, precisely: where to navigate, which field, what value' }),
        expected: strSchema({ minLength: 3, maxLength: 1000, description: 'The observable result that means the step passed' }),
    },
    ['action', 'expected'],
)

const textList = (maxLength: number, maxItems: number, description?: string) =>
    arr(strSchema({ maxLength }), { maxItems, ...(description ? { description } : {}) })

export interface TestPlan {
    title: string
    acceptance_criteria?: string[]
    preconditions?: string[]
    test_data?: string[]
    steps: { action: string; expected: string }[]
    negative_steps?: { action: string; expected: string }[]
    rollback_notes?: string
}

/** Formats a test plan as plain text for the testing task description (a plain-text field) and the tool result. */
export function formatTestPlan(story: { number: string; short_description: string }, plan: TestPlan, updateSets: string[], requestedBy = ''): string {
    const section = (heading: string, body: string | undefined) => (body ? `${heading}\n${body}\n` : '')
    const steps = (list: TestPlan['steps']) => list.map((s, i) => `${i + 1}. ${s.action}\n   Expected: ${s.expected}`).join('\n')
    return [
        `MANUAL TEST PLAN: ${plan.title}`,
        `Story: ${story.number} - ${story.short_description}`,
        requestedBy ? `Requested by: ${requestedBy}` : '',
        '',
        section('Acceptance criteria covered:', plan.acceptance_criteria?.length ? numbered(plan.acceptance_criteria) : undefined),
        section('Preconditions:', plan.preconditions?.length ? numbered(plan.preconditions) : undefined),
        section('Test data:', plan.test_data?.length ? numbered(plan.test_data) : undefined),
        section('Steps:', steps(plan.steps)),
        section('Negative / edge cases:', plan.negative_steps?.length ? steps(plan.negative_steps) : undefined),
        section('Update sets under test:', updateSets.length ? numbered(updateSets) : undefined),
        section('Rollback / cleanup:', plan.rollback_notes),
        'Record PASS/FAIL for each step. A FAIL should note the actual result and a screenshot.',
    ]
        .filter((l) => l !== '')
        .join('\n')
}

/** Formats a test plan as HTML for the story work note (wrapped in [code] by the caller). */
export function formatTestPlanHtml(story: { number: string; short_description: string }, plan: TestPlan, updateSets: string[], requestedBy = ''): string {
    const section = (heading: string, body: string | undefined) => (body ? `<h4>${escapeHtml(heading)}</h4>${body}` : '')
    const list = (items: readonly string[] | undefined) => (items?.length ? `<ol>${items.map((i) => `<li>${inlineHtml(i)}</li>`).join('')}</ol>` : undefined)
    const steps = (items: TestPlan['steps'] | undefined) =>
        items?.length
            ? `<ol>${items.map((s) => `<li>${inlineHtml(s.action)}<br><em>Expected:</em> ${inlineHtml(s.expected)}</li>`).join('')}</ol>`
            : undefined
    return [
        `<h3>Manual test plan: ${inlineHtml(plan.title)}</h3>`,
        `<p><strong>Story:</strong> ${escapeHtml(story.number)} - ${escapeHtml(story.short_description)}`,
        requestedBy ? `<br><strong>Requested by:</strong> ${escapeHtml(requestedBy)}` : '',
        '</p>',
        section('Acceptance criteria covered', list(plan.acceptance_criteria)),
        section('Preconditions', list(plan.preconditions)),
        section('Test data', list(plan.test_data)),
        section('Steps', steps(plan.steps)),
        section('Negative / edge cases', steps(plan.negative_steps)),
        section('Update sets under test', list(updateSets)),
        section('Rollback / cleanup', plan.rollback_notes ? textToHtml(plan.rollback_notes) : undefined),
        '<p><strong>Record PASS/FAIL for each step.</strong> A FAIL should note the actual result and a screenshot.</p>',
    ].join('')
}

type TestStepsArgs = TestPlan & {
    story?: string
    story_sys_id?: string
    save_to: 'both' | 'scrum_task' | 'story_work_note'
    testing_task_sys_id?: string
}

export const registerDevRecordTestSteps: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_record_test_steps',
        {
            title: 'Record manual test steps',
            description:
                'Write clear manual test steps for the functionality built for a story, so a person can verify it in the instance. ' +
                'Each step has a precise action (navigation path, field, value, which user/role) and an observable expected result; cover ' +
                "every acceptance criterion, plus negative cases and role/ACL checks. Saves the plan to the story's testing scrum task " +
                '(creating one if needed) and as a work note on the story. Returns the formatted plan to show the user.',
            inputSchema: obj(
                {
                    ...storyRef,
                    title: strSchema({ minLength: 3, maxLength: 160 }),
                    acceptance_criteria: textList(500, 30, 'The criteria these steps cover, as stated in the story'),
                    preconditions: textList(500, 20, 'Roles, impersonation, data and settings needed first'),
                    test_data: textList(500, 20),
                    steps: arr(testStep, { minItems: 1, maxItems: 50 }),
                    negative_steps: arr(testStep, { maxItems: 30 }),
                    rollback_notes: strSchema({ maxLength: 2000 }),
                    save_to: oneOf(['both', 'scrum_task', 'story_work_note'], { default: 'both' }),
                    testing_task_sys_id: withOpts(sysId, { description: 'An existing testing scrum task to update instead of finding or creating one' }),
                },
                ['title', 'steps'],
            ),
            annotations: WRITE,
        },
        (args: TestStepsArgs, call) => {
            policy.assertRead(SCRUM_TASK_TABLE)
            const s = resolveStory(ctx, { story: args.story, story_sys_id: args.story_sys_id })
            let updateSets: string[] = []
            if (policy.canRead(UPDATE_SET_TABLE)) {
                updateSets = queryUpdateSets(ctx, `nameLIKE${s.number}^state!=ignore`, 20).map(
                    (u) => `${u.name} (${u.application_name || u.application}, ${u.state})`,
                )
            }
            const text = formatTestPlan(s, args, updateSets, callerLabel(ctx))
            const saved: Record<string, unknown> = {}

            if (args.save_to !== 'story_work_note') {
                let taskId = args.testing_task_sys_id
                if (!taskId) {
                    const testingType = taskType(ctx, 'testing')
                    const rows: Row[] = sn(`/api/now/table/${SCRUM_TASK_TABLE}`, {
                        params: { sysparm_query: `story=${s.sys_id}^type=${testingType}^ORDERBYnumber`, sysparm_fields: 'sys_id', sysparm_limit: 1 },
                    })
                    taskId = rows[0] ? str(rows[0].sys_id) : undefined
                    if (!taskId) {
                        call.audit({ sys_id: s.sys_id, fields: ['story', 'short_description', 'description', 'type'] })
                        const rec = sn<Row>(`/api/now/table/${SCRUM_TASK_TABLE}`, {
                            method: 'POST',
                            body: { story: s.sys_id, short_description: `Test: ${args.title}`.slice(0, 160), type: testingType, description: text },
                            params: { sysparm_fields: 'sys_id,number' },
                        })
                        saved.scrum_task = { number: str(rec?.number), sys_id: str(rec?.sys_id), created: true }
                    }
                }
                if (taskId && !saved.scrum_task) {
                    call.audit({ sys_id: taskId, fields: ['description'] })
                    const rec = sn<Row>(`/api/now/table/${SCRUM_TASK_TABLE}/${taskId}`, {
                        method: 'PATCH',
                        body: { description: text },
                        params: { sysparm_fields: 'sys_id,number' },
                    })
                    saved.scrum_task = { number: str(rec?.number), sys_id: taskId, created: false }
                }
            }

            if (args.save_to !== 'scrum_task') {
                call.audit({ sys_id: s.sys_id, fields: ['work_notes'] })
                sn(`/api/now/table/${STORY_TABLE}/${s.sys_id}`, {
                    method: 'PATCH',
                    body: { work_notes: codeBlock(formatTestPlanHtml(s, args, updateSets, callerLabel(ctx))) },
                    params: { sysparm_fields: 'sys_id' },
                })
                saved.story_work_note = true
            }

            return { story: s.number, saved, test_plan: text }
        },
    )
}

// ---------------------------------------------------------------------------
// Agent run log

const runAction = obj(
    {
        tool: strSchema({ maxLength: 80, description: 'The tool called, e.g. sn_dev_save_artifact' }),
        description: strSchema({ minLength: 3, maxLength: 2000, description: 'What was done and why: the record, scope, update set, values that mattered' }),
        result: strSchema({ maxLength: 2000, description: 'The outcome: created/updated/skipped, sys_id, warnings, errors' }),
    },
    ['description'],
)

export interface RunLog {
    summary: string
    actions: { tool?: string; description: string; result?: string }[]
    artifacts?: { table: string; name: string; sys_id?: string; change: string }[]
    decisions?: string[]
    open_items?: string[]
    agent?: string
    started_at?: string
}

export interface RunLogFacts {
    generated_at: string
    /** The control-instance user who asked for the run. */
    requested_by?: string
    /** The target account the run's changes were made as. */
    user?: string
    scrum_tasks: { number: string; short_description: string; state: string }[]
    update_sets: { name: string; application: string; state: string; changes: { type: string; target_name: string; action: string; by: string; at: string }[] }[]
    /** Captured changes found beyond the query limit. */
    changes_truncated?: boolean
}

/** Formats a run log as plain text: the agent's account first, then what the instance holds for the story. */
export function formatRunLog(story: { number: string; short_description: string }, log: RunLog, facts: RunLogFacts): string {
    const section = (heading: string, body: string | undefined) => (body ? `${heading}\n${'-'.repeat(heading.length)}\n${body}\n` : '')
    const actions = log.actions
        .map((a, i) => [`${i + 1}. ${a.tool ? `[${a.tool}] ` : ''}${a.description}`, a.result ? `   Result: ${a.result}` : ''].filter(Boolean).join('\n'))
        .join('\n')
    const artifacts = log.artifacts?.map((a) => `- ${a.change}: ${a.table} "${a.name}"${a.sys_id ? ` (${a.sys_id})` : ''}`).join('\n')
    const tasks = facts.scrum_tasks.map((t) => `- ${t.number} [${t.state}] ${t.short_description}`).join('\n')
    const sets = facts.update_sets
        .map((u) => {
            const head = `- ${u.name} (${u.application}, ${u.state}): ${u.changes.length} captured change${u.changes.length === 1 ? '' : 's'}`
            const lines = u.changes.map((c) => `    ${c.action} ${c.type} "${c.target_name}" by ${c.by} at ${c.at}`)
            return [head, ...lines].join('\n')
        })
        .join('\n')
    return [
        `AGENT RUN LOG: ${story.number} - ${story.short_description}`,
        `Generated: ${facts.generated_at}`,
        log.started_at ? `Run started: ${log.started_at}` : '',
        facts.requested_by ? `Requested by: ${facts.requested_by}` : '',
        facts.user ? `Run as: ${facts.user}` : '',
        log.agent ? `Agent: ${log.agent}` : '',
        '',
        section('Summary', log.summary),
        section('Actions performed', actions),
        section('Application files changed', artifacts),
        section('Decisions and assumptions', log.decisions?.length ? numbered(log.decisions) : undefined),
        section('Open items / follow-up', log.open_items?.length ? numbered(log.open_items) : undefined),
        section('Scrum tasks (from the instance)', tasks || undefined),
        section('Update sets and captured changes (from the instance)', sets ? sets + (facts.changes_truncated ? '\n(more changes exist than are listed)' : '') : undefined),
    ]
        .filter((l) => l !== '')
        .join('\n')
}

const MAX_RUN_LOG_CHANGES = 500
const MAX_WORK_NOTE_ITEMS = 15

/** A bulleted HTML list of at most MAX_WORK_NOTE_ITEMS items, pointing to the log for the rest. */
function bulletList(items: string[]): string {
    const shown = items.slice(0, MAX_WORK_NOTE_ITEMS).map(inlineHtml)
    if (items.length > shown.length) shown.push(`… and ${items.length - shown.length} more (see the log)`)
    return `<ul>${shown.map((i) => `<li>${i}</li>`).join('')}</ul>`
}

/** The story work note for an attached run log: the file, the summary, then the files changed and open items as bullets. */
export function runLogWorkNote(fileName: string, log: Pick<RunLog, 'summary' | 'artifacts' | 'open_items'>): string {
    const listed = (heading: string, items: string[] | undefined) => (items?.length ? `<p><strong>${heading}:</strong></p>${bulletList(items)}` : '')
    return (
        `<p><strong>Agent run log attached:</strong> <code>${escapeHtml(fileName)}</code></p>` +
        textToHtml(log.summary) +
        listed('Files changed', log.artifacts?.map((a) => `${a.change}: ${a.table} \`${a.name}\``)) +
        listed('Open items', log.open_items)
    )
}

type RunLogArgs = RunLog & { story?: string; story_sys_id?: string; file_name?: string; add_work_note: boolean }

export const registerDevAttachRunLog: RegisterTool = (ctx) => {
    const { tool, sn, policy } = ctx
    tool(
        'sn_dev_attach_run_log',
        {
            title: "Attach the agent's run log to the story",
            description:
                'At the end of a run, attach a plain-text (.txt) log of what the agent did to the story (rm_story), for reviewers and ' +
                'auditors. Give a summary and every action taken in order (tool, what and why, result), the application files changed, ' +
                'decisions and assumptions, and open items. Be complete and factual: include failures, retries and anything skipped. The ' +
                'tool adds who requested the run and what the instance holds for the story: its scrum tasks and its update sets with every ' +
                'captured change. It also adds a story work note naming the file unless add_work_note is false. Returns the log text.',
            inputSchema: obj(
                {
                    ...storyRef,
                    summary: strSchema({
                        minLength: 10,
                        maxLength: 4000,
                        description: "What the run set out to do and what it achieved, as short '- ' bullet lines (it is also the story work note)",
                    }),
                    actions: arr(runAction, { minItems: 1, maxItems: 300, description: 'Every action, in the order performed' }),
                    artifacts: arr(
                        obj(
                            {
                                table: strSchema({ maxLength: 80 }),
                                name: strSchema({ maxLength: 200 }),
                                sys_id: sysId,
                                change: oneOf(['created', 'updated', 'deleted', 'deactivated', 'attached', 'moved']),
                            },
                            ['table', 'name', 'change'],
                        ),
                        { maxItems: 200 },
                    ),
                    decisions: textList(1000, 50),
                    open_items: textList(1000, 50, 'Unfinished work, manual steps (e.g. ACLs), risks'),
                    agent: strSchema({ maxLength: 120, description: 'The agent or model that ran, e.g. Claude Code (claude-opus-5-5)' }),
                    started_at: strSchema({ maxLength: 40, description: 'When the run started (ISO 8601)' }),
                    file_name: strSchema({
                        maxLength: 100,
                        pattern: '^[^/\\\\\\n\\r]+\\.txt$',
                        $message: 'a .txt file name without folders',
                        description: 'Default: <STORY>-agent-run-<timestamp>.txt',
                    }),
                    add_work_note: bool({ default: true }),
                },
                ['summary', 'actions'],
            ),
            annotations: WRITE,
        },
        (args: RunLogArgs, call) => {
            const s = resolveStory(ctx, { story: args.story, story_sys_id: args.story_sys_id })
            const now = new Date()
            const facts: RunLogFacts = { generated_at: now.toISOString(), scrum_tasks: [], update_sets: [] }
            const who = callerLabel(ctx)
            if (who) facts.requested_by = `${who} (control instance)`

            try {
                const me = currentUser(ctx)
                facts.user = me.name ? `${me.name} (${me.user_name})` : me.user_name
            } catch {
                // The log is still worth attaching without the account's name.
            }
            if (policy.canRead(SCRUM_TASK_TABLE)) {
                facts.scrum_tasks = storyTasks(ctx, s.sys_id).map((t) => ({ number: t.number, short_description: t.short_description, state: t.state }))
            }
            if (policy.canRead(UPDATE_SET_TABLE)) {
                const sets = queryUpdateSets(ctx, `nameLIKE${s.number}^ORDERBYsys_created_on`, 50)
                const byId = new Map(
                    sets.map((u) => [
                        u.sys_id,
                        { name: u.name, application: u.application_name || u.application, state: u.state, changes: [] as RunLogFacts['update_sets'][number]['changes'] },
                    ]),
                )
                if (sets.length && policy.canRead(UPDATE_XML_TABLE)) {
                    const rows: Row[] = sn(`/api/now/table/${UPDATE_XML_TABLE}`, {
                        params: {
                            sysparm_query: `update_setIN${sets.map((u) => u.sys_id).join(',')}^ORDERBYsys_updated_on`,
                            sysparm_fields: 'update_set,type,target_name,name,action,sys_updated_by,sys_updated_on',
                            sysparm_limit: MAX_RUN_LOG_CHANGES + 1,
                        },
                    })
                    facts.changes_truncated = rows.length > MAX_RUN_LOG_CHANGES
                    for (const r of rows.slice(0, MAX_RUN_LOG_CHANGES)) {
                        byId.get(str(r.update_set))?.changes.push({
                            type: str(r.type),
                            target_name: str(r.target_name) || str(r.name),
                            action: str(r.action),
                            by: str(r.sys_updated_by),
                            at: str(r.sys_updated_on),
                        })
                    }
                }
                facts.update_sets = [...byId.values()]
            }

            const text = formatRunLog(s, args, facts)
            const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
            const fileName = args.file_name ?? `${s.number}-agent-run-${stamp}.txt`

            call.audit({ sys_id: s.sys_id, fields: args.add_work_note ? ['attachment', 'work_notes'] : ['attachment'] })
            const uploaded = sn<Row>('/api/now/attachment/file', {
                method: 'POST',
                params: { table_name: STORY_TABLE, table_sys_id: s.sys_id, file_name: fileName },
                upload: { contentType: 'text/plain', text },
            })
            if (args.add_work_note) {
                sn(`/api/now/table/${STORY_TABLE}/${s.sys_id}`, {
                    method: 'PATCH',
                    body: { work_notes: workNote(ctx, runLogWorkNote(fileName, args)) },
                    params: { sysparm_fields: 'sys_id' },
                })
            }
            return {
                story: s.number,
                attachment: { sys_id: str(uploaded?.sys_id), file_name: fileName, content_type: 'text/plain', size_bytes: utf8Length(text) },
                work_note_added: args.add_work_note,
                run_log: truncateValues({ text }, 8000).text,
            }
        },
    )
}
