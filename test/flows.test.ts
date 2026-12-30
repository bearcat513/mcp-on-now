import { describe, expect, test } from 'bun:test'
import { isInputError } from '../src/server/errors.ts'
import { flowDesignerPath, graphqlLiteral, graphqlQuery, makeFlowDesignerGuard } from '../src/server/policy.ts'
import { validate } from '../src/server/schema.ts'
import { parseRelease } from '../src/server/tools/development/flow-adapters.ts'
import * as brazil from '../src/server/tools/development/flow-adapters/brazil.ts'
import {
    checkFlowSpec,
    countSteps,
    flowSpecSchema,
    parseCondition,
    parseValue,
    splitComponentRef,
    type Component,
    type ComponentLookup,
    type FlowSpec,
} from '../src/server/tools/development/flow-spec.ts'
import { FLOW_STRUCTURE_TABLE } from '../src/server/tools/development/shared.ts'

const v = (name: string, mandatory = false, type = 'string') => ({ name, label: name, type, mandatory })

const CATALOG: Component[] = [
    {
        kind: 'action',
        ref: 'look_up_record',
        sys_id: 'b93f42810b30030085c083eb37673a63',
        name: 'Look Up Record',
        scope: 'global',
        inputs: [v('table', true, 'table_name'), v('conditions', false, 'conditions'), v('sort_column')],
        outputs: [v('Record', false, 'document_id'), v('Table'), v('status')],
    },
    {
        kind: 'action',
        ref: 'look_up_records',
        sys_id: 'd1c56ec50b30030085c083eb37673a50',
        name: 'Look Up Records',
        scope: 'global',
        inputs: [v('table', true), v('conditions')],
        outputs: [v('Records', false, 'records'), v('Count', false, 'integer')],
    },
    { kind: 'action', ref: 'log', sys_id: '0e0ae8c2531003003bf1d9109ec587c8', name: 'Log', scope: 'global', inputs: [v('message', true), v('level')], outputs: [] },
    {
        kind: 'subflow',
        ref: 'sn_hr.notify',
        sys_id: '011c5d579fd11210db9f618dfa0a1ce1',
        name: 'Notify',
        scope: 'sn_hr',
        inputs: [v('user', true, 'reference')],
        outputs: [v('sent', false, 'boolean')],
    },
]

const lookup: ComponentLookup = (kind, ref) => CATALOG.find((c) => c.kind === kind && c.ref === ref)

const SPEC: FlowSpec = {
    name: 'Notify manager on P1',
    scope: 'global',
    run_as: 'system',
    trigger: { type: 'record_created', table: 'incident', condition: 'priority=1' },
    steps: [
        { id: 's1', action: 'look_up_record', inputs: { table: 'sys_user_group', conditions: 'sys_id={{trigger.current.assignment_group}}' } },
        {
            id: 's2',
            if: '{{s1.record.manager}} is not empty',
            then: [{ id: 's3', action: 'log', inputs: { message: 'Manager: {{s1.Record.manager}}' } }],
            else: [{ id: 's4', end: true }],
        },
    ],
}

const problems = (spec: FlowSpec) => {
    try {
        checkFlowSpec(spec, lookup)
    } catch (err) {
        expect(isInputError(err)).toBe(true)
        return (err as Error).message
    }
    throw new Error('expected the spec to be refused')
}

describe('flow spec schema', () => {
    test('accepts the example spec and rejects unknown top-level keys', () => {
        expect(validate(flowSpecSchema, SPEC).errors).toEqual([])
        expect(validate(flowSpecSchema, { ...SPEC, owner: 'me' }).errors.join()).toMatch(/unknown argument "owner"/)
        expect(validate(flowSpecSchema, { ...SPEC, trigger: { type: 'whenever' } }).errors.join()).toMatch(/trigger.type/)
    })
})

