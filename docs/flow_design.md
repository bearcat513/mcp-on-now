# Flow design: Fluent as a compiler, update sets as transport

| | |
|---|---|
| **Status** | Proposal, not built. Two candidate approaches: **Option 1**, Flow Designer's own REST calls ([§11](#11-option-1-flow-designers-own-rest-calls)), and the compiler approach (§2–§10). Spike Option 1 first ([§11.7](#117-spike-plan)); fall back to the compiler approach if it fails |
| **Date** | 2026-12-29 |
| **Companion docs** | [`README.md`](../README.md) · [`run-on-servicenow.md`](./run-on-servicenow.md) · [`recommendations.md`](./recommendations.md) |

## 1. Problem

We want an agent to build Flow Designer flows (`sys_hub_flow`) on a target instance with no manual steps. Three facts
rule out the obvious routes:

- **There is no supported REST API for flows.** A flow is spread across many `sys_hub_*` records (trigger, action
  instances, flow logic, variables, input values, some compressed), plus a snapshot that Flow Designer builds when the
  flow is published. If you insert those records yourself through the Table API, you get a broken flow.
  `sn_dev_save_artifact` would accept `sys_hub_flow` (it extends `sys_metadata`), but it would only write an empty shell.
- **The Fluent Flow API (SDK 4.3+) is the supported way to author flows as code**, but `now-sdk install` installs an
  application (`sys_app`) on the target. That is the step that is blocked.
- **The control instance can't run the SDK.** The compiler is Node, and our server modules run inside a Scripted
  REST transaction.

## 2. Approach

> This section through §10 describes the **compiler approach**. Option 1 in [§11](#11-option-1-flow-designers-own-rest-calls)
> avoids the SDK and update sets entirely, and is the one to try first.

Split the SDK in two. Use `now-sdk build` only as a **compiler and validator**, off-instance. Then carry its XML output
to the target with this app, as an **update set**. `now-sdk install` is never run, so no `sys_app` is created on the
target.

```
Agent machine (Claude Code or a CI runner)                Control instance (mcp-on-now)            Target instance
──────────────────────────────────────────                ─────────────────────────────            ───────────────
1. AI writes src/fluent/flows/<name>.now.ts
2. now-sdk build ── type/reference errors ──► back to the AI
3. dist/app/update/*.xml
4. bundle: keep the flow's records, drop sys_app
5. tools/call sn_dev_flow_import(bundle) ───────────────► rewrite scope, check sys_ids,
                                                          create sys_remote_update_set
                                                          + sys_update_xml rows ─────────────────► Table API
                                                          start preview ─────────────────────────► CI/CD API
6. sn_dev_flow_import_status (repeat) ──────────────────► preview progress + problems ◄───────────
7. user approves → sn_dev_flow_commit ──────────────────► commit ───────────────────────────────► CI/CD API
                                                          read the flow back, report gaps ◄───────
```

### Why this split

| | `now-sdk install` | **This design** | Raw Table API inserts |
|---|---|---|---|
| Creates `sys_app` on the target | Yes | **No** | No |
| Authoring validated before the target is touched | Yes (build) | **Yes (build)** | No |
| Record format correct for the release | Yes | **Yes (SDK output), checked by preview** | Hand-built, fragile |
| Conflict check before changes apply | No | **Yes (update set preview)** | No |
| Audit trail on the target | App install | **Remote update set + our audit/transaction logs** | Scattered rows |
| Back-out | Uninstall app | **Update set back-out** | Manual |

## 3. The compiler project (agent side)

There is one SDK project per target family, kept in git, that is **never installed**. Its only jobs are to give the
AI typed APIs and to compile.

```
flow-compiler/
  now.config.json          # placeholder scope, e.g. x_<prefix>_flowc; never installed anywhere
  package.json             # @servicenow/sdk pinned to the version used for this target family
  src/fluent/flows/*.now.ts
  src/fluent/generated/keys.ts   # committed: keeps sys_ids stable across rebuilds
  scripts/bundle.ts        # step 4: dist/app/update → bundle JSON
```

- **Types for the target's actions and spokes.** Run `now-sdk dependencies` against the target (read-only
  credentials) so the AI can only call actions that exist there. Without this, the AI invents actions and the build
  doesn't catch it.
- **Pin the SDK version.** The SDK's output has to match the target's release family. Bump the SDK with the target's
  upgrades, not before.
- **Keep `keys.ts` in git.** Fluent derives each record's sys_id from its `Now.ID[...]` key. Stable keys mean
  rebuilding a flow *updates* it on the target instead of creating a duplicate. Use one keys file (or branch) per
  target.

### Build loop

