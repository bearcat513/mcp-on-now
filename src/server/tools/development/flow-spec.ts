/**
 * The flow spec: a small, stable JSON format for Flow Designer flows (docs/flow_designer_rest.md §4).
 * It is ours, so changes to Flow Designer's own payloads stay inside the release adapters (flow-adapters.ts).
 *
 * Pure: checking a spec needs only a catalog lookup (actions and subflows on the target), so it runs under
 * `bun test` and before anything on the target changes. The output, a ResolvedFlow, is what adapters translate.
 *
 *   {
 *     "name": "Notify manager on P1", "scope": "global", "description": "…", "run_as": "system",
 *     "trigger": { "type": "record_created", "table": "incident", "condition": "priority=1" },
 *     "steps": [
 *       { "id": "s1", "action": "look_up_record", "inputs": { "table": "sys_user_group", "conditions": "sys_id={{trigger.current.assignment_group}}" } },
 *       { "id": "s2", "if": "{{s1.record.manager}} is not empty", "then": [
 *         { "id": "s3", "action": "log", "inputs": { "message": "Manager: {{s1.record.manager}}" } }
 *       ] }
 *     ]
 *   }
 */
import { inputError } from '../../errors.ts'
import { tableName } from '../../helpers.ts'
import { arr, bool, int, obj, oneOf, str, withOpts, type JsonSchema } from '../../schema.ts'

// ---------------------------------------------------------------------------
// Vocabulary

export const TRIGGER_TYPES = [
    'record_created',
    'record_updated',
    'record_created_or_updated',
    'daily',
    'weekly',
    'repeat',
    'inbound_email',
] as const
export type TriggerType = (typeof TRIGGER_TYPES)[number]

const RECORD_TRIGGERS: readonly TriggerType[] = ['record_created', 'record_updated', 'record_created_or_updated']
export const isRecordTrigger = (t: TriggerType) => RECORD_TRIGGERS.includes(t)

/**
 * Data pills each trigger type offers ({{trigger.<output>}}). These are Flow Designer's trigger outputs as the
 * Fluent Flow API names them; a release adapter can override them once its spike has confirmed the names.
 */
export const DEFAULT_TRIGGER_OUTPUTS: Readonly<Record<TriggerType, readonly string[]>> = {
    record_created: ['current', 'table_name', 'run_start_time', 'run_start_date_time'],
    record_updated: ['current', 'previous', 'changed_fields', 'table_name', 'run_start_time', 'run_start_date_time'],
    record_created_or_updated: ['current', 'previous', 'changed_fields', 'table_name', 'run_start_time', 'run_start_date_time'],
    daily: ['run_start_time', 'run_start_date_time'],
    weekly: ['run_start_time', 'run_start_date_time'],
    repeat: ['run_start_time', 'run_start_date_time'],
    inbound_email: ['inbound_email', 'subject', 'body_text', 'from_address', 'user', 'target_record', 'run_start_time'],
}

/** Condition operators, longest first so "is not empty" wins over "is not" and "is". Value = encoded query operator. */
export const CONDITION_OPERATORS: ReadonlyArray<readonly [phrase: string, encoded: string, takesValue: boolean]> = [
    ['is not empty', 'ISNOTEMPTY', false],
    ['is empty', 'ISEMPTY', false],
    ['is not', '!=', true],
    ['is', '=', true],
    ['does not contain', 'NOT LIKE', true],
    ['contains', 'LIKE', true],
    ['starts with', 'STARTSWITH', true],
    ['ends with', 'ENDSWITH', true],
    ['>=', '>=', true],
    ['<=', '<=', true],
    ['!=', '!=', true],
    ['>', '>', true],
    ['<', '<', true],
    ['=', '=', true],
]

export const LIMITS = { steps: 100, depth: 6, inputs: 40, valueLength: 8000, conditionClauses: 10 } as const

// ---------------------------------------------------------------------------
// Input schema (tools/list). Nested step lists are checked by parseSteps, which applies the same rules at every level.

const stepId = str({ pattern: '^[a-z][a-z0-9_]{0,39}$', $message: 'lowercase id, e.g. s1 or lookup_group', description: 'Unique step id, used in data pills: {{<id>.<output>}}' })