describe('checkFlowSpec', () => {
    test('resolves actions, inputs, pills and conditions', () => {
        const flow = checkFlowSpec(structuredClone(SPEC), lookup)
        expect(flow.stepIds).toEqual(['s1', 's2', 's3', 's4'])
        const [s1, s2] = flow.steps
        expect(s1).toMatchObject({ kind: 'action', component: { sys_id: CATALOG[0]!.sys_id } })
        expect(s1!.kind === 'action' && s1!.inputs.conditions).toMatchObject({ kind: 'template', pills: [{ root: 'trigger', path: ['current', 'assignment_group'] }] })
        // Output names are matched case-insensitively and stored as the target spells them.
        expect(s2).toMatchObject({ kind: 'if', condition: { join: 'and', clauses: [{ left: { root: 's1', path: ['Record', 'manager'] }, operator: 'ISNOTEMPTY' }] } })
        expect(countSteps(SPEC.steps)).toBe(4)
    })

    test('reports every problem at once', () => {
        const msg = problems({
            ...SPEC,
            steps: [
                { id: 's1', action: 'look_up_recrd', inputs: {} },
                { id: 's2', action: 'log', inputs: { msg: 'x' } },
                { id: 's2', action: 'look_up_record', inputs: { table: 'incident', conditions: 'sys_id={{s9.Record}}' } },
                { id: 's4', action: 'log', inputs: { message: '{{s3.Record}} {{s2.nothing}}' } },
            ],
        })
        expect(msg).toMatch(/Nothing was saved/)
        expect(msg).toMatch(/no published, active action "look_up_recrd"/)
        expect(msg).toMatch(/log has no input "msg" \(it has message, level\)/)
        expect(msg).toMatch(/log needs input "message"/)
        expect(msg).toMatch(/step id "s2" is used twice/)
        expect(msg).toMatch(/\{\{s9.Record\}\} refers to "s9"/)
        expect(msg).toMatch(/\{\{s3.Record\}\} refers to "s3"/)
        expect(msg).toMatch(/look_up_record has no output "nothing" \(it has Record, Table, status\)/)
    })

    test('pills must point backwards', () => {
        const msg = problems({
            ...SPEC,
            steps: [
                { id: 's1', action: 'log', inputs: { message: '{{s2.Record}}' } },
                { id: 's2', action: 'look_up_record', inputs: { table: 'incident' } },
            ],
        })
        expect(msg).toMatch(/refers to "s2", which is not the trigger or a step before this one/)
    })

    test('trigger pills must name an output of the trigger type', () => {
        expect(problems({ ...SPEC, steps: [{ id: 's1', action: 'log', inputs: { message: '{{trigger.previous}}' } }] })).toMatch(
            /record_created trigger has no output "previous"/,
        )
        const updated = { ...SPEC, trigger: { type: 'record_updated' as const, table: 'incident' }, steps: [{ id: 's1', action: 'log', inputs: { message: '{{trigger.previous.state}}' } }] }
        expect(() => checkFlowSpec(updated, lookup)).not.toThrow()
        expect(() => checkFlowSpec(updated, lookup, { triggerOutputs: { record_updated: ['current'] } })).toThrow(/no output "previous"/)
    })

    test('loop items are only visible inside the loop', () => {
        const spec: FlowSpec = {
            ...SPEC,
            steps: [
                { id: 'find', action: 'look_up_records', inputs: { table: 'incident' } },
                { id: 'each', for_each: '{{find.records}}', do: [{ id: 'note', action: 'log', inputs: { message: '{{each.item.number}}' } }] },
            ],
        }
        expect(() => checkFlowSpec(structuredClone(spec), lookup)).not.toThrow()
        spec.steps.push({ id: 'after', action: 'log', inputs: { message: '{{each.item}}' } })
        expect(problems(spec)).toMatch(/only available inside its do steps/)
    })

    test('step shapes: exactly one kind, no stray keys, non-empty branches', () => {
        const msg = problems({
            ...SPEC,
            steps: [
                { id: 's1', action: 'log', subflow: 'sn_hr.notify' } as never,
                { id: 's2', if: '{{trigger.current.active}} is true', then: [], inputs: {} } as never,
                { id: 's3', end: true, colour: 'red' } as never,
                { id: 'trigger', end: true },
            ],
        })
        expect(msg).toMatch(/needs exactly one of action, subflow, if, for_each, end \(has action, subflow\)/)
        expect(msg).toMatch(/inputs can't be used with if/)
        expect(msg).toMatch(/then needs at least one step/)
        expect(msg).toMatch(/unknown key\(s\) colour/)
        expect(msg).toMatch(/"trigger" is reserved/)
    })

    test('subflows resolve by scoped ref', () => {
        const flow = checkFlowSpec({ ...SPEC, steps: [{ id: 's1', subflow: 'sn_hr.notify', inputs: { user: '{{trigger.current.caller_id}}' } }] }, lookup)
        expect(flow.steps[0]).toMatchObject({ kind: 'subflow', component: { ref: 'sn_hr.notify' } })
        expect(splitComponentRef('look_up_record')).toEqual({ scope: 'global', internal_name: 'look_up_record' })
    })

    test('trigger fields must fit the trigger type', () => {
        expect(problems({ ...SPEC, trigger: { type: 'record_created' } })).toMatch(/record_created needs table/)
        expect(problems({ ...SPEC, trigger: { type: 'daily', table: 'incident' } })).toMatch(/table can't be used with daily.*daily needs time/s)
        expect(problems({ ...SPEC, trigger: { type: 'weekly', time: '08:00:00' } })).toMatch(/weekly needs day_of_week/)
    })

    test('else_if branches are checked like if', () => {
        const msg = problems({
            ...SPEC,
            steps: [
                {
                    id: 's1',
                    if: '{{trigger.current.priority}} is 1',
                    then: [{ id: 's2', end: true }],
                    else_if: [{ id: 's3', if: '{{trigger.current.priority}} bigger 2', then: [{ id: 's4', end: true }] }],
                },
            ],
        })
        expect(msg).toMatch(/else_if\[0\] \(s3\)|else_if\[0\]: condition unknown operator/)
    })
})

describe('conditions and values', () => {
    test('parses operators, quoted values and pills on the right', () => {
        const c = parseCondition('{{trigger.current.state}} is not 7 and {{trigger.current.short_description}} contains "a and b" and {{s1.Record}} is {{trigger.current}}')
        expect(c.join).toBe('and')
        expect(c.clauses.map((x) => x.operator)).toEqual(['!=', 'LIKE', '='])
        expect(c.clauses[1]!.right).toEqual({ kind: 'literal', value: 'a and b' })
        expect(c.clauses[2]!.right).toMatchObject({ kind: 'pill', pill: { root: 'trigger', path: ['current'] } })
        expect(parseCondition('{{a.b}} >= 3 or {{a.c}} is empty').clauses.map((x) => x.operator)).toEqual(['>=', 'ISEMPTY'])
    })

    test('refuses mixed joins, missing values and unknown operators', () => {
        expect(() => parseCondition('{{a.b}} is 1 and {{a.c}} is 2 or {{a.d}} is 3')).toThrow(/mixes "and" and "or"/)
        expect(() => parseCondition('{{a.b}} is')).toThrow(/needs a value/)
        expect(() => parseCondition('{{a.b}} roughly 3')).toThrow(/unknown operator/)
        expect(() => parseCondition('priority is 1')).toThrow(/expected a data pill/)
    })

    test('values: literal, one pill, template; stray braces refused', () => {
        expect(parseValue(3)).toEqual({ kind: 'literal', value: 3 })
        expect(parseValue('{{ s1.Record }}')).toMatchObject({ kind: 'pill', pill: { root: 's1', path: ['Record'] } })
        expect(parseValue('Hi {{s1.Record.name}}')).toMatchObject({ kind: 'template' })
        expect(() => parseValue('{{s1.Record')).toThrow(/isn't a data pill/)
    })
})

describe('Flow Designer path policy', () => {
    const ID = '0123456789abcdef0123456789abcdef'
    const routes = {
        load: { method: 'GET', path: '/api/now/processflow/flow/{sys_id}' },
        publish: { method: 'POST', path: '/api/now/processflow/flow/{sys_id}/publish' },
    } as const

    test('only the adapter routes, and only with flow authoring on', () => {
        const guard = makeFlowDesignerGuard(routes)
        const on = { allowFlowAuthoring: true }
        expect(() => guard(on, 'GET', `/api/now/processflow/flow/${ID}`)).not.toThrow()
        expect(() => guard(on, 'POST', `/api/now/processflow/flow/${ID}`)).toThrow(/not an allowed Flow Designer call/)
        expect(() => guard(on, 'GET', `/api/now/processflow/flow/${ID}/../../table/sys_user`)).toThrow(/not an allowed/)
        expect(() => guard(on, 'GET', '/api/now/processflow/flow/abc')).toThrow(/not an allowed/)
        expect(() => guard({ allowFlowAuthoring: false }, 'GET', `/api/now/processflow/flow/${ID}`)).toThrow(/Flow authoring is off/)
    })

    test('routes must stay under the Flow Designer prefixes and use only {sys_id}', () => {
        expect(() => makeFlowDesignerGuard({ x: { method: 'GET', path: '/api/now/table/sys_hub_flow' } })).toThrow(/outside/)
        expect(() => makeFlowDesignerGuard({ x: { method: 'GET', path: '/api/now/processflow/{name}' } })).toThrow(/only use \{sys_id\}/)
        expect(() => makeFlowDesignerGuard({ x: { method: 'GET', path: '/api/now/processflow/flow?x=1' } })).toThrow(/no query string/)
    })

    test('paths are filled only with sys_ids', () => {
        expect(flowDesignerPath(routes.publish, ID)).toBe(`/api/now/processflow/flow/${ID}/publish`)
        expect(() => flowDesignerPath(routes.publish, '../x')).toThrow(/not a sys_id/)
        expect(() => flowDesignerPath(routes.publish)).toThrow(/not a sys_id/)
    })
})

describe('Flow Designer GraphQL policy', () => {
    const ID = '0123456789abcdef0123456789abcdef'
    const on = { allowFlowAuthoring: true }
    const g = { operation: 'mutation', field: 'flow', arg: 'flowPatch', selection: '{ id actions { updates } }' } as const
    const guard = makeFlowDesignerGuard({ patch: { method: 'POST', path: '/api/now/graphql', graphql: g } })
    const body = (query: string) => ({ variables: {}, query })
    const ok = (arg: unknown) => body(graphqlQuery(g, graphqlLiteral(arg)))

    test('literals: names unquoted, strings JSON-escaped, undefined left out', () => {
        expect(graphqlLiteral({ a: 'x"} } mutation {', b: [1, true, null], c: undefined, d: { e: '' } })).toBe(
            '{a: "x\\"} } mutation {", b: [1, true, null], d: {e: ""}}',
        )
        expect(() => graphqlLiteral({ 'a b': 1 })).toThrow(/not a GraphQL name/)
        expect(() => graphqlLiteral({ a: Number.NaN })).toThrow(/finite/)
        expect(() => graphqlLiteral({ a: () => 1 })).toThrow(/can't write/)
    })

    test('only the route\'s own operation, with one literal argument', () => {
        expect(() => guard(on, 'POST', '/api/now/graphql', ok({ flowId: ID, actions: { update: [{ name: 'a\n"b"' }] } }))).not.toThrow()
        const refused = [
            body(`query { global { snFlowDesigner { flow(flowPatch: {flowId: "${ID}"}) { id actions { updates } } } } }`),
            body(`mutation { global { snFlowDesigner { flow(flowPatch: {flowId: "x"}) { id } other(a: 1) { id actions { updates } } } } }`),
            body(`mutation { global { snFlowDesigner { flow(flowPatch: {a: 1}) { id actions { updates } } } } } mutation { x }`),
            body(`mutation { global { snFlowDesigner { flow(flowPatch: {a: "x"}) { id } } } } mutation { y(flowPatch: {b: 1}) { id actions { updates } } } } }`),
            body(`mutation { global { snFlowDesigner { flow(flowPatch: {a: $v}) { id actions { updates } } } } }`),
            body(`mutation { global { snFlowDesigner { flow(flowPatch: {a: "unclosed}) { id actions { updates } } } } }`),
            body(`mutation { global { snFlowDesigner { flow(flowPatch: ) { id actions { updates } } } } }`),
            { ...ok({ a: 1 }), variables: { v: 1 } },
            { ...ok({ a: 1 }), operationName: 'x' },
            'mutation',
            undefined,
        ]
        for (const b of refused) expect(() => guard(on, 'POST', '/api/now/graphql', b)).toThrow(/not an allowed Flow Designer call/)
        expect(() => guard(on, 'GET', '/api/now/graphql', ok({ a: 1 }))).toThrow(/not an allowed/)
        expect(() => guard({ allowFlowAuthoring: false }, 'POST', '/api/now/graphql', ok({ a: 1 }))).toThrow(/Flow authoring is off/)
    })

    test('graphql only as a graphql route, and routes are checked', () => {
        expect(() => makeFlowDesignerGuard({ x: { method: 'POST', path: '/api/now/graphql' } })).toThrow(/outside/)
        expect(() => makeFlowDesignerGuard({ x: { method: 'POST', path: '/api/now/table/x', graphql: g } })).toThrow(/graphql route is POST/)
        expect(() => makeFlowDesignerGuard({ x: { method: 'POST', path: '/api/now/graphql', graphql: { ...g, selection: '{ id } x(a: 1) { id }' } } })).toThrow(/names and braces/)
        expect(() => makeFlowDesignerGuard({ x: { method: 'POST', path: '/api/now/graphql', graphql: { ...g, selection: '{ id } }' } } })).toThrow(/one balanced/)
        expect(() => makeFlowDesignerGuard({ x: { method: 'POST', path: '/api/now/graphql', graphql: { ...g, selection: '{ id } { other }' } } })).toThrow(/one balanced/)
        expect(() => makeFlowDesignerGuard(brazil.BRAZIL_ROUTES)).not.toThrow()
    })
})

describe('brazil request builders (shapes from the dev295575 capture)', () => {
    const FLOW = 'd81d6c50c3e11f902fd2fdac05013171'
    const param = (o: Record<string, unknown>) => ({
        label: 'L', type: 'string', type_label: 'String', hint: '', help: '', order: 1, mandatory: false, defaultValue: '',
        attributes: { a: '1', b: 'x' }, internal_link: null, defaultDisplayValue: null, placeholder: null, children: [], ...o,
    }) as unknown as brazil.FdParameterDef
    const trigger: brazil.FdTriggerDefinition = {
        id: '798916a0c31322002841b63b12d3ae7c', name: 'Created', type: 'record_create', category: 'Record',
        inputs: [
            param({ id: 'i1', name: 'table', type: 'table_name', mandatory: true }),
            param({ id: 'i2', name: 'condition', type: 'conditions', order: 100 }),
            param({ id: 'i3', name: 'run_on_extended', type: 'choice', defaultValue: 'false', choices: [{ label: 'No', value: 'false', order: 0 }] }),
        ],
        outputs: [param({ id: 'o1', name: 'current', type: 'document_id', internal_link: 'table' })],
    }

    test('trigger insert: defaults, ^EQ condition, parameters copied from the definition', () => {
        const p = brazil.insertTriggerPatch(FLOW, trigger)
        const t = p.triggerInstances.insert[0]!
        expect(t).toMatchObject({ flowSysId: FLOW, name: 'Created', triggerType: 'Record', type: 'record_create', metadata: '{"predicates":[]}' })
        expect(t.inputs.map((i) => i.value)).toEqual([{ value: '' }, brazil.literal('^EQ'), brazil.literal('false')])
        expect(t.inputs[2]).toMatchObject({ choiceList: [{ label: 'No', value: 'false' }] })
        expect(t.inputs[0]!.parameter).toMatchObject({ id: 'i1', attributes: 'a=1,b=x,', children: [] })
        expect(t.inputs[0]!.parameter).not.toHaveProperty('help')
        expect(t.inputs[0]!.parameter).not.toHaveProperty('internal_link')
        expect(t.outputs[0]!.parameter).toMatchObject({ internal_link: 'table' })
        expect(t.outputs[0]!.parameter).not.toHaveProperty('children')
    })

    test('action insert and input update address the step by its client id', () => {
        const type: brazil.FdActionType = {
            id: '5bc1bcc6531003003bf1d9109ec587d4', name: 'Log', internal_name: 'log', scope: 'global', outputs: [],
            inputs: [param({ id: 'a1', name: 'log_level', defaultValue: 'info' }), param({ id: 'a2', name: 'log_message' })],
        }
        const ins = brazil.insertActionPatch(FLOW, type, { uiId: 'u-1', order: 2, values: { log_message: 'hi' } }).actions.insert[0]!
        expect(ins).toMatchObject({ actionTypeSysId: type.id, order: '2', uiUniqueIdentifier: 'u-1', type: 'action', parentUiId: '' })
        expect(ins.inputs.map((i) => [i.name, i.value])).toEqual([['log_level', brazil.literal('info')], ['log_message', brazil.literal('hi')]])
        expect(brazil.updateActionInputsPatch(FLOW, 'u-1', { log_message: 'x' })).toEqual({
            flowId: FLOW,
            actions: { update: [{ uiUniqueIdentifier: 'u-1', type: 'action', inputs: [{ name: 'log_message', value: brazil.literal('x') }] }] },
        })
    })

    test('responses: processflow errors, flowPatch changes, publish outcome', () => {
        expect(brazil.processflowData({ result: { data: { id: FLOW }, errorMessage: '', errorCode: 0 } }, 'create')).toEqual({ id: FLOW })
        expect(() => brazil.processflowData({ result: { data: null, errorMessage: 'No access', errorCode: 1 } }, 'create')).toThrow(/create failed: No access/)
        expect(brazil.patchChanges({ id: FLOW, actions: { inserts: [{ sysId: 's', uiUniqueIdentifier: 'u' }], updates: [], deletes: [] } }, 'actions').inserts).toHaveLength(1)
        expect(brazil.publishOutcome({ status: 'published', active: true, masterSnapshotId: 'm' })).toEqual({ status: 'published', version: 'm', active: true, errors: [] })
        expect(brazil.publishOutcome({ status: 'draft', masterSnapshotId: '' }).status).toBe('failed')
        expect(brazil.createVersionBody(FLOW, 'Save')).toEqual({ item_sys_id: FLOW, type: 'Save', annotation: '', favorite: false })
    })
})

describe('release pinning', () => {
    test('reads the family from the build', () => {
        expect(parseRelease('glide-brazil-08-25-2026__patch1-09-21-2026_10-05-2026_1244.zip')).toBe('brazil')
        expect(parseRelease('glide-zurich-07-01-2025__patch3')).toBe('zurich')
        expect(parseRelease('')).toBe('')
    })
})

describe('flow structure tables', () => {
    test('flow records are refused by the generic artifact tools; catalog tables are not', () => {
        for (const t of ['sys_hub_flow', 'sys_hub_flow_logic_instance_v2', 'sys_hub_action_instance_v2', 'sys_hub_flow_input', 'sys_flow_record_trigger']) {
            expect(FLOW_STRUCTURE_TABLE.test(t)).toBe(true)
        }
        for (const t of ['sys_hub_category', 'sys_hub_action_type_definition', 'sys_hub_flow_designer_co_template', 'sys_flow_context']) {
            expect(FLOW_STRUCTURE_TABLE.test(t)).toBe(false)
        }
    })
})
