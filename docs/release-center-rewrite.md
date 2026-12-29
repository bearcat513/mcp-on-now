# Release Center, rewritten on top of mcp-on-now

What Release Center would look like if it were designed today as a **front end to mcp-on-now**: an app where developers manage automated story development (queue stories, approve plans, watch the agent build, take over when needed, promote), with every target call and model call going through mcp-on-now. This is an alternative to the v1 → v2 port and to retrofitting it ([integrate-mcp-on-now-with-relcenter.md](integrate-mcp-on-now-with-relcenter.md)).

> **Status: design only.** Nothing here has been built. Written 2026-12-29, after reviewing v1 (`x_2294806_relcent` on dev295575), v2 (`x_1040823_rcv2`, `release-center` repo, `rebuild` branch) and mcp-on-now (branch `release-center`). Statements about platform behaviour that haven't been tried are marked **spike**.

---

## 1. Why rewrite instead of port

v2 is a faithful port of v1, so it inherits v1's architecture. Most of what the integration plan has to change or remove exists only to work around decisions v1 made for a world without mcp-on-now:

| v1/v2 decision | Why it was made | What it costs now |
|---|---|---|
| **An Agent app on each DEV instance**, synced with the Controller (push business rules, a pull job every 15 s, `control_id` on every record) | The loop had to run where GlideRecord could write the changes | Two apps to version, mirrored records, sync lag, 18 sync rules (with duplicates), keys copied across instances |
| **Five instance roles** (`single`, `both`, `control`, `executor`, `controller`) | Each deployment shape was added as a new mode | Branches all through the code (`isControl`, `isExecutor`, `isSingle`), and paths that are broken in some roles (`closeRemoteUpdateSet`) |
| **Global helpers** for pinned writes, flows, ATF, export, OAuth, settings | A scoped app can't do those in-process | A second app in the global scope, written from the call sites without the original source |
| **A 1,500-line `AgentHarness`** | Prompts, tools, policy regexes, budgets, card state, notifications and two model providers grew in one file | Hard to test (v1 has 12 single-step ATF tests), and its policy only applies inside it |
| **The card is the god record**: `stage` + 12 `status` values, proposal, flow JSON, `done`, `dev_notes`, `test_steps`, `question`, update sets as newline-separated names, review JSON, deploy result | Everything the board shows had to be on one row | The state machine is spread over business rules (5 copies of one), `handles()` and the UI. History of proposals and reviews is overwritten |
| **Decisions as a home-made queue** (`_action` with `runner` routing) | Needed to hand work to another instance | Approvals don't use the platform's approval engine, delegation, email approval or mobile |
| **Stories copied onto the control instance** (`rm_story` local, backlog sync every minute) | The Controller was the PROD instance with Agile on it | Ties the app to where Agile lives, and needs a story import for cards with no story |

A rewrite on mcp-on-now starts from the opposite assumption: **Release Center never touches another instance or a model directly.** It's a workflow and UI app. mcp-on-now is its only way out.

---

## 2. Principles

1. **Release Center is an orchestrator, not an agent runtime.** It decides *what* to run, *when*, and *who approves*. mcp-on-now runs the agent (loop, tools, budgets, model calls) and Release Center reads the result.
2. **Every outbound call goes through mcp-on-now.** Targets, model, story system: no RESTMessageV2, credential alias or global helper in Release Center.
3. **Nothing on targets** except platform configuration: an agent account, Update Sources, and the `sn_cicd` role.
4. **Stories stay where Agile lives.** Release Center references them on a **story source** target and writes back through tools. It doesn't copy them.
5. **One explicit state machine,** in one tested module. Business rules don't change state.
6. **Outputs are versioned records,** not overwritten fields: proposal v1, v2…, each review and each test run.
7. **Human and agent use the same tools.** A developer can take a work item over in Claude Code on the same target and profile, and Release Center sees the same update sets and audit trail.
8. **Platform-native where it fits:** approvals, notifications, the activity stream, reporting.
9. **Built like mcp-on-now:** Fluent, logic in TypeScript modules under `bun test`, thin Script Includes at the edges, React UI page.

---

## 3. Architecture