export const componentRef = str({
    pattern: '^(?:[a-z][a-z0-9_]{0,60}\\.)?[a-z0-9_]{1,100}$',
    $message: '<scope>.<internal_name> or <internal_name> for global, e.g. look_up_record or sn_hr_core.create_hr_case',
    description: 'Action or subflow from sn_dev_flow_actions: <scope>.<internal_name>, or <internal_name> alone for global',
})

const inputValue: JsonSchema = { anyOf: [{ type: 'string', maxLength: LIMITS.valueLength }, { type: 'number' }, { type: 'boolean' }] }

const inputs: JsonSchema = {
    type: 'object',
    propertyNames: str({ pattern: '^[A-Za-z0-9_]{1,80}$', $message: 'input name from sn_dev_flow_actions' }),
    additionalProperties: inputValue,
    description: 'Input name -> value. Strings may contain data pills, e.g. "{{trigger.current.number}}" or "Hi {{s1.record.name}}"',
}

const nested = (what: string) => arr({ type: 'object' }, { maxItems: LIMITS.steps, description: `${what}: steps, same shape as steps` })

const step = obj(
    {
        id: stepId,
        action: withOpts(componentRef, { description: 'Run this action, e.g. look_up_record, create_record, update_record, log, send_email' }),
        subflow: withOpts(componentRef, { description: 'Or run this subflow' }),
        inputs,
        if: str({ maxLength: 2000, description: 'Or a condition, e.g. "{{s1.record.manager}} is not empty and {{trigger.current.priority}} is 1"' }),
        then: nested('With if'),
        else_if: arr(obj({ id: stepId, if: str({ maxLength: 2000 }), then: nested('Branch') }, ['id', 'if', 'then']), { maxItems: 10 }),
        else: nested('With if'),
        for_each: str({ maxLength: 200, description: 'Or loop over a list pill, e.g. "{{s1.records}}"; the item is {{<id>.item}} inside do' }),
        do: nested('With for_each'),
        end: bool({ description: 'Or true: stop the flow here' }),
        annotation: str({ maxLength: 500, description: 'Optional note shown on the step in Flow Designer' }),
    },
    ['id'],
    { description: 'Exactly one of action, subflow, if, for_each or end' },
)

export const flowSpecSchema = obj(
    {
        name: str({ minLength: 1, maxLength: 100, description: 'Flow name' }),
        scope: str({
            pattern: '^(?:global|[0-9a-f]{32}|[a-z][a-z0-9_]{1,40})$',
            $message: 'scope namespace (e.g. x_acme_hr or global) or sys_id',
            description: 'Application scope the flow belongs to',
        }),
        description: str({ maxLength: 4000 }),
        run_as: oneOf(['system', 'user'], { default: 'system', description: 'system = System user, user = the user who triggered the flow' }),
        trigger: obj(
            {
                type: oneOf(TRIGGER_TYPES),
                table: withOpts(tableName, { description: 'Record triggers: the table' }),
                condition: str({ maxLength: 4000, description: 'Record and email triggers: encoded query, e.g. priority=1^active=true' }),
                time: str({ pattern: '^([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d$', $message: 'HH:MM:SS', description: 'daily / weekly: time of day (instance time zone)' }),
                day_of_week: int({ minimum: 1, maximum: 7, description: 'weekly: 1 = Monday … 7 = Sunday' }),
                interval_minutes: int({ minimum: 1, maximum: 525600, description: 'repeat: minutes between runs' }),
            },
            ['type'],
        ),
        steps: arr(step, { minItems: 1, maxItems: LIMITS.steps }),
    },
    ['name', 'scope', 'trigger', 'steps'],
    { description: 'Flow spec (docs/flow_designer_rest.md §4). Get one to edit with sn_dev_flow_get.' },
)

// ---------------------------------------------------------------------------
// Types

export interface FlowSpecTrigger {
    type: TriggerType
    table?: string
    condition?: string
    time?: string
    day_of_week?: number
    interval_minutes?: number
}

export type InputValue = string | number | boolean

