# Flow design, Option 1: Flow Designer's own REST calls

| | |
|---|---|
| **Status** | Proposal, not built. Spike first ([§7](#7-spike-plan)); if it fails, use the [compiler approach](./flow_design.md) |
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