```
 Developers / approvers (browser)                          Developers (Claude Code, other MCP clients)
        │ Release Center UI page (React)                              │ MCP over HTTP
        ▼                                                             ▼
┌─────────────────────────────── Control instance ───────────────────────────────────────────────┐
│ Release Center (own scope)                       │ mcp-on-now (x_1040823_mcp_now)                │
│  projects · pipelines · work items · gates       │  targets · profiles · policy · audit           │
│  orchestrator (state machine, one module)        │  tools: core, dev, story, release              │
│  job scheduler (leases, queue per target)  ──────┼─▶ McpGateway (in-process, trusted scope)       │
│  UI API (REST) · notifications · reports         │  Agent Run runtime (headless loop, budgets,    │
│  skills (records) · agent definitions (code)     │   ask_human, result schema, retries)           │
│                                                  │  model gateway ─▶ api.anthropic.com            │
│                                                  │  target leases (shared dev context lock)       │
└──────────────────────────────────────────────────┴───────────────────────┬────────────────────────┘
                                                                            │ REST (per-target account)
                          ┌────────────────────┬────────────────────────┬───┴───────────────┐
                          ▼                    ▼                        ▼                   ▼
                   Story source (PROD,     DEV target              TEST target          PROD target
                   Agile: rm_story)        (agent builds here)     (promote, ATF)       (promote)
```

The split of responsibilities:

| Concern | Release Center | mcp-on-now |
|---|---|---|
| Which story, which phase, who approves | ✅ | — |
| Prompts and briefs for each phase (agent definitions) | ✅ (code) | — |
| Consultant knowledge (skills) | ✅ (records, offered to the agent as a read tool) | — |
| Running the agent loop, model calls, retries, budgets | — | ✅ Agent Run runtime |
| Tools, policy, credentials, audit, transaction log | — | ✅ |
| Locking a DEV account while one job builds | asks for a lease | ✅ enforces it (chat and MCP clients too) |
| Promotion sequencing (retrieve → preview → commit → test) | ✅ (deterministic, no model) | ✅ the `release` tools it calls |
| Writing back to the story (work notes, state, test steps, run log) | decides what and when | ✅ `story` tools |

---

## 4. What mcp-on-now gains