export interface FlowSpecStep {
    id: string
    action?: string
    subflow?: string
    inputs?: Record<string, InputValue>
    if?: string
    then?: FlowSpecStep[]
    else_if?: Array<{ id: string; if: string; then: FlowSpecStep[] }>
    else?: FlowSpecStep[]
    for_each?: string
    do?: FlowSpecStep[]
    end?: boolean
    annotation?: string
}

export interface FlowSpec {
    name: string
    scope: string
    description?: string
    run_as?: 'system' | 'user'
    trigger: FlowSpecTrigger
    steps: FlowSpecStep[]
}

/** A variable (input or output) of an action or subflow, from the target's dictionary. */
export interface ComponentVar {
    name: string
    label: string
    type: string
    mandatory: boolean
    reference?: string
    default_value?: string
}

/** An action or subflow on the target, as sn_dev_flow_actions lists it. */
export interface Component {
    kind: 'action' | 'subflow'
    /** <scope>.<internal_name> */
    ref: string
    sys_id: string
    name: string
    scope: string
    inputs: ComponentVar[]
    outputs: ComponentVar[]
}

export type ComponentLookup = (kind: Component['kind'], ref: string) => Component | undefined

/** A data pill: {{trigger.current.number}} → { root: 'trigger', path: ['current', 'number'] }. */
export interface Pill {
    root: string
    path: string[]
    text: string
}

/** A literal, one pill, or text with pills in it. */
export type ResolvedValue = { kind: 'literal'; value: InputValue } | { kind: 'pill'; pill: Pill } | { kind: 'template'; text: string; pills: Pill[] }

export interface ConditionClause {
    left: Pill
    /** Encoded query operator, e.g. =, ISNOTEMPTY, LIKE. */
    operator: string
    right?: ResolvedValue
}

export interface ResolvedCondition {
    join: 'and' | 'or'
    clauses: ConditionClause[]
    text: string
}

export type ResolvedStep =
    | { kind: 'action' | 'subflow'; id: string; component: Component; inputs: Record<string, ResolvedValue>; annotation?: string }
    | {
          kind: 'if'
          id: string
          condition: ResolvedCondition
          then: ResolvedStep[]
          else_if: Array<{ id: string; condition: ResolvedCondition; then: ResolvedStep[] }>
          else: ResolvedStep[]
          annotation?: string
      }
    | { kind: 'for_each'; id: string; items: Pill; do: ResolvedStep[]; annotation?: string }
    | { kind: 'end'; id: string; annotation?: string }

export interface ResolvedFlow {
    spec: FlowSpec
    steps: ResolvedStep[]
    /** Every step id, in document order. */
    stepIds: string[]
}

// ---------------------------------------------------------------------------
// Pills and conditions

const PILL = /\{\{\s*([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)\s*\}\}/g

export function parsePills(text: string): Pill[] {
    const out: Pill[] = []
    // An exec loop rather than matchAll, which no other server module relies on the instance engine for.
    const re = new RegExp(PILL.source, 'g')
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
        const [root, ...path] = m[1]!.split('.')
        out.push({ root: root!, path, text: m[0] })
    }
    return out
}

/** A string is one pill, text with pills, or a literal. Braces that don't form a pill are refused. */
export function parseValue(value: InputValue): ResolvedValue {
    if (typeof value !== 'string') return { kind: 'literal', value }
    const pills = parsePills(value)
    const rest = value.replace(PILL, '')
    if (rest.includes('{{') || rest.includes('}}')) {
        throw new Error(`"${value.slice(0, 80)}" has {{ or }} that isn't a data pill like {{s1.record}} or {{trigger.current.number}}`)
    }
    if (!pills.length) return { kind: 'literal', value }
    if (pills.length === 1 && value.trim() === pills[0]!.text) return { kind: 'pill', pill: pills[0]! }
    return { kind: 'template', text: value, pills }
}

/**
 * Parses "<pill> <operator> [value]" clauses joined by "and" or by "or" (not both). Values are a pill, a
 * "double-quoted string" (needed when it contains " and " / " or "), or the bare text up to the next and/or.
 */