1. The AI writes or edits `src/fluent/flows/<name>.now.ts` with `Flow(config, trigger, body)`, using `wfa.action`,
   `wfa.subflow`, `wfa.flowLogic.*` and `wfa.dataPill`.
2. `now-sdk build`. Errors (bad data pills, unknown actions, wrong input types) go back to the AI. It fixes them and
   builds again. Nothing has reached the target yet.
3. `scripts/bundle.ts` reads `dist/app/update/*.xml` and writes one bundle per flow:

```json
{
  "format": "mcp-on-now/flow-bundle@1",
  "sdk_version": "4.15.0",
  "flow": { "name": "Notify manager on P1", "sys_id": "…" },
  "source_scope": { "scope": "x_<prefix>_flowc", "sys_id": "…" },
  "records": [
    { "table": "sys_hub_flow", "sys_id": "…", "file": "sys_hub_flow_….xml", "payload": "<?xml …>" }
  ],
  "sha256": "…"
}
```

The bundler **keeps** the flow and every record it references from the build (subflows and custom actions defined in
the same project). It **drops** `sys_app` and any other app-level records (app properties, the app's module and menu
records). It refuses a bundle that references another Fluent record that isn't in the bundle and doesn't already
exist on the target.

## 4. Tools (control instance, `dev` profile)

These follow the existing `sn_dev_*` pattern: TypeScript modules in `src/server/tools/development/flows.ts`, no
`@servicenow/glide` imports, tested with `bun test` against the mock instance. They're listed in `profiles.ts` under
`dev` only. The existing guard already refuses the `dev` profile on production targets.

### `sn_dev_flow_import` (write)

