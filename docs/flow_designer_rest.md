# Flow design, Option 1: Flow Designer's own REST calls

| | |
|---|---|
| **Status** | Built except the release adapter ([§9](#9-build-status)). Capture 1 analysed ([§10](#10-spike-results-capture-1-dev295575-brazil-patch-1-2026-12-29)): edits go through GraphQL; a second capture is needed. The Flow Designer calls stay refused on every target until the spike ([§7](#7-spike-plan)) passes and adds its adapter; if it fails, use the [compiler approach](./flow_design.md) |
| **Date** | 2026-12-29 |
| **Companion docs** | [`flow_design.md`](./flow_design.md) (compiler approach) · [`README.md`](../README.md) · [`run-on-servicenow.md`](./run-on-servicenow.md) |


## 1. Idea

Flow Designer (Workflow Studio) is a browser app. Everything it does — create a flow, add a trigger, add actions and
logic, save, publish — is a REST call from the browser to the instance. On the releases we know of these sit under
`/api/now/processflow/...`; the exact paths and payloads **must be confirmed on our release** (§7).

If our tools make the same calls through `ctx.sn`, the platform does the hard parts exactly as it does for a person:
the `sys_hub_*` child records, compressed values, the snapshot, and publishing. No SDK, no compile step, no update set
loading.

| | Option 1 (Flow Designer calls) | [Compiler approach](./flow_design.md) |
|---|---|---|
| Needs Node / the SDK | **No** | Yes, on the agent side |
| Works from the in-instance chat page | **Yes** | Export and pre-built bundles only |
| Read a flow's full structure, edit, save back | **Yes** | No (export is update XML) |
| Publishing and the snapshot | **Done by the platform** | Biggest open question |
| Validation before the target is touched | Weaker: the target validates on save | Strong: `now-sdk build` |
| Supported by ServiceNow | **No** (internal API) | Partly (SDK output is supported; loading it this way is not) |
| Breaks on upgrade | Possible; pin and re-verify per release | Possible; pin the SDK per release |
| Change capture | **Normal update set capture**, like any Flow Designer save | Remote update set |

## 2. Unknowns that decide whether this works

| # | Question | If the answer is bad |
|---|---|---|
| 1 | Do the calls accept our **basic / OAuth credential profile**, or do they need a browser session (`X-UserToken` / `g_ck`, session cookies)? | If a session is required, try getting one with the agent account through a supported login flow. If that isn't possible, Option 1 is out |
| 2 | Do they work when sent by **RESTMessageV2 from the control instance**, not only from a browser or `curl`? | Same as above |
| 3 | Is the sequence **stable within a release family**, and how much changes between families? | Decides how much per-release code we carry |
| 4 | Does a save land in the agent account's **current scope and update set** like a person's save? | If not, flows go into Default and must be moved with `sn_dev_move_updates` |
| 5 | What **roles** does the agent account need (`flow_designer`, `action_designer`, admin)? | Least privilege |
| 6 | Is publishing **synchronous**? | If not, publish needs a status tool, as in [flow_design.md §6](./flow_design.md#6-constraints-from-this-app) |

## 3. Tools

All are in `src/server/tools/development/flow-designer.ts`, listed under the `dev` profile only, behind a new target
flag `allow_flow_authoring` (default off). The production guard already applies.

| Tool | Kind | What it does |
|---|---|---|
| `sn_dev_flow_actions` | read | Lists the actions, subflows and triggers available on the target, with their inputs and outputs, so the AI only uses what exists. Source: the action definition tables through the Table API, or Flow Designer's own catalog call if it gives richer data |
| `sn_dev_flow_get` | read | Gets a flow's full structure the way Flow Designer loads it, and returns it as the **flow spec** (§4) |
| `sn_dev_flow_save` | write | Creates (no sys_id) or updates (with sys_id) a flow from a flow spec. First makes the scope and an in-progress update set current (`prepareWork`, as in `sn_dev_save_artifact`), then makes the Flow Designer calls, then reads the flow back and checks capture (`verifyCapture`). Leaves the flow as an unpublished draft |
| `sn_dev_flow_publish` | write, confirmed | Publishes (and optionally activates) a saved flow. The description tells the model to show the user the flow summary and get a yes first. Returns the published version and any errors Flow Designer reports |

The pattern is the same one other tools ask for: **get → edit → save**. The AI never sees raw `sys_hub_*` records.

## 4. The flow spec

A small, stable JSON format that the tools translate to and from Flow Designer's own payloads. It is **ours**, so
Flow Designer's payload changes stay inside the translator.

```json
{
  "name": "Notify manager on P1",
  "scope": "global",
  "description": "…",
  "run_as": "system",
  "trigger": {
    "type": "record_created",
    "table": "incident",
    "condition": "priority=1"
  },
  "steps": [
    { "id": "s1", "action": "look_up_record", "inputs": { "table": "sys_user_group", "conditions": "sys_id={{trigger.current.assignment_group}}" } },
    { "id": "s2", "if": "{{s1.record.manager}} is not empty", "then": [
      { "id": "s3", "action": "send_notification", "inputs": { "record": "{{trigger.current}}", "notification": "P1 manager notice" } }
    ] }
  ]
}
```

- **Action names** come from `sn_dev_flow_actions`. The translator maps them to action type sys_ids.
- **Data pills** use `{{step.output}}`. The translator turns them into Flow Designer's pill references and refuses
  pills that don't resolve to an earlier step or the trigger.
- **Unknown fields are rejected**, as for every other tool (`schema.ts`).
- Payloads still go through `src/server/outbound.ts` for `${…}` handling.

## 5. Fit with this app

| Constraint | Effect |
|---|---|
| **Policy is table-based** | These calls aren't Table API calls. Add a fixed allowlist of Flow Designer paths in `policy.ts`, enabled only by `allow_flow_authoring`. No free-form path is ever accepted from the model |
| **No sleep or retries** | If publish is asynchronous (§2, question 6), add `sn_dev_flow_publish_status` and let the model call it again |
| **1 MB request body** | Flow specs are small. Large flows are saved in several calls, one per step group, if needed |
| **Shared agent identity and context** | Saves land in the agent account's current update set, shared by everyone on the `dev` profile (README). The existing warnings in `sn_dev_context` apply |
| **Audit** | One audit row per tool call, with the flow sys_id and step count. The transaction log shows every Flow Designer call, which is also our best tool for diagnosing breakage after an upgrade |

## 6. Release pinning

Because the API is internal, the tools **refuse unknown releases**. On each call they read the target's build
(`glide.buildname` / build tag, cached per request) and compare it with a list of release families the translator
has been verified on. An unverified release returns a clear error ("re-run the spike for <release>")
instead of making calls that might half-write a flow.

After each upgrade: re-run §7 on a sub-production clone, update the translator if needed, add the release to the
list.

## 7. Spike plan

On a PDI first, then a sub-production target. Order matters: the first step decides whether the rest is worth doing.

1. **Capture.** In a browser with dev tools open, create a small flow in Flow Designer: *incident created → look up
   the group → if a manager exists, log a message*. Save, publish, reopen, edit one input, save again. Export the
   network log (HAR). Note every call: method, path, headers, payload, response.
2. **Replay with `curl`, basic auth**, as the agent account (unknowns 1 and 5). If it fails only on session or token
   headers, test whether a token can be obtained without a browser.
3. **Replay from the control instance** with RESTMessageV2 through `McpTargetClient` (unknown 2).
4. **Check capture.** Confirm the save lands in the agent account's current scope and update set (unknown 4).
5. **Check the result.** The flow opens in Flow Designer without errors, publishes, and runs on a new P1 incident.
6. **Read back.** Confirm the load call returns everything needed to rebuild the flow spec.
7. **Second release family**, if one is available: diff the HAR against the first (unknown 3).

**Go / no-go:** go if steps 2–5 pass with the agent account's own credentials. If they need a browser session we
can't obtain safely, stop and use the [compiler approach](./flow_design.md).

## 8. Risks

- **Unsupported.** ServiceNow can change these calls in any release or patch. Release pinning (§6) contains the
  damage; it doesn't remove it. Ask the account team before relying on this in production pipelines.
- **Partial writes.** A sequence of calls can fail halfway, leaving a draft with some steps. `sn_dev_flow_save`
  reports exactly which calls succeeded, and a retry with the same spec updates that draft rather than creating a
  second one.
- **Drafts are not running code.** Nothing runs until `sn_dev_flow_publish`, which needs the user's yes.

## 9. Build status

Built (2026-12-29), and tested with `bun test` against the mock instance and a test-only fake Flow Designer:

| Piece | Where |
|---|---|
| Target flag **Allow flow authoring** (`allow_flow_authoring`, default off), on the target form | `src/fluent/tables/target.now.ts`, `McpTargetConfig`, `config.ts` (`allowFlowAuthoring`) |
| The four tools, served by the `dev` profile only when the flag is on (`sn_dev_flow_save` and `sn_dev_flow_publish` also need `development` write tools) | `src/server/tools/development/flow-designer.ts`, `mcp/server.ts`, `profiles.ts` |
| Flow spec: schema, data pill and condition parsing, and a checker that reports every problem before anything changes | `flow-spec.ts` |
| Action and subflow catalog through the Table API (works without an adapter) | `flow-catalog.ts` |
| Path allowlist: fixed route templates under `/api/now/processflow/`, `/api/now/hub/` or `/api/sn_flow_designer/`, plus `snFlowDesigner` GraphQL routes (§10), `{sys_id}` the only variable, all refused while the flag is off | `policy.ts` (`makeFlowDesignerGuard`, `flowDesignerPath`) |
| Release pinning: family from `glide.war` (else `glide.buildtag`, `glide.buildname`), cached per request; unverified families refused before any Flow Designer call | `flow-adapters.ts`, `metadata.ts` (`buildInfo`) |
| Adapter contract (`load`, `toSpec`, `save`, `publish`, routes, supported triggers) and the registry | `flow-adapters.ts` |
| `sn_dev_save_artifact` / `sn_dev_delete_artifact` refuse flow structure tables (`sys_hub_flow*`, `sys_hub_*_instance*`, `sys_flow_*trigger`) | `shared.ts` (`FLOW_STRUCTURE_TABLE`) |

What the target showed (workpactd05, Brazil patch 1, read-only):

- `processflow` is **not** a Scripted REST API (nothing in `sys_ws_definition`), so its paths and payloads can only come
  from the HAR in step 1 of the spike.
- `internal_name` of action types is unique per scope, not globally (`create_record` exists in `global` and
  `sn_oracle_ns_spk`), so specs name actions as `<scope>.<internal_name>`, bare for global.
- Action inputs and outputs are in `sys_hub_action_input` / `_output` with `model` = the action. Output names keep their
  case (`Record`, `Table`, `status`): the checker matches pills case-insensitively and sends the target's spelling.
- `glide.buildname` isn't readable through the Table API there; `glide.war` is.

**Not built: the adapter.** The registry in `flow-adapters.ts` is empty, so `sn_dev_flow_get`, `sn_dev_flow_save` and
`sn_dev_flow_publish` refuse every target with "re-run the spike for <release>". `sn_dev_flow_actions` works now. After
the spike passes on a family: implement `FlowAdapter` in `src/server/tools/development/flow-adapters/<family>.ts` from the
HAR (routes, spec ↔ payload translation, the trigger types it supports, trigger outputs if they differ from
`DEFAULT_TRIGGER_OUTPUTS`), add it to `ADAPTERS`, and replay the fake-adapter tests in `test/dev.test.ts` against it.
Add `sn_dev_flow_publish_status` only if the spike shows publishing is asynchronous; until then a `pending` publish
result points the model at `sn_dev_flow_get`.

Target records that turn the flag on need `sys_properties` and the `sys_hub_*` catalog tables (`FLOW_READ_TABLES` in
`flow-catalog.ts`) in Allowed tables when the list is explicit.

## 10. Spike results: capture 1 (dev295575, Brazil patch 1, 2026-12-29)

Flow built by hand in Flow Designer, in Global: trigger **Created** on Incident (no condition) → **Log**
"MCP-ON-NOW-TEST" → Save → Test → Publish; then a second **Log** "another one" → Publish. The HAR was exported
sanitized: no cookies, but it still holds the session's `X-UserToken`.

**What Flow Designer calls.** Edits don't go through `processflow` alone. Each change is a GraphQL mutation on
`/api/now/graphql`, `global.snFlowDesigner.flow(flowPatch: {...})`, which writes the trigger/step at once and returns
the sys_ids it inserted or updated. `processflow` creates, saves and publishes the flow as a whole:

| Step | Call | Body |
|---|---|---|
| Create draft | `POST /api/now/processflow/flow?param_only_properties=true` | flow properties (name, description, scope, runAs, `status: draft`); returns the model with `id`, `internalName` |
| Trigger definitions | `GET /api/now/hub/triggerpicker/basic`, `GET /api/now/hub/triggerpicker/{id}` | the UI builds the insert from the definition's inputs/outputs |
| Add trigger | GraphQL `flowPatch: {flowId, triggerInstances: {insert: [...]}}` | `type: record_create`, `triggerDefinitionId`, every input and output with a `parameter` copy of its definition |
| Set table / condition | GraphQL `flowPatch: {flowId, triggerInstances: {update: [{id, inputs}]}}` | `table` value + display value; `condition` sent as display value only, `^EQ` when empty |
| Action definition | `GET /api/now/processflow/action/action_types/{id}` | inputs/outputs with full parameter metadata |
| Add step | GraphQL `flowPatch: {flowId, actions: {insert: [...]}}` | `actionTypeSysId`, `order` (string), client `uiUniqueIdentifier` (UUID), `parentUiId`, inputs with values and `parameter` |
| Set inputs | GraphQL `flowPatch: {flowId, actions: {update: [{uiUniqueIdentifier, type: action, inputs}]}}` | `{name, value: {schemaless: false, schemalessValue: '', value}}` |
| Version history | `POST /api/now/processflow/versioning/create_version` | `{item_sys_id, type: Autosave \| Save \| Activate/Publish}` after every change, save and publish |
| Save | `PUT /api/now/processflow/flow` | the whole flow model (~27 KB for two steps) |
| Test | `POST /api/now/processflow/flow/{id}/test` | `{flow: <model>, outputMap: {current, table_name}}`; returns a context id. Not needed by the tools |
| Publish | `POST /api/now/processflow/flow/{id}/snapshot` | the whole flow model; response has `status: published`, `active: true`, `masterSnapshotId` |

All `processflow`/`hub` calls carry `?sysparm_transaction_scope=<scope>`. Every call needs `X-UserToken`, which the
agent account's basic-auth calls don't have: step 2 must confirm basic auth works without it. The second publish went
straight from GraphQL edits to `snapshot` with no `PUT`, and its response kept the first `masterSnapshotId`, so check
on the instance whether a second snapshot was made.

**Consequences for the build** (done on branch `flow-designer`):

- `/api/now/graphql` serves every GraphQL schema on the instance, so it is not a prefix in the allowlist. A route may
  use it only as a `graphql` route: one operation on one `snFlowDesigner` field with a fixed selection. The client
  builds the query from the route and a literal written by `graphqlLiteral` (strings JSON-escaped, keys checked); the
  guard re-checks the body is exactly that shape with one literal argument (`policy.ts`). `/api/now/hub/` is added as
  a prefix for the pickers.
- `flow-adapters/brazil.ts`: the routes and request builders this capture verified. Each builder reproduces the
  captured argument exactly (checked against the HAR: trigger insert/update, action insert/update, create body). It
  is **not registered**: there is no load call, data pill, flow logic or subflow in the capture, and save/publish
  send the whole model, which needs load.

**Capture 2 (needed before the adapter).** On dev295575, Global, a new update set, DevTools Network with Preserve log:

1. Open an existing flow **in a new tab** (the load call), then close it.
2. New flow: trigger **Updated** on Incident with condition *Priority is 1 - Critical*.
3. **Look Up Record** on `sys_user` with condition *Sys ID is* → drag the trigger's *Caller* pill (data pill as input).
4. **If** *Record Active is true* (pill in a flow-logic condition) → inside it **Log** with a message mixing text and a
   pill; **Else** → **Log** "inactive".
5. **For Each** over a **Look Up Records** result with a **Log** inside (loop item pill).
6. Add a **subflow** step if any published subflow exists.
7. Delete one step, change one input, Save, Publish, then reopen the flow in a new tab.
8. Repeat 2–3 in a **scoped** app (to see how `scope` is sent for non-global flows).

Then spike step 2: replay create → trigger insert → action insert → save → publish with the agent account's basic
auth (no session, no `X-UserToken`), and check `sys_update_xml` captured the `sys_hub_*` records in the update set.