export function parseCondition(text: string): ResolvedCondition {
    const clauses: ConditionClause[] = []
    const joins = new Set<'and' | 'or'>()
    let rest = text.trim()
    if (!rest) throw new Error('the condition is empty')
    for (;;) {
        const left = /^\{\{\s*([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)\s*\}\}\s*/.exec(rest)
        if (!left) throw new Error(`expected a data pill at "${rest.slice(0, 40)}" (conditions look like "{{s1.record.active}} is true")`)
        const [root, ...path] = left[1]!.split('.')
        rest = rest.slice(left[0].length)
        const op = CONDITION_OPERATORS.find(([phrase]) => {
            const head = rest.slice(0, phrase.length).toLowerCase()
            const after = rest.charAt(phrase.length)
            return head === phrase && (after === '' || /\s/.test(after) || !/[a-z]/i.test(phrase))
        })
        if (!op) {
            throw new Error(`unknown operator at "${rest.slice(0, 30)}"; use one of: ${CONDITION_OPERATORS.map(([p]) => p).join(', ')}`)
        }
        rest = rest.slice(op[0].length).replace(/^\s+/, '')
        let right: ResolvedValue | undefined
        if (op[2]) {
            const quoted = /^"((?:[^"\\]|\\.)*)"/.exec(rest)
            let raw: string
            if (quoted) {
                raw = quoted[1]!.replace(/\\(.)/g, '$1')
                rest = rest.slice(quoted[0].length).replace(/^\s+/, '')
            } else {
                const next = /\s+(and|or)\s+(?=\{\{)/i.exec(rest)
                raw = (next ? rest.slice(0, next.index) : rest).trim()
                rest = (next ? rest.slice(next.index) : '').replace(/^\s+/, '')
            }
            if (raw === '') throw new Error(`"${op[0]}" needs a value`)
            right = parseValue(raw)
        }
        clauses.push({ left: { root: root!, path, text: left[0].trim() }, operator: op[1], ...(right && { right }) })
        if (!rest) break
        const join = /^(and|or)\s+/i.exec(rest)
        if (!join) throw new Error(`expected "and" or "or" at "${rest.slice(0, 30)}"`)
        joins.add(join[1]!.toLowerCase() as 'and' | 'or')
        rest = rest.slice(join[0].length)
    }
    if (joins.size > 1) throw new Error('mixes "and" and "or"; split it into nested if steps')
    if (clauses.length > LIMITS.conditionClauses) throw new Error(`has more than ${LIMITS.conditionClauses} clauses`)
    return { join: joins.has('or') ? 'or' : 'and', clauses, text }
}

// ---------------------------------------------------------------------------
// Checking a spec

const KINDS = ['action', 'subflow', 'if', 'for_each', 'end'] as const
const STEP_KEYS = new Set(['id', 'action', 'subflow', 'inputs', 'if', 'then', 'else_if', 'else', 'for_each', 'do', 'end', 'annotation'])
const KIND_KEYS: Record<(typeof KINDS)[number], readonly string[]> = {
    action: ['inputs'],
    subflow: ['inputs'],
    if: ['then', 'else_if', 'else'],
    for_each: ['do'],
    end: [],
}

/** What a pill can see at a point in the flow: earlier steps (document order) and the loops it is inside. */
interface Scope {
    /** Steps defined before this point, by id. */
    earlier: Map<string, { kind: string; component?: Component }>
    /** for_each steps this point is inside. */
    loops: Set<string>
}

export interface CheckOptions {
    triggerOutputs?: Partial<Record<TriggerType, readonly string[]>>
}

/**
 * Checks a spec against the target's catalog: step shapes, unique ids, actions and subflows that exist, input names,
 * mandatory inputs, and that every data pill points at the trigger or an earlier step's real output. Collects every
 * problem and throws one input error listing them, so the model can fix the spec in one go. Returns the resolved flow.
 */