| Input | |
|---|---|
| `bundle` | The bundle JSON, or `bundle_attachment_sys_id` when it is staged (see [§6](#6-constraints-from-this-app)) |
| `scope` | Where the flow should live: `global` or an existing scope on the target (name or sys_id) |
| `update_set_name` | Optional; default `Flow: <flow name> (<caller>)` |
| `activate` | Default `false`: the flow arrives inactive |

What it does, in order:

1. **Validate the bundle.** Check the format, the hash, and that the tables are in an allowlist (`sys_hub_flow`,
   `sys_hub_*` child tables, `sys_variable_value`, and the like). Refuse anything else, for example script includes
   or ACLs smuggled in a bundle.
2. **Rewrite the scope** in every payload from `source_scope` to `scope`: `sys_scope`, `sys_package`, and their
   display values. This is what removes the need for a `sys_app` on the target.
3. **Check sys_ids against the target.** If a record exists in a *different* scope, refuse. If it exists in the
   same scope, it's an update, and the tool lists it as one.
4. **Set inactive** unless `activate` is true (the flow's `active` field in the payload).
5. **Create the remote update set** (`sys_remote_update_set`, state *loaded*, application = `scope`). Then create one
   `sys_update_xml` row per record, linked to it, with the payload. These are Table API writes through `ctx.sn`.
6. **Start the preview** through the target's CI/CD API. Return the remote update set sys_id and the progress id.
   Don't wait (see [§6](#6-constraints-from-this-app)).

Annotations: `destructiveHint: false`, `idempotentHint: true`. A re-import with the same keys updates the same records.

### `sn_dev_flow_import_status` (read)

Takes a progress id or a remote update set sys_id. Returns the state (`running`, `previewed`, `committed`, `failed`)
and, once previewed, the **preview problems** (collisions, missing references, scope errors). The model calls it again
while the state is `running`.

### `sn_dev_flow_commit` (write, confirmed)

Refuses if there are unresolved preview problems. The description tells the model to show the user the flow summary
and the preview result, and to get a yes first. This is the same rule as `sn_dev_complete_update_set`. After the
commit, it reads the flow back and returns:

- `sys_hub_flow`: name, scope, `active`, status
- the count of child records per table, compared with the bundle
- whether Flow Designer considers it published (snapshot present)
- the remote update set, so the user can back it out

### Optional: `sn_dev_flow_export` (read)

This gets a published flow's captured update XML from the target. It's useful for two things: seeing how the
target's release serializes a flow (to compare with SDK output during the spike), and `now-sdk transform` of existing
flows into Fluent, so the AI edits real flows rather than starting from nothing.

## 5. Scope options on the target

| Option | Use when | Notes |
|---|---|---|
| **Global** | Flows that belong to no application | Simplest. The update set's application is Global |
| **Existing scope** | The flow belongs to an app that is already on the target | The agent account needs write access to that scope. Same ownership rule as `sn_dev_save_artifact`: don't write into someone else's app |
| One long-lived "AI flows" scope | Many generated flows to manage and clean up together | The app record is created once by a person, not by this pipeline |

## 6. Constraints from this app

| Constraint | Effect on the design |
|---|---|
| **No sleep or retries** in scoped scripts | Preview and commit are asynchronous on the target. The tools return a progress id, and `sn_dev_flow_import_status` is called again by the model, not by a server loop |
| **1 MB request body** (about 700 KB of payload) | Large bundles are staged as an attachment first (`McpStaging`), and `sn_dev_flow_import` takes `bundle_attachment_sys_id` |
| **`${…}` substitution by RESTMessageV2** | Payloads go through `src/server/outbound.ts` like every other body. Flow data pills use `{{…}}`, but scripts inside actions can contain `${…}` |
| **Table-based policy** | The target's policy must allow `sys_remote_update_set` and `sys_update_xml` (write) and `sys_hub_*` (read). CI/CD calls aren't Table API calls, so add a target-record flag (`allow_flow_import`, default off) that `McpHandler` checks |
| **Audit stores names, never values** | The audit row records the bundle hash, the flow sys_id, and record counts per table. It never stores payloads |
| **Shared agent identity** | The caller is stamped into the remote update set's description (`Requested by: …`), as for other update sets |

### Target-side prerequisites

- The agent account has the CI/CD automation role (`sn_cicd.sys_ci_automation`). Committing update sets typically
  also needs admin; the spike should confirm the minimum.
- The target is sub-production (enforced) with `dev` and `allow_flow_import` turned on.

## 7. Safety

- **Inactive by default.** Turning a flow on is a separate, deliberate step: `activate: true` on import, or a
  normal record update after testing.
- **Table allowlist** for bundle contents. A bundle is never a general-purpose update set loader.
- **Preview problems block the commit.** There is no "commit anyway" flag.
- **Back-out** is the update set's own back-out. `sn_dev_flow_commit` returns the remote update set so the user can
  find it.

## 8. Open questions

| # | Question | Why it matters |
|---|---|---|
| 1 | Does `now-sdk build` write one XML file per flow record, or one combined flow payload like Flow Designer's update XML? | Decides whether the bundle maps one record to one `sys_update_xml` row, or needs combining into one row |
| 2 | Does committing these records produce a **runnable** flow, or does Flow Designer need to compile or publish it first? | If it needs publishing, `sn_dev_flow_commit` must trigger or detect that. This is the biggest unknown |
| 3 | Does a remote update set created through the Table API preview and commit through the CI/CD API like one that was uploaded or retrieved? | If not, the fallback is the update set XML upload path, which isn't a REST API |
| 4 | Does `now-sdk build` need instance credentials? | `dependencies` does (read only). Build should be offline; confirm |
| 5 | Does rewriting `sys_scope`/`sys_package` leave any other reference to the compiler project's scope? | Leftover references would make preview fail, or create a half-scoped flow |
| 6 | What is the minimum role set for the agent account? | Avoid giving it admin if possible |

## 9. Spike plan

On a PDI or sub-production target, before writing any tool code:

1. Create the compiler project. Write the smallest useful flow: *incident created → log a message*.
2. `now-sdk build`. Inspect `dist/app/update`: which tables, how many files, scope fields (questions 1 and 5).
3. Hand-run steps 5–7 with `curl`: create the remote update set and rows, preview, commit (question 3).
4. Open the flow in Flow Designer. Check that it is published, then create an incident and check the execution
   (question 2).
5. Rebuild after a change. Re-import and confirm it updates the same records rather than creating duplicates.
6. Back out the update set and confirm the flow is gone.

If step 4 fails because the flow needs publishing, test whether committing **Flow Designer's own export** of the same
flow (`sn_dev_flow_export`) behaves differently. That tells us whether to transform SDK output into Flow Designer's
format inside `sn_dev_flow_import`.

## 10. Where this runs

The compile step has to run where Node runs: Claude Code on a developer's machine, or a CI runner that calls this
app's MCP endpoint. The in-instance chat page (`MCP Control → Chat`) can't compile Fluent, so in chat only
`sn_dev_flow_export` and imports of bundles built elsewhere are available.

## 11. Option 1: Flow Designer's own REST calls

### 11.1 Idea

Flow Designer (Workflow Studio) is a browser app. Everything it does — create a flow, add a trigger, add actions and
logic, save, publish — is a REST call from the browser to the instance. On the releases we know of these sit under
`/api/now/processflow/...`; the exact paths and payloads **must be confirmed on our release** (§11.7).

If our tools make the same calls through `ctx.sn`, the platform does the hard parts exactly as it does for a person:
the `sys_hub_*` child records, compressed values, the snapshot, and publishing. No SDK, no compile step, no update set
loading.

| | Option 1 (Flow Designer calls) | Compiler approach (§2–§10) |
|---|---|---|
| Needs Node / the SDK | **No** | Yes, on the agent side |
| Works from the in-instance chat page | **Yes** | Export and pre-built bundles only |
| Read a flow's full structure, edit, save back | **Yes** | No (export is update XML) |
| Publishing and the snapshot | **Done by the platform** | Biggest open question |
| Validation before the target is touched | Weaker: the target validates on save | Strong: `now-sdk build` |
| Supported by ServiceNow | **No** (internal API) | Partly (SDK output is supported; loading it this way is not) |
| Breaks on upgrade | Possible; pin and re-verify per release | Possible; pin the SDK per release |
| Change capture | **Normal update set capture**, like any Flow Designer save | Remote update set |

### 11.2 Unknowns that decide whether this works

| # | Question | If the answer is bad |
|---|---|---|
| 1 | Do the calls accept our **basic / OAuth credential profile**, or do they need a browser session (`X-UserToken` / `g_ck`, session cookies)? | If a session is required, try getting one with the agent account through a supported login flow. If that isn't possible, Option 1 is out |
| 2 | Do they work when sent by **RESTMessageV2 from the control instance**, not only from a browser or `curl`? | Same as above |
| 3 | Is the sequence **stable within a release family**, and how much changes between families? | Decides how much per-release code we carry |
| 4 | Does a save land in the agent account's **current scope and update set** like a person's save? | If not, flows go into Default and must be moved with `sn_dev_move_updates` |
| 5 | What **roles** does the agent account need (`flow_designer`, `action_designer`, admin)? | Least privilege |
| 6 | Is publishing **synchronous**? | If not, publish needs a status tool, as in §6 |

### 11.3 Tools

All are in `src/server/tools/development/flow-designer.ts`, listed under the `dev` profile only, behind a new target
flag `allow_flow_authoring` (default off). The production guard already applies.

| Tool | Kind | What it does |
|---|---|---|
| `sn_dev_flow_actions` | read | Lists the actions, subflows and triggers available on the target, with their inputs and outputs, so the AI only uses what exists. Source: the action definition tables through the Table API, or Flow Designer's own catalog call if it gives richer data |
| `sn_dev_flow_get` | read | Gets a flow's full structure the way Flow Designer loads it, and returns it as the **flow spec** (§11.4) |
| `sn_dev_flow_save` | write | Creates (no sys_id) or updates (with sys_id) a flow from a flow spec. First makes the scope and an in-progress update set current (`prepareWork`, as in `sn_dev_save_artifact`), then makes the Flow Designer calls, then reads the flow back and checks capture (`verifyCapture`). Leaves the flow as an unpublished draft |
| `sn_dev_flow_publish` | write, confirmed | Publishes (and optionally activates) a saved flow. The description tells the model to show the user the flow summary and get a yes first. Returns the published version and any errors Flow Designer reports |

The pattern is the same one other tools ask for: **get → edit → save**. The AI never sees raw `sys_hub_*` records.

### 11.4 The flow spec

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

### 11.5 Fit with this app

| Constraint | Effect |
|---|---|
| **Policy is table-based** | These calls aren't Table API calls. Add a fixed allowlist of Flow Designer paths in `policy.ts`, enabled only by `allow_flow_authoring`. No free-form path is ever accepted from the model |
| **No sleep or retries** | If publish is asynchronous (§11.2, question 6), add `sn_dev_flow_publish_status` and let the model call it again |
| **1 MB request body** | Flow specs are small. Large flows are saved in several calls, one per step group, if needed |
| **Shared agent identity and context** | Saves land in the agent account's current update set, shared by everyone on the `dev` profile (README). The existing warnings in `sn_dev_context` apply |
| **Audit** | One audit row per tool call, with the flow sys_id and step count. The transaction log shows every Flow Designer call, which is also our best tool for diagnosing breakage after an upgrade |

### 11.6 Release pinning

Because the API is internal, the tools **refuse unknown releases**. On each call they read the target's build
(`glide.buildname` / build tag, cached per request) and compare it with a list of release families the translator
has been verified on. An unverified release returns a clear error ("re-run the Option 1 spike for <release>")
instead of making calls that might half-write a flow.

After each upgrade: re-run §11.7 on a sub-production clone, update the translator if needed, add the release to the
list.

### 11.7 Spike plan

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
can't obtain safely, stop and use the compiler approach.

### 11.8 Risks

- **Unsupported.** ServiceNow can change these calls in any release or patch. Release pinning (§11.6) contains the
  damage; it doesn't remove it. Ask the account team before relying on this in production pipelines.
- **Partial writes.** A sequence of calls can fail halfway, leaving a draft with some steps. `sn_dev_flow_save`
  reports exactly which calls succeeded, and a retry with the same spec updates that draft rather than creating a
  second one.
- **Drafts are not running code.** Nothing runs until `sn_dev_flow_publish`, which needs the user's yes.