The integration plan already covers some of these ([§5 there](integrate-mcp-on-now-with-relcenter.md#5-mcp-on-now-changes)): `McpGateway`, the model gateway, the `release` toolkit and profile, and trusted caller scopes. The rewrite also needs:

### 4.1 Agent Run runtime (headless)

The chat loop (`chat/loop.ts` and `McpChatWorker`) is already an agent run with a person attached. Generalize it so a run can be started by an app instead of a chat page:

```js
var run = gw.runs.start({
    target: 'acmedev', profile: 'dev',
    onBehalfOf: userSysId, purpose: 'relcenter:build', correlation: workItemSysId,
    model: 'claude-sonnet-5-6', effort: 'medium',
    system: '<agent definition prompt>',            // from Release Center
    brief: '<story, approved proposal, notes>',      // first user message, fenced as untrusted where it comes from people
    tools: ['sn_query', 'sn_dev_save_artifact', ...], // allowlist inside the profile
    extraTools: [{ name: 'read_skill', ... }],        // answered by the caller, see below
    result: { name: 'finish_build', schema: {...} },  // the run ends when the agent calls it
    askHuman: true,                                   // the run may pause with a question
    budget: { maxTurns: 60, maxCostUsd: 5, maxContextTokens: 400000 },
    writeApproval: 'none',                            // 'each' = chat behaviour; Release Center gates phases instead
    notify: 'x_<rc>.job.changed'                      // event queued on state changes (spike: cross-scope event)
});
gw.runs.get(id);           // state, usage, result, question, last error
gw.runs.answer(id, text);  // resume after ask_human
gw.runs.cancel(id);
gw.runs.transcript(id, after); // messages and tool calls, for the UI
```

- **States:** `queued → running → (waiting_for_human | waiting_for_caller) → succeeded | failed | cancelled | budget_exhausted`.
- **Result tool:** a tool the runtime adds, whose arguments are validated against the caller's schema. Release Center then reads `result` instead of the agent writing to Release Center's tables. That replaces `write_proposal`, `write_flow`, `finish_development` and `write_review`.
- **Caller tools** (`extraTools`): when the agent calls one, the run moves to `waiting_for_caller` and queues `notify`. Release Center answers with `gw.runs.toolResult(id, toolUseId, content)`. This is used only for `read_skill`, so the skills stay in Release Center. The alternative is to pass the skill index in the system prompt and the skill text through a `skills` table in mcp-on-now. Pick one; caller tools are more general.
- **Storage:** the chat's tables (`chat`, `chat_message`, `chat_call`) become `run`, `run_message`, `run_call` (chat = a run with `kind=chat`). Long histories go in the message rows, not a 1 MB string field as in v1's `run.messages`.
- **Retries:** the gateway's typed errors (`retryable`, `retry_after`) feed a re-queue in the runtime itself, the way v2's `_retryLater` does. Scoped scripts have no sleep, so a retry is the next event, not a wait.
- **Costs:** usage goes on the run. Pricing per model sits in one table in mcp-on-now, used by both chat and runs.

### 4.2 Target leases

`gw.leases.acquire(target, holder, ttl)` / `renew` / `release`. While a lease is held on a `dev` target, mcp-on-now refuses write tools from anyone else on that target: other runs, chat, and MCP clients, with an error that names the holder. This solves the shared current update set problem once, for every client.

For capacity, a **target pool** (several target records on the same URL with different agent accounts) lets the scheduler lease any free member.

### 4.3 Story toolkit (`story` write group)

Most of it exists: `sn_dev_get_story`, `sn_dev_update_scrum_task` (story work notes), `sn_dev_record_test_steps`, `sn_dev_attach_run_log`, `sn_get_journal`. It needs:

- `sn_story_set_state`: move the story through the states its project uses (Ready for testing, Complete), with the allowed values configured per target
- a `story` profile that serves only these on the **story source**. That's usually PROD, so the profile is read-mostly and writes only story fields and journals.

If stories are also synced to DEV (mcp-on-now's current assumption), `sn_dev_create_update_set` works as it is. Otherwise it needs the `story_ref`/`name` change from the integration plan.

### 4.4 Already planned

`McpGateway`, the model gateway, the `release` toolkit (retrieve, status, commit, run tests, results, attachment copy), the Production rule for `release`, the `relcenter` read profile with v2's `READ_BLOCKED` list, and the spikes (ATF writing, flow reading, cross-scope attachment copy).

---

## 5. Release Center data model

| Table | Purpose | Key fields |
|---|---|---|
| `project` | A team's pipeline | name, assignment group, approvers group, `story_source` (target), backlog query, default agent settings (model, effort, budgets), `us_prefix`, active |
| `environment` | One row per pipeline stage | project, order, name (DEV/TEST/PROD), target (or target pool), `update_source` (sys_id on that target), auto-promote, gate required |
| `work_item` | A story going through the pipeline (**extends `task`**, see [§9](#9-decisions-to-make)) | number, project, story number + sys_id on the story source, a snapshot of the story (title, description, acceptance criteria, hash), `phase`, `environment`, `builder` (agent / developer), assigned to |
| `job` | One unit of work on a work item | work item, kind (`discovery`, `build`, `review`, `triage`, `promote`, `test`, `deliver`), state, environment, `agent_run` (mcp-on-now run id), lease, started and finished, cost, error |
| `artifact` | Versioned outputs | work item, job, kind (`proposal`, `usage_flow`, `build_summary`, `review`, `test_plan`, `evidence`), version, body (Markdown or JSON), status (current / superseded) |
| `finding` | Review findings, one per row | artifact, severity, artifact name, issue, recommendation, resolved |
| `update_set` | Update sets of a work item, per environment | work item, environment, sys_id on the target, name, scope, parent (batch), state, change count |
| `skill` | Consultant knowledge (extends `sys_metadata`, so it moves with the app) | name, description, sections (Markdown), active |

Decisions are no longer a home-made queue:

- **Gates** are approval records (`sysapproval_approver` on the work item). This uses the platform's approval engine: email approve and reject, delegation, mobile, and the approver group from the project.
- **Requesting changes** is a rejection with comments, which the state machine treats as "back to the previous phase, with this note".
- **Other actions** (start, cancel, rerun, take over) are UI API calls that the orchestrator validates against the state machine. They're logged in the work item's activity stream.

---

## 6. The pipeline

```
 backlog ─▶ discovery ─▶ [plan gate] ─▶ build ─▶ review ─▶ [build gate] ─▶ promote TEST ─▶ test ─▶ [acceptance gate]
   ▲            ▲   │ ask_human           ▲  │ ask_human      │ AI code review  │ problems ─▶ triage ─▶ [fix gate]
   │            └───┘ (request changes)   │  └────────────────┘ (optional)      │
   │                                      └─────────── request changes / fix ───┴───────────────────────────────┘
   └── reject                                                                         [acceptance gate] ─▶ deliver to story
                                                                                      ─▶ [deploy gate] ─▶ promote PROD ─▶ done
```

| Phase | Job | Runs as | Ends with |
|---|---|---|---|
| Discovery | Agent run on DEV, read-only `relcenter` profile + web search | Agent definition `discovery` (v1's prompt and proposal format) | `proposal` + `usage_flow` artifacts, or a question |
| Plan gate | Approval | Project approvers | Approve → build; reject with comments → discovery again with the note |
| Build | Agent run on DEV, `dev` profile, **lease held** | `build` definition (v1 `_systemDev`, rewritten for `sn_dev_*`) | `build_summary` artifact, update sets recorded, lease released |
| Build (developer) | No agent: a developer is assigned and works in Claude Code or the platform | — | The developer marks it built; Release Center reads the update sets with `sn_dev_review_update_set` |
| Review | Agent run on DEV, read-only (optional, per project) | `review` definition | `review` artifact + `finding` rows |
| Build gate | Approval, showing the review | Approvers | Approve → promote TEST; reject → build (rework) with the note |
| Promote | Deterministic job, `release` tools on TEST | Orchestrator (v1 `RCPromoter`'s state machine, rewritten as a module) | Committed, or **problems** → triage |
| Triage | Agent run, read-only on DEV and TEST | `triage` definition (v1 `_systemPromotion`) | Recommendation → fix gate (fix in DEV, skip, or accept) |
| Test | `sn_release_run_tests` on TEST | Orchestrator | `evidence` artifact (results, screenshots) |
| Acceptance gate | Approval | Approvers / product owner | Approve → deliver; reject → build (fix) |
| Deliver | `story` tools on the story source | Orchestrator | Work note with summary, dev notes, test steps, evidence; story state |
| Deploy gate | Approval (optionally a change request on PROD, [§9](#9-decisions-to-make)) | Change approvers | Approve → promote PROD |
| Promote PROD → done | `release` tools on PROD, then `story` tools | Orchestrator | Story Complete |

Single-instance projects are projects with only a DEV environment: build, test there, done. No mode flags are needed.

**Developer control** is the point of the app, so the board makes these first-class:

- **Queue and capacity:** stories waiting per DEV target, leases in use, and what's next.
- **Live view of a run:** the transcript, tool calls with their audit rows, cost so far, budget left, and cancel.
- **Take over:** cancel the agent, assign a developer, and show them how to connect (`claude mcp add … /mcp/<dev target>/dev`). The lease passes to them, and Release Center keeps tracking the update sets.
- **Hand back:** after manual work, a developer can ask the agent to continue (a new build job with a note) or skip to review.
- **Rerun** any agent phase with a note, a different model or a bigger budget. Older artifacts stay as history.
- **Policy at a glance:** which target, profile and write groups each job uses. These come from mcp-on-now and are read-only in Release Center.

---

## 7. Code layout

```
release-center/                      (own repo, or apps/release-center in a shared repo: §9)
├── now.config.json                  scope x_1040823_<new>, Fluent, SDK 4.15
├── src/fluent/                      tables, roles, ACLs, approval rules, notifications, UI page, REST API, events, skills
├── src/server/
│   ├── domain/pipeline.ts           the state machine: phases, transitions, guards (pure, bun test)
│   ├── domain/agents/*.ts           agent definitions: discovery, build, review, triage (prompt, tools, result schema)
│   ├── orchestrator.ts              starts jobs, reacts to run and approval events, promotes, delivers
│   ├── scheduler.ts                 queue per DEV target, leases, retries
│   ├── gateway.ts                   the only file that calls x_1040823_mcp_now.McpGateway
│   └── api/*.ts                     UI API handlers
├── src/script-includes/             thin edges: event script actions, approval callbacks, REST entry points
├── src/client/                      React board (reuse v2's views/board and card as a starting point)
└── test/                            bun test: pipeline, orchestrator with a fake gateway, agent definitions
```

What it no longer has:

- no global helpers app
- no RESTMessageV2 or credential aliases
- no OpenAI
- no instance roles
- no sync rules or jobs
- no settings captured into an update set: settings are records in its own scope, moved with the app or set per instance

---

## 8. What carries over from v1 and v2

| Asset | Reuse |
|---|---|
| 19 skills (`src/fluent/skills/html/*.html` in v2) | As they are, with tool names updated (7 skills) and the deferred features reworded |
| Prompts: discovery, development, review, promotion review; the proposal format (15 lines, "Your call:"); `<untrusted>` fencing (v2) | Moved into `domain/agents/*.ts`, rewritten for `sn_*` tool names and the result tool |
| `RCPromoter` state machine (retrieve → preview → commit → test, stale copy discard, local set lookup) | Logic reference for the promote job, rewritten as a module on `release` tools |
| v2 React views (`board`, `card`, `dialogs`), Mantine theme, polling pattern | Starting point for the UI. The setup and settings views are rewritten (targets, environments) |
| Email layout `rc_email`, notification texts | Reused for gate and run notifications |
| Analytics dashboard ideas | Rebuilt on `job` and `artifact` (cost per phase, rework rate, lead time) |
| Data | None: v1 and v2 have no projects or cards on dev295575 |

Everything else is retired: `RCGateway`, `RCLink`, `RCProvision`, `RCSettings`, `AgentHarness`, the global helpers, the Agent app, and both scopes once the rewrite is live.

---

## 9. Decisions to make

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Where the app lives | Own scope, own repo · own scope in a shared repo with mcp-on-now · inside `x_1040823_mcp_now` | **Own scope** (the integration plan, §12: it keeps the credential boundary enforced by the platform). A shared repo if the contract churn hurts |
| D2 | `work_item` extends `task` | Yes: assignment, activity stream, approvals, SLAs, reporting · No: a plain table with its own approval records | **Yes**, after checking how a custom table extending `task` counts against the instance's custom table entitlement (**licensing check**) |
| D3 | Where the agent loop runs | mcp-on-now Agent Run runtime (§4.1) · Release Center's own loop on `McpGateway.call` and `message` | **mcp-on-now.** Chat and Release Center share one loop, and Release Center has no model code |
| D4 | Skills to the agent | Caller tools (`waiting_for_caller`) · skills table in mcp-on-now · skill index in the prompt with the full text sent up front | **Caller tools**, if the round trip per skill read is acceptable. Otherwise put the skills table in mcp-on-now |
| D5 | Stories on DEV | Synced from PROD to DEV (mcp-on-now's assumption today) · only on the story source | **Only on the story source**, with `story_ref` on `sn_dev_create_update_set`. Syncing stories to every DEV instance is its own project |
| D6 | Deploy gate and Change Management | An approval in Release Center · a `change_request` on PROD created through mcp-on-now, with the deploy waiting for its approval | Start with the approval. Add the change request when the team's change process requires it |
| D7 | Reference data and flows | Deferred (agent asks, a person does it) · code on the target | **Deferred**, as in the integration plan |
| D8 | Name | Release Center · Shipyard (`_notes/app_names.md`) · Story to Prod | A rewrite is the moment to rename. The notes recommend **Shipyard** |

---

## 10. Phases

| Phase | mcp-on-now | Release Center | Done when |
|---|---|---|---|
| M0 | `McpGateway`, model gateway, Agent Run runtime (chat moved onto it), leases | — | Chat works unchanged on the runtime, and a headless run can be started with `now-sdk exec` |
| M1 | `relcenter` read profile | Projects, environments, work items, backlog from the story source, discovery job, plan gate, board | A story on `workpactd05` gets a proposal, approved through the approval engine |
| M2 | Spikes: ATF writing, flow reading | Build job with lease, developer take-over and hand-back, review job, build gate | A small story is built on DEV by the agent, and another by a developer in Claude Code, both tracked the same way |
| M3 | `release` toolkit, `story` toolkit | Promote TEST, test, triage, acceptance gate, deliver to story | Promotion to a TEST target with ATF evidence, and the story moved to Ready for testing |
| M4 | `release` on Production | Deploy gate, promote PROD, close the story, notifications, analytics | End to end on three PDIs |
| M5 | — | Retire v1 and v2 | Both scopes uninstalled from dev295575 |

---

## 11. Compared with v2 + integration

| | Rewrite | v2 + integration |
|---|---|---|
| Architecture | Designed for mcp-on-now: orchestrator + runtime | v1's architecture with its outbound half replaced |
| Agent loop | One loop in mcp-on-now, shared with chat | A second loop in `AgentHarness` |
| State | One tested state machine, versioned artifacts | 12 card statuses across business rules, overwritten fields |
| Approvals | Platform approval engine | Home-made `_action` queue |
| Stories | Referenced on the story source through tools | Copied onto the control instance (local `rm_story`, import) |
| Developer take-over | First-class (lease hand-off, same tools) | Not designed for it |
| Tests | `bun test` on domain and orchestrator | ATF only, on Script Includes |
| Reuse | Skills, prompts, promoter logic, board views | Most of v2 |
| Effort | Larger up front: new data model, runtime in mcp-on-now, new orchestrator | Smaller up front, but it rewrites the harness, promoter, settings and setup UI anyway, and keeps v1's shape |
| Risk | New code paths, and the runtime change touches chat | Two unproven pieces at once (v2 and the gateway), and v1's design limits stay |

**Recommendation:** rewrite. The integration plan already replaces most of v2's moving parts: the harness, the promoter, settings, the setup UI, the Agent app and the sync. What remains of v2 after it is mainly the board UI, the skills and the card model, and the card model is the part most worth redesigning. With no data on either version and v2 unreleased, the rewrite costs little more than the retrofit and doesn't carry v1's limits forward. Start with M0 in mcp-on-now: the runtime and leases are worth having for chat and MCP clients even if the rewrite stops there.