export function checkFlowSpec(spec: FlowSpec, lookup: ComponentLookup, opts: CheckOptions = {}): ResolvedFlow {
    const problems: string[] = []
    const ids = new Set<string>()
    const order: string[] = []
    let count = 0
    const triggerOutputs = opts.triggerOutputs?.[spec.trigger.type] ?? DEFAULT_TRIGGER_OUTPUTS[spec.trigger.type]

    checkTrigger(spec.trigger, problems)

    const checkPill = (pill: Pill, where: string, scope: Scope) => {
        if (pill.root === 'trigger') {
            const out = pill.path[0]
            if (!out) problems.push(`${where}: ${pill.text} needs a trigger output, e.g. {{trigger.${triggerOutputs[0]}}}`)
            else if (!triggerOutputs.includes(out)) {
                problems.push(`${where}: ${pill.text}: the ${spec.trigger.type} trigger has no output "${out}" (it has ${triggerOutputs.join(', ')})`)
            }
            return
        }
        const ref = scope.earlier.get(pill.root)
        if (!ref) {
            problems.push(`${where}: ${pill.text} refers to "${pill.root}", which is not the trigger or a step before this one`)
            return
        }
        if (ref.kind === 'for_each') {
            if (!scope.loops.has(pill.root)) problems.push(`${where}: ${pill.text}: the item of loop "${pill.root}" is only available inside its do steps`)
            else if (pill.path[0] !== 'item') problems.push(`${where}: ${pill.text}: a loop offers {{${pill.root}.item}}`)
            return
        }
        if (!ref.component) {
            problems.push(`${where}: ${pill.text}: step "${pill.root}" is ${ref.kind === 'if' ? 'a condition' : 'an end step'} and has no outputs`)
            return
        }
        const out = pill.path[0]
        const outputs = ref.component.outputs
        if (!out) {
            problems.push(`${where}: ${pill.text} needs an output of ${ref.component.ref}: ${outputs.map((o) => o.name).join(', ') || 'none'}`)
            return
        }
        const match = outputs.find((o) => o.name === out) ?? outputs.find((o) => o.name.toLowerCase() === out.toLowerCase())
        if (!match) problems.push(`${where}: ${pill.text}: ${ref.component.ref} has no output "${out}" (it has ${outputs.map((o) => o.name).join(', ') || 'none'})`)
        else pill.path[0] = match.name
    }

    const checkValue = (raw: InputValue, where: string, scope: Scope): ResolvedValue | undefined => {
        let value: ResolvedValue
        try {
            value = parseValue(raw)
        } catch (err) {
            problems.push(`${where}: ${(err as Error).message}`)
            return undefined
        }
        if (value.kind === 'pill') checkPill(value.pill, where, scope)
        if (value.kind === 'template') for (const p of value.pills) checkPill(p, where, scope)
        return value
    }

    const checkCondition = (text: string, where: string, scope: Scope): ResolvedCondition | undefined => {
        let cond: ResolvedCondition
        try {
            cond = parseCondition(text)
        } catch (err) {
            problems.push(`${where}: condition ${(err as Error).message}`)
            return undefined
        }
        for (const c of cond.clauses) {
            checkPill(c.left, where, scope)
            if (c.right?.kind === 'pill') checkPill(c.right.pill, where, scope)
            if (c.right?.kind === 'template') for (const p of c.right.pills) checkPill(p, where, scope)
        }
        return cond
    }

    const claimId = (id: unknown, where: string): string | undefined => {
        if (typeof id !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(id)) {
            problems.push(`${where}: id must be a lowercase id like s1`)
            return undefined
        }
        if (id === 'trigger') problems.push(`${where}: "trigger" is reserved for the trigger's data pills`)
        if (ids.has(id)) problems.push(`${where}: step id "${id}" is used twice`)
        ids.add(id)
        order.push(id)
        return id
    }

    const walk = (raw: unknown, path: string, depth: number, scope: Scope): ResolvedStep[] => {
        if (!Array.isArray(raw)) {
            problems.push(`${path}: expected a list of steps`)
            return []
        }
        if (depth > LIMITS.depth) {
            problems.push(`${path}: steps are nested more than ${LIMITS.depth} levels deep`)
            return []
        }
        const out: ResolvedStep[] = []
        raw.forEach((s, i) => {
            const where = `${path}[${i}]`
            if (++count > LIMITS.steps) {
                if (count === LIMITS.steps + 1) problems.push(`the flow has more than ${LIMITS.steps} steps`)
                return
            }
            if (!s || typeof s !== 'object' || Array.isArray(s)) {
                problems.push(`${where}: expected a step object`)
                return
            }
            const st = s as FlowSpecStep & Record<string, unknown>
            const unknownKeys = Object.keys(st).filter((k) => !STEP_KEYS.has(k))
            if (unknownKeys.length) problems.push(`${where}: unknown key(s) ${unknownKeys.join(', ')}`)
            const kinds = KINDS.filter((k) => st[k] !== undefined && st[k] !== false)
            const id = claimId(st.id, where)
            const label = id ? `${where} (${id})` : where
            if (kinds.length !== 1) {
                problems.push(`${label}: needs exactly one of ${KINDS.join(', ')}${kinds.length ? ` (has ${kinds.join(', ')})` : ''}`)
                return
            }
            const kind = kinds[0]!
            const stray = ['inputs', 'then', 'else_if', 'else', 'do'].filter((k) => st[k] !== undefined && !KIND_KEYS[kind].includes(k))
            if (stray.length) problems.push(`${label}: ${stray.join(', ')} can't be used with ${kind}`)
            if (st.annotation !== undefined && typeof st.annotation !== 'string') problems.push(`${label}: annotation must be text`)
            const annotation = typeof st.annotation === 'string' ? { annotation: st.annotation } : {}

            if (kind === 'action' || kind === 'subflow') {
                const ref = st[kind]
                const component = typeof ref === 'string' ? lookup(kind, ref) : undefined
                if (!component) {
                    problems.push(`${label}: no published, active ${kind} "${String(ref)}" on the target; find it with sn_dev_flow_actions`)
                }
                const given = st.inputs ?? {}
                const resolvedInputs: Record<string, ResolvedValue> = {}
                if (typeof given !== 'object' || Array.isArray(given)) problems.push(`${label}: inputs must be an object`)
                else {
                    if (Object.keys(given).length > LIMITS.inputs) problems.push(`${label}: more than ${LIMITS.inputs} inputs`)
                    for (const [name, value] of Object.entries(given)) {
                        const def = component?.inputs.find((v) => v.name === name) ?? component?.inputs.find((v) => v.name.toLowerCase() === name.toLowerCase())
                        if (component && !def) {
                            problems.push(`${label}: ${component.ref} has no input "${name}" (it has ${component.inputs.map((v) => v.name).join(', ') || 'none'})`)
                            continue
                        }
                        const v = checkValue(value, `${label} input ${name}`, scope)
                        if (v) resolvedInputs[def?.name ?? name] = v
                    }
                    for (const def of component?.inputs ?? []) {
                        if (def.mandatory && !(def.name in resolvedInputs) && !def.default_value) {
                            problems.push(`${label}: ${component!.ref} needs input "${def.name}" (${def.label || def.type})`)
                        }
                    }
                }
                if (id) scope.earlier.set(id, { kind, ...(component && { component }) })
                if (component && id) out.push({ kind, id, component, inputs: resolvedInputs, ...annotation })
                return
            }

            if (kind === 'if') {
                const condition = typeof st.if === 'string' ? checkCondition(st.if, label, scope) : (problems.push(`${label}: if must be text`), undefined)
                if (id) scope.earlier.set(id, { kind })
                const then = walk(st.then ?? [], `${label}.then`, depth + 1, scope)
                if (!Array.isArray(st.then) || !st.then.length) problems.push(`${label}: then needs at least one step`)
                const elseIf = (Array.isArray(st.else_if) ? st.else_if : st.else_if === undefined ? [] : (problems.push(`${label}: else_if must be a list`), [])).map(
                    (b, j) => {
                        const bw = `${label}.else_if[${j}]`
                        const bid = claimId(b?.id, bw)
                        const bc = typeof b?.if === 'string' ? checkCondition(b.if, bw, scope) : (problems.push(`${bw}: if must be text`), undefined)
                        if (bid) scope.earlier.set(bid, { kind: 'if' })
                        const bt = walk(b?.then ?? [], `${bw}.then`, depth + 1, scope)
                        return { id: bid ?? '', condition: bc, then: bt }
                    },
                )
                const otherwise = st.else === undefined ? [] : walk(st.else, `${label}.else`, depth + 1, scope)
                if (condition && id && elseIf.every((b) => b.condition && b.id)) {
                    out.push({
                        kind: 'if',
                        id,
                        condition,
                        then,
                        else_if: elseIf.map((b) => ({ id: b.id, condition: b.condition!, then: b.then })),
                        else: otherwise,
                        ...annotation,
                    })
                }
                return
            }

            if (kind === 'for_each') {
                let items: Pill | undefined
                const v = typeof st.for_each === 'string' ? checkValue(st.for_each, `${label} for_each`, scope) : undefined
                if (v?.kind === 'pill') items = v.pill
                else if (v) problems.push(`${label}: for_each must be exactly one data pill, e.g. "{{s1.records}}"`)
                if (id) scope.earlier.set(id, { kind })
                const inner: Scope = { earlier: scope.earlier, loops: new Set([...scope.loops, ...(id ? [id] : [])]) }
                const body = walk(st.do ?? [], `${label}.do`, depth + 1, inner)
                if (!Array.isArray(st.do) || !st.do.length) problems.push(`${label}: do needs at least one step`)
                if (items && id) out.push({ kind: 'for_each', id, items, do: body, ...annotation })
                return
            }

            if (st.end !== true) problems.push(`${label}: end must be true`)
            if (id) {
                scope.earlier.set(id, { kind: 'end' })
                out.push({ kind: 'end', id, ...annotation })
            }
        })
        return out
    }

    const steps = walk(spec.steps, 'steps', 1, { earlier: new Map(), loops: new Set() })
    if (problems.length) {
        const shown = problems.slice(0, 30)
        const more = problems.length > shown.length ? ` (and ${problems.length - shown.length} more)` : ''
        throw inputError(`Nothing was saved. The flow spec has ${problems.length} problem(s)${more}:\n- ${shown.join('\n- ')}`)
    }
    return { spec, steps, stepIds: order }
}

function checkTrigger(t: FlowSpecTrigger, problems: string[]) {
    const allowed: Record<TriggerType, readonly string[]> = {
        record_created: ['table', 'condition'],
        record_updated: ['table', 'condition'],
        record_created_or_updated: ['table', 'condition'],
        daily: ['time'],
        weekly: ['time', 'day_of_week'],
        repeat: ['interval_minutes'],
        inbound_email: ['condition'],
    }
    const extra = (['table', 'condition', 'time', 'day_of_week', 'interval_minutes'] as const).filter(
        (k) => t[k] !== undefined && !allowed[t.type].includes(k),
    )
    if (extra.length) problems.push(`trigger: ${extra.join(', ')} can't be used with ${t.type}`)
    if (isRecordTrigger(t.type) && !t.table) problems.push(`trigger: ${t.type} needs table`)
    if ((t.type === 'daily' || t.type === 'weekly') && !t.time) problems.push(`trigger: ${t.type} needs time (HH:MM:SS)`)
    if (t.type === 'weekly' && !t.day_of_week) problems.push('trigger: weekly needs day_of_week (1 = Monday … 7 = Sunday)')
    if (t.type === 'repeat' && !t.interval_minutes) problems.push('trigger: repeat needs interval_minutes')
}

/** Counts every step, nested ones included (else_if branches count as steps). */
export function countSteps(steps: readonly FlowSpecStep[] | undefined): number {
    let n = 0
    for (const s of steps ?? []) {
        n += 1
        n += countSteps(s.then) + countSteps(s.else) + countSteps(s.do)
        for (const b of s.else_if ?? []) n += 1 + countSteps(b.then)
    }
    return n
}

/** "<scope>.<internal_name>", with global actions written without the scope. */
export function componentRefOf(scope: string, internalName: string): string {
    return !scope || scope === 'global' ? internalName : `${scope}.${internalName}`
}

/** Splits a component ref into scope and internal name; a bare name is global. */
export function splitComponentRef(ref: string): { scope: string; internal_name: string } {
    const dot = ref.indexOf('.')
    return dot < 0 ? { scope: 'global', internal_name: ref } : { scope: ref.slice(0, dot), internal_name: ref.slice(dot + 1) }
}
