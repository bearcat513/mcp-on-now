# Integrating mcp-on-now with Release Center

This note describes how to route Release Center's calls through mcp-on-now. Its calls to target instances and to the model provider would go through mcp-on-now instead of through its own connections and the **Release Center Agent** app (`x_2294806_rcagent`) installed on each development instance. With this change, Release Center runs its agent on the control instance and installs nothing on targets. mcp-on-now becomes the one governed path (policy, audit, transaction log, credential store) for every target call and every model call.

> **Status: design only.** Nothing here has been built or installed. Reviewed on 2026-12-29 against:
> - **v1**: Release Center 1.3.0, scope `x_2294806_relcent`, as migrated to dev295575 (read live with `now-sdk query`)
> - **v2**: Release Center v2 0.0.1, scope `x_1040823_rcv2`, repo `~/local-dev/servicenow/sdk-apps/release-center`, branch `rebuild` (also installed on dev295575)
> - **mcp-on-now**: this repo, branch `release-center` (chat interface commit `2669067`)

**Decisions this plan follows** (2026-12-29):

| Topic | Decision |
|---|---|
| Codebases | Cover both v1 and v2: one target design, then a change list for each ([§8](#8-change-list-v1-x_2294806_relcent), [§9](#9-change-list-v2-x_1040823_rcv2)) |
| Model providers | **Anthropic only.** Release Center's OpenAI path is removed |
| Transport | **One client with two transports.** In-process (a cross-scope Script Include API) when both apps share an instance, and HTTP to the mcp-on-now endpoints when they don't |
| Features that need code on the target | Rebuild them as REST-only mcp-on-now tools. Defer whatever REST can't do, and have the agent use `ask_human` instead |

---

## 1. Summary

- **Today:** the Release Center Controller pushes each decision to the Release Center Agent app on the project's development instance. It does this either locally with GlideRecord, or remotely over OAuth with the Table API (`RCGateway`). That app runs the agent loop and calls Anthropic or OpenAI with keys the Controller copies into the app's `_config` table. It writes to the instance through global helper Script Includes. A job on the Controller pulls the results back every 15 seconds. Separately, `RCPromoter` calls TEST and PROD with its own OAuth connections.
- **Proposed:**
  - Release Center runs the agent loop itself on the control instance, using the `AgentHarness` it already has.
  - Every read or write on a target becomes an mcp-on-now **tool call**, and every model call goes to an mcp-on-now **model gateway** that uses the target's credential alias.
  - Promotions become calls to new `sn_release_*` tools.
  - The Agent app, the sync job, the control/executor roles, per-project OAuth provisioning and the API keys stored on projects are all retired.
- **What it costs:** some features run code on the target today and can't be done over REST:
  - Flow Designer authoring and publishing
  - Capturing reference data into the update set (`capture_data`)
  - Writing ATF tests (needs a spike)
  - Exporting update sets to XML
  - Running every development run in its own pinned update set. mcp-on-now shares one current update set per target account, so development runs on one target account must **take turns**.
- **What it removes:**
  - v1: `RCGateway` (571 lines), `RCLink` (215), `RCProvision` (76), `AgentHarness._callOpenAI` and the provider switch, the "agent sync" job, 18 sync business rules (counting duplicates) plus 4 duplicate "Notify…" rules and the Setup REST API.
  - v2: the same Script Includes and their counterpart rules.

---

## 2. What's on dev295575 today

| # | Finding | Effect |
|---|---|---|
| F1 | v1 is installed with 817 application records. `x_2294806_relcent.role` is `controller` (mapped to `single` internally). It has **no data**: 0 projects, cards, runs, actions, steps, promotions and logs | Nothing needs to be migrated for v1 on this instance |
| F2 | The **Release Center Agent app (`x_2294806_rcagent`) is not installed**. v1's **global helpers are missing** too (`RCUpdateSetWriter`, `RCConnect`, `RCPromotion`, `RCStoryImport`). Only v2's `RC2*` helpers are present, and v1 doesn't call them | As migrated, v1 can't run an agent action. `RCGateway.send` (local) hits a missing table. `ensure_update_set`, `write_record`, the flow tools, promotions and settings saves all call `global.RCUpdateSetWriter`/`RCPromotion`, which don't exist here |
| F3 | Duplicate active business rules in v1: **"Notify and promote in the control instance" ×5** on `_card` (one copy auto-promotes, the others close the story on deploy), "Send the promotion to the control instance" ×4, "Keep the promotion up to date…" ×4, "Keep the run up to date…" ×4 | On a control instance, a deploy closes the story up to 4 times and sends repeated notifications. v2's notes (`_notes/v1 to v2.md` §11) found the same bug. Most of these rules are deleted by this plan anyway |
| F4 | `RCPromoter._retrieve` calls `RCLink.closeRemoteUpdateSet()`, which doesn't exist (v1 and v2) | Promotions are broken in the `control` role. They become `sn_dev_complete_update_set` in this plan |
| F5 | Secrets are stored on `x_2294806_relcent_project` as `anthropic_key`, `openai_key` and `oauth_client_secret` (Password2). `RCGateway.pushConfig` **decrypts the model keys and writes them to the Agent's `_config` table** on every decision, over the Table API for external projects | Removed: keys stay in mcp-on-now credential aliases and never leave the control instance |
| F6 | Environment-specific records were captured in the app: OAuth entity "Release Center: dev486158 - External Dev instance" and its profile, plus the properties `write_instance=workpactd02` and `env_label=Workpact` | They should be removed or reset when the app is cleaned up. The OAuth entity becomes dead with this plan |
| F7 | Connection aliases `x_2294806_relcent.anthropic`, `.openai`, `.test_instance`, `.test_oauth`, `.prod_instance`, `.prod_oauth` | All six are replaced by mcp-on-now target records |
| F8 | Release Center sends `anthropic-version: 2026-10-21`, while mcp-on-now sends `2023-06-01`. Both send the beta header `server-side-fallback-2026-07-01` | The gateway owns these headers. Check which version the features Release Center uses need (`web_search_20260209`, `fallbacks`, `output_config.effort`) before choosing one |
| F9 | v2 has almost the same `AgentHarness` as v1. It adds retries with backoff, fenced `<untrusted>` input, `READ_BLOCKED`, a web-search domain allowlist, and a `run.slot` field (copied from the Agent app, which assigns the slots, and shown on the board). `RCGateway`, `RCLink`, `RCPromoter` and `RCProvision` differ only in the helper names (`RC2*`) and the OAuth `client_credentials` grant | One design fits both: the change lists differ mostly in file locations |

---

## 3. How Release Center calls out today

```
              Control instance (dev295575)                                  Development instance (per project)
┌──────────────────────────────────────────────┐   local: GlideRecord      ┌──────────────────────────────────────┐
│ x_…relcent  board · decisions · stories      │   external: OAuth +       │ Release Center Agent (x_…rcagent)     │
│  action BR ─▶ RCGateway.send ────────────────┼──── Table API ──────────▶ │  _config (model keys!) _card _action  │
│  job (15 s) ◀─ RCGateway.sync ◀──────────────┼──── Table API ─────────── │  AgentHarness loop ─▶ api.anthropic   │
│                                              │                           │                     ─▶ api.openai     │
│  RCPromoter ── OAuth (aliases test/prod) ────┼──▶ TEST / PROD            │  global.RCUpdateSetWriter (pinned     │
│    sn_cicd retrieve · commit · testsuite     │                           │   writes, flows, ATF, export)         │
└──────────────────────────────────────────────┘                           └──────────────────────────────────────┘
```

Every outbound call and what replaces it:

| Caller | Call | Credential today | Through mcp-on-now |
|---|---|---|---|
| `AgentHarness._callModel` | `POST /v1/messages` | alias `.anthropic` (on the Agent: project `anthropic_key`) | Model gateway, using the target's credential alias |
| `AgentHarness._callOpenAI` | `POST /v1/responses` | alias `.openai` / `openai_key` | **Removed** (Anthropic only) |
| `AgentHarness._listModels` | `GET /v1/models` | same | Gateway `models(target)` |
| `AgentHarness._runTool` (reads) | GlideRecord on the Agent's instance | none (runs there) | `sn_describe_table`, `sn_query`, `sn_get_record`, `sn_aggregate` |
| `AgentHarness._runTool` (writes) | `global.RCUpdateSetWriter` on the Agent's instance | none (runs there) | `sn_dev_*` tools ([§5.4](#54-tool-changes)) |
| `AgentHarness._readRemote` | Table API on TEST/PROD | `RCPromoter` OAuth | `sn_query` on the TEST/PROD target |
| `AgentHarness._pingInstance` | Table API `sys_properties` | `RCPromoter` OAuth | `sn_whoami` |
| `RCGateway.Remote` / `.Local` | Table and Attachment API on the Agent's `_card`, `_action`, `_config`, `_run`, `_step`, `_promotion`, `_log` | project OAuth (authorization code, `RCProvision`) | **Removed**: the loop runs on the Controller, so there's nothing to sync |
| `RCLink` (`executor` ⇄ `control`) | Table API on PROD's Release Center tables | alias `.prod_instance`/`.prod_oauth` | **Removed** (single Controller topology) |
| `RCPromoter._api` | `sn_cicd` retrieve, commit, progress, testsuite run/results; Table API for remote update sets, preview problems, ATF results; attachments for screenshots | aliases `.test_*` / `.prod_*` (password or client credentials grant) | `sn_release_*` tools ([§5.5](#55-new-release-toolkit)) |
| `RCPromoter` (local) | `global.RCPromotion.pack`, `RCUpdateSetWriter.closeBatch/runSuite` | none | `sn_dev_complete_update_set`, `sn_release_run_tests` on the dev target |

---

## 4. Target architecture

```
                         Control instance (dev295575)
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Release Center (v1 x_2294806_relcent or v2 x_1040823_rcv2)                             │
│   board · decisions · stories (rm_story here) · notifications · prompts · skills       │
│   AgentHarness: one model turn per event; card tools run here (write_proposal, …)      │
│   RCPromoter: state machine, one step per event                                        │
│   RCMcpClient ─┬─ in-process: x_1040823_mcp_now.McpGateway (Script Include)           │
│                └─ HTTP: /api/x_1040823_mcp_now/mcp/{target}/{profile}, /model/{target} │
│                                    │                                                   │
│ mcp-on-now (x_1040823_mcp_now)     ▼                                                   │
│   McpGateway ─▶ resolveTarget ─▶ buildServer(tools, policy, profile) ─▶ runTool        │
│              └▶ model gateway ─▶ McpAnthropicClient (target's credential alias)        │
│   audit · transaction log · model-call log · correlation id per agent turn             │
└────────────────────────────────────────┬───────────────────────────────┬──────────────┘
                                         │ RESTMessageV2 (Basic/OAuth    │ HTTPS
                                         ▼ profile on the target record) ▼
                  DEV target ─ TEST target ─ PROD target            api.anthropic.com
                  (Table, Stats, Attachment, sn_cicd APIs; nothing installed)
```

What changes in the shape:

- **One topology.** The `single`/`both`/`control`/`executor`/`controller` roles collapse into one: a Release Center on the control instance with three target names per project (DEV, TEST, PROD). "Single instance" means a project whose DEV target has no TEST/PROD targets. The DEV target can even point back at the control instance itself.
- **The loop runs where the board is.** Run and step records are written directly. Nothing is mirrored, so `control_id`, the sync job and the `_config` push go away.
- **mcp-on-now doesn't learn about cards.** It gains a public API, a model gateway and some tools, and knows nothing about Release Center. Card tools (`write_flow`, `write_proposal`, `ask_human`, `write_review`, `finish_development`, `read_skill`) stay in Release Center as local tools that the loop runs without a network call.
- **The loop stays in Release Center.** mcp-on-now's `chat/loop.ts` asks the user to approve each tool call. Release Center gets approval between phases instead (proposal → build → review → promote) and needs budgets per run, `ask_human` pauses and its own prompts. Keeping the loop in Release Center leaves mcp-on-now a gateway. Extracting a shared "agent run" engine into mcp-on-now is possible later, once both loops are stable.

---

## 5. mcp-on-now changes

### 5.1 Public in-process API: `McpGateway`

A new Script Include, `x_1040823_mcp_now.McpGateway`, **accessible from all application scopes**, with the same setup as `McpChatWorker._turn`: resolve the target, check the profile, build the target client, transaction log, audit log and staging, then `buildServer(...)`.

```js
var gw = new x_1040823_mcp_now.McpGateway({
    onBehalfOf: '<sys_user sys_id>',   // who decided (the card action's requested_by)
    correlationId: '<run sys_id>:<turn>', // groups audit/transaction/model rows of one agent turn
    purpose: 'relcenter:development',  // free text, stored on the audit row
});
gw.tools('acmedev', 'dev');                 // → [{name, description, inputSchema}] (same as tools/list)
gw.call('acmedev', 'dev', 'sn_query', {...}); // → {content: string, isError: bool, structured?: object}
gw.message('acmedev', body);                // → Messages API response (see 5.3); throws a typed error
gw.models('acmedev');                       // → model ids the gateway allows for this target's key
gw.health('acmedev');                       // → {ok, as: <agent account>, profiles: [...]}
```

Security, mirroring what the chat worker already does for a job that doesn't run as the user:

- **The calling scope is checked.** `gs.getCallerScopeName()` must be in the new property `x_1040823_mcp_now.trusted_caller_scopes` (for example `x_2294806_relcent,x_1040823_rcv2`). Any other scope gets an error before a target is resolved.
- **The user is checked, not the session.** Release Center's turns run in event script actions, as the v2 integration user or as system. `onBehalfOf` must name an active user with `x_1040823_mcp_now.user` (or `.admin`). That user is the one recorded in the audit and transaction logs and stamped into update sets and work notes (`Requested by: …`, `[via MCP for …]`). This is the same rule as `McpChatWorker._userRefusal`.
- **Target policy applies unchanged.** Allowed, denied and writable tables, denied fields, the read-only switch, write groups, and the rule that the `dev` profile is never served on a Production target.
- **Cross-scope privileges** are declared on the Release Center side for `x_1040823_mcp_now.McpGateway` (v2: `src/fluent/app/privileges.now.ts`). The Script Include's runtime access is limited to what it needs.

### 5.2 HTTP transport

For when Release Center and mcp-on-now are on different instances:

- **Tools:** the existing endpoint, `POST /api/x_1040823_mcp_now/mcp/{target}/{profile}` with JSON-RPC `tools/list` and `tools/call`. No change, apart from honouring the two headers below.
- **Model:** new routes on a new REST API `model` (role `x_1040823_mcp_now.model`):
  - `POST /api/x_1040823_mcp_now/model/{target}/messages`: body as in [§5.3](#53-model-gateway-anthropic-only)
  - `GET /api/x_1040823_mcp_now/model/{target}/models`
- **Identity:** Release Center calls with an OAuth profile for its integration user (v2 already defines `release_center_v2.integration`).
  - `X-MCP-On-Behalf-Of: <user_name>` is honoured only when the caller has the new role `x_1040823_mcp_now.delegate`.
  - `X-MCP-Correlation-Id` from the request is reused instead of generating a new one, so the rows of one agent turn stay together.
- **Timeouts:** the model route holds a synchronous inbound REST transaction for as long as the model call takes. Release Center allows 290 s today. Check the instance's REST transaction quota rules, or cap `max_tokens` and effort so calls finish in time. The in-process path doesn't have this limit.

Release Center chooses the transport with a property, `<scope>.mcp_transport` = `inprocess` | `http`. For HTTP it also needs `<scope>.mcp_base_url` and an OAuth profile alias.

### 5.3 Model gateway (Anthropic only)

Built on `McpAnthropicClient` and `chat/anthropic.ts`:

- **The key comes from the target's credential alias.** This follows the per-target rule: `chat_credential_alias` on the target record, with no global fallback. Release Center sends model calls for a card to its project's **DEV target**, so billing follows the project. Rename the field label from "Chat API key" to "Model API key (credential alias)". The field name stays, so no migration is needed.
- **Request allowlist, so the gateway isn't an open proxy:**
  - `model` must be in `x_1040823_mcp_now.model_allowlist`. The default includes the chat model, `claude-sonnet-5-6`. Release Center's v1 default, `claude-opus-5-5`, is allowed only if added; see the zero-retention note in the chat decisions.
  - Pass through `system`, `messages` and `tools`. Tools are either custom tools with an `input_schema` or `web_search_*`, which must have `allowed_domains`.
  - Also pass `max_tokens` (capped by `x_1040823_mcp_now.model_max_tokens`), `output_config.effort` and `cache_control`.
  - The gateway sets the headers and `fallbacks` itself.
  - Any other top-level key is a 400.
- **Body encoding:** `jsonBody()`, because `${…}` in chat history and scripts would otherwise be dropped by RESTMessageV2.
- **No retries in the gateway**, which matches mcp-on-now's stance. It returns a typed error (`retryable`, `retry_after`) and Release Center's existing re-queue (`_retryLater`, v2) does the waiting.
- **One row per call** in a new table, `x_1040823_mcp_now_model_call`: caller scope, on-behalf-of user, target, model, the four token counts, stop reason, HTTP status, duration and correlation id. It keeps no prompt or response text, the same rule as the audit log. `chat_daily_token_cap` can then cover both chat and Release Center by summing this table, or the cap can be per caller scope (`x_1040823_mcp_now.model_daily_token_cap.<scope>`).
- **Costs stay in Release Center.** The gateway returns `usage`, and `AgentHarness._usage` keeps pricing it for `max_cost`.

### 5.4 Tool changes

Release Center's tools, and what each one becomes:

| Release Center tool | Runs today | Becomes | Work |
|---|---|---|---|
| `describe_table` | GlideRecord, Agent instance | `sn_describe_table` | — |
| `query_records` | GlideRecord | `sn_query` | — |
| `get_record` | GlideRecord | `sn_get_record` | — |
| `count_records` | GlideAggregate | `sn_aggregate` | — |
| `read_remote` (test/prod) | `RCPromoter._table` | `sn_query` on the TEST/PROD target, `default` profile, read only | Release Center picks the target; the model passes `instance` |
| `web_search` | Anthropic server tool | Same, in the gateway request | `allowed_domains` required |
| `read_skill`, `write_flow`, `write_proposal`, `ask_human`, `write_review`, `finish_development` | card / skill table | **Local** in Release Center | — |
| `ensure_update_set` | `RCUpdateSetWriter.ensureUpdateSet` + `joinBatch` | `sn_dev_create_update_set` (+ `role: batch_parent`, `sn_dev_batch_update_sets`) | **Change needed**: see below |
| `write_record` (application file) | `RCUpdateSetWriter.write` (pinned) | `sn_dev_save_artifact` | — |
| `write_record` (data, not captured) | same | `sn_create_record` / `sn_update_record` (target's writable tables) | Writable tables on the DEV target |
| `write_record` + `capture_data: true` | `GlideUpdateManager2.saveRecord` on the target | **Deferred.** There's no REST API to put a non-metadata record into an update set | Agent lists the records in `dev_notes`; a person adds them with *Add to Update Set*, or they're loaded in each environment |
| `delete_record` | `RCUpdateSetWriter.remove` | `sn_dev_delete_artifact` (application files only) | Data deletes are refused, as they are today for records the story didn't make |
| `write_atf_test` | `RCUpdateSetWriter.writeAtfTest` | **Spike:** `sn_dev_save_artifact` on `sys_atf_test` / `sys_atf_step`, then the step inputs (`sys_variable_value`). If they aren't captured with the step, defer | New tool `sn_dev_write_atf_test` only if the spike passes |
| `read_flow` | `RCUpdateSetWriter.flowRead` | **Spike:** read `sys_hub_flow` and the `sys_hub_*_instance_v2` tables over the Table API. If the step values are stored compressed, defer | Possible `sn_dev_read_flow` |
| `flow_copy`, `flow_set_input`, `flow_add_step`, `flow_remove_step`, `flow_set_stages`, `flow_publish` | `RCUpdateSetWriter` | **Deferred.** v2 already returns an error that sends the agent to `ask_human` | — |
| `check_work` | `_auditAll` (captures + Default leaks) | `sn_dev_review_update_set` (captures, Default, collisions) | — |
| `list_changes` / `read_change` | local `sys_update_xml` | `sn_dev_review_update_set` / `sn_get_record` on `sys_update_xml` (payload) | `sys_update_xml` allowed on the DEV target |

**`sn_dev_create_update_set` needs a mode without a story on the target.** Today it calls `resolveStory()`, which requires the story in the **target's** `rm_story` (the mcp-on-now model: stories are synced from production to the target). In Release Center, the story lives on the **control** instance, and imported cards have no `rm_story` at all. Add:

- optional `story_ref: {number, title, requested_by}`, used instead of the target lookup (the update set description names it the same way)
- optional `name`, validated (`^[A-Za-z0-9_ .-]{5,80}$`), so Release Center keeps its convention `<PREFIX>_<STORY>_<Short_Description>_v<N>`. It tracks update sets by name across reworks and promotions. The default stays `<STORY> - <scope> - <title>`.

**Release Center's write guards move into target policy.** `SECRET_TABLE`, `WRITE_BLOCKED`, `BLOCKED_TABLES`, `READ_BLOCKED` (v2) and `SECRET_FIELD` become denied tables and denied fields on the target records, or a `relcenter` profile ([§5.6](#56-profiles)). mcp-on-now's dev toolkit already denies credential tables and ACL writes. Keep Release Center's checks too, as a cheap first check before a round trip. mcp-on-now's policy is the one that's enforced.

**Shared context: one development run per target account at a time.** mcp-on-now switches scope and update set through the agent account's `sys_user_preference` rows. Release Center today pins each write to its run's update set in-process, so two cards can build at once. With mcp-on-now, two concurrent development runs on one target account would move each other's current update set. Options:

1. **Serialize (recommended first).** Today the Agent app assigns **agent slots**; the Controller only copies `run.slot` and shows it on the board (`RCBoard`). Move that queue into `AgentHarness`, with one development slot per DEV target. Discovery and review only read, so they can run in parallel.
2. **One target record per agent account.** For example, `acmedev-a` and `acmedev-b`: same URL, different Basic auth profiles. A project lists several DEV targets, and each one is a slot.
3. Later: pass `update_set_sys_id` explicitly on every write. `sn_dev_save_artifact` already accepts it, but it still switches the shared preference to capture, so this doesn't remove the race on its own.

### 5.5 New release toolkit

Promotions keep using official APIs: `sn_cicd` and the Table API. They move into tools so they get the same policy, audit and credentials. This is a new toolkit, `release`, with write group `release`:

| Tool | API on the target | Used for |
|---|---|---|
| `sn_release_retrieve` | `POST /api/sn_cicd/update_set/retrieve?update_set_id&update_source_id&auto_preview=true`; first deletes a stale uncommitted `sys_remote_update_set` copy | TEST pulls from DEV, PROD pulls from TEST |
| `sn_release_status` | `sys_remote_update_set` state + `sys_update_preview_problem` (unresolved) + `GET /api/sn_cicd/progress/{id}` | Preview polling and problems |
| `sn_release_commit` | `POST /api/sn_cicd/update_set/commit/{remote_sys_id}?force_commit=false` | Commit after a clean preview |
| `sn_release_local_set` | `sys_update_set` where `remote_sys_id=…` | The update set TEST made, which is PROD's source |
| `sn_release_run_tests` | `POST /api/sn_cicd/testsuite/run?test_suite_sys_id` | Story ATF suite on TEST, or on DEV for single-instance projects (replaces `runSuite`) |
| `sn_release_test_results` | `GET /api/sn_cicd/testsuite/results/{id}` + `sys_atf_test_result` + screenshot attachment ids | Evidence for the card |

- **Production:** the `release` profile is the **only** profile with writes that a Production target may serve. It serves only these tools, and only when the target's write tools include `release`. Everything else on PROD stays read only. This narrows today's arrangement, where `RCPromoter` holds a PROD OAuth token with no policy around it.
- **Screenshots** (binary) need the staging route. Add `McpGateway.copyAttachment(target, attachmentSysId, table, sysId, fileName)`. It runs `saveResponseBodyAsAttachment` straight onto the Release Center card. **Spike:** writing an attachment from mcp-on-now's scope onto another scope's table. If that's refused, return the target's attachment links instead.
- **Update Sources** (`sys_update_set_source`, TEST→DEV and PROD→TEST) are still configured on the targets. They're platform configuration, not an installed app. The `<scope>.test_update_source` and `<scope>.prod_update_source` properties move to the project, as fields `test_update_source` and `prod_update_source`.
- **The target agent account needs** `sn_cicd.sys_ci_automation` and the rights to preview and commit update sets on TEST and PROD.

### 5.6 Profiles

| Release Center use | Target | Profile | Tools |
|---|---|---|---|
| Discovery, promotion review | DEV | `default` (or a new `relcenter-read`) | Core reads |
| Development | DEV | `dev` | Core reads + `sn_dev_*` (now at most 21 per profile: check the count after adding tools) |
| Code review | DEV | `dev`, with Release Center offering only the read tools to the model | `sn_dev_review_update_set`, reads |
| `read_remote` | TEST, PROD | `default`, read only | Core reads |
| Promotion, tests | DEV, TEST, PROD | `release` (new) | `sn_release_*`, `sn_dev_complete_update_set` |

### 5.7 Size

| Item | Size |
|---|---|
| `McpGateway` (tools, call, health) + trusted-scope and on-behalf-of checks + tests | M |
| Model gateway (`message`, `models`), model-call table, allowlist, HTTP `model` API, role | M |
| HTTP: `X-MCP-On-Behalf-Of`, incoming correlation id, `delegate` role | S |
| `sn_dev_create_update_set`: `story_ref`, `name` | S |
| `release` toolkit (6 tools) + profile + Production rule + tests against `mock-servicenow.ts` | L |
| Spikes: ATF writing, flow reading, cross-scope attachment copy, REST quota for the model route | S each |

---

## 6. Release Center changes (v1 and v2)

### 6.1 Data model

| Table | Add | Remove |
|---|---|---|
| `_project` | `dev_target`, `test_target`, `prod_target` (target names: strings validated through `McpGateway.health`, since the target table isn't readable from another scope), `test_update_source`, `prod_update_source` | `mode`, `executor_url`, `oauth_client_id`, `oauth_client_secret`, `oauth_profile`, `agent_sync`, `anthropic_key`, `openai_key`, `provider`, `openai_model`, `openai_model_discovery`, `openai_price` |
| `_run` | `correlation_id`, `target` | `provider`, `control_id` |
| `_action`, `_card`, `_promotion`, `_log`, `_step` | — | `control_id` (and on `_card`: `session`; keep `update_set_ids`) |
| Properties | `mcp_transport`, `mcp_base_url` (HTTP only) | `provider`, `openai_model`, `openai_price`, `test_client_id`, `prod_client_id`, `executor_url`, `write_instance`, `role` (or fix it to one value), `test_update_source`, `prod_update_source` |
| Aliases | `mcp_oauth` (HTTP transport only) | `anthropic`, `openai`, `test_instance`, `test_oauth`, `prod_instance`, `prod_oauth` |

`write_instance` was the guard that "this is the development instance". It becomes "the project has a DEV target whose profile list includes `dev`".

### 6.2 New Script Include: `RCMcpClient`

```js
var RCMcpClient = Class.create();
RCMcpClient.prototype = {
    initialize: function (opts) { // {onBehalfOf, correlationId, purpose}
        this.t = gs.getProperty(S + '.mcp_transport', 'inprocess') == 'http' ? new RCMcpClient.Http(opts) : new RCMcpClient.InProcess(opts);
    },
    tools: function (target, profile) { return this.t.tools(target, profile); },
    call: function (target, profile, name, args) { return this.t.call(target, profile, name, args); },
    message: function (target, body) { return this.t.message(target, body); },
    models: function (target) { return this.t.models(target); },
    health: function (target) { return this.t.health(target); }
};
// InProcess: new x_1040823_mcp_now.McpGateway(opts)
// Http: RESTMessageV2 + OAuth profile; JSON-RPC tools/call to /mcp/{target}/{profile}; /model/{target}/messages;
//       bodies escaped for ${…} (the same fix RCGateway.Remote._call already has)
```

Each turn caches `tools/list` per profile, so tool definitions stay byte-identical across turns and prompt caching keeps working.

### 6.3 `AgentHarness`

- **`turn()`:** pick the target and profile from the run's kind and the card's project ([§5.6](#56-profiles)). Build the tool list as **mcp tools** (from `RCMcpClient.tools`, filtered to an allowlist per kind) **plus local card tools**. Send `message()` to the DEV target. `correlation_id` = `<run>:<turn>`.
- **`_runTool()`:** local card tools are unchanged. Anything named `sn_*` goes to `RCMcpClient.call(...)`, and its `content` is the tool result. `MAX_RESULT` clipping stays.
- **Tool names the model sees:** use mcp-on-now's names (`sn_query`, `sn_dev_save_artifact`, …) instead of an alias layer, so schemas and validation have one source. That means updating:
  - the system prompts (`_system`, `_systemDev`, `_systemReview`, `_systemPromotion`)
  - the briefs (for example *"call ensure_update_set with exactly that name"* in `answer()`)
  - 7 skills that name the old tools: `update-sets`, `release-center-agent`, `reference-data`, `flow-designer`, `service-catalog`, `employee-center`, `domain-separation`. `capture_data` and the flow tools need rewording to "not available: ask_human".
- **Removed:** `_callOpenAI`, the provider switch in `turn()` and `_setProvider`, the OpenAI half of `_listModels`, `_readRemote` (becomes `sn_query`), `_pingInstance` (becomes `health`), the `write_instance` checks, and the local GlideRecord read tools (`_query`, `_get`, `_count`, `_describeTable`, `_checkTable`, `_safeFields`, `_row`).
- **Kept:** event per turn, budgets (`max_turns`, `max_cost`), `ask_human` waiting, the step log, `_usage` pricing, v2's retry/backoff (now driven by the gateway's `retryable`/`retry_after`), v2's `<untrusted>` fencing.
- **`handles()` / "Record the decision":** every agent action now runs in this instance's harness. The `runner = Release Center Agent` branch and `RCGateway.isAgentAction` go away.
- **`test_connection`:** becomes `health()` on each of the project's targets, plus `models()` on the DEV target.

### 6.4 `RCPromoter`

- The state machine is unchanged (`queued → loaded → previewing → committing → testing → done | problems | failed`, one event per step).
- `_api`, `_table`, `_count`, `_accessToken` and `_conn` are replaced with `RCMcpClient.call(<test|prod target>, 'release', 'sn_release_*', …)`.
- The local close (`RCPromotion.pack`, `closeBatch`) becomes `sn_dev_complete_update_set` on the DEV target. For a batch, it's called on the batch parent.
- Local suite runs (`runSuite`, `sys_atf_schedule`) become `sn_release_run_tests` on the DEV target. Single-instance projects and multi-instance projects now test the same way.
- `_screenshots` uses `copyAttachment`, or links if the spike fails.
- When a promotion stops, `startPromotionReview` runs as before. The review reads DEV through the `default` profile.

### 6.5 Retired

| Piece | v1 | v2 |
|---|---|---|
| Release Center Agent app on targets | `x_2294806_rcagent` + 12 cross-scope privileges to it | same (`privileges.now.ts`) |
| `RCGateway` (send, pushConfig with keys, sync, Local/Remote transports, remote update sets, export) | Script Include | `RCGateway.server.js` |
| `RCLink` (control ⇄ executor) | Script Include | `RCLink.server.js` |
| `RCProvision` (per-project OAuth authorization code, Agent version check) | Script Include | `RCProvision.server.js` |
| Job "Release Center - agent sync" (every 15 s) | `sysauto_script` | `events.now.ts` / `jobs/handlers.ts` |
| Business rules that push to the control instance or the Agent | 18 records, with duplicates (F3); the 4 extra "Notify…" copies go in the clean-up | `business-rules.now.ts`, `business-rules/sync.ts` |
| Setup REST API (`/setup/status`, `/setup/settings`), used by an executor to configure its control instance | `sys_ws_definition` "Release Center Setup" | `setup-api.now.ts`, `api/setup/handlers.ts` |
| Global helpers **on targets** | (were required on every DEV instance) | — |

Some global helpers are still needed **on the control instance only**: `saveSetting` (settings update set) and `RCStoryImport` (spreadsheet import). Release Center still uses them there. They never need to be on a target.

### 6.6 Kept as is

Board and UI, cards and decisions, approvals, email notifications, backlog sync and delivery to the story (`RCStories`, local `rm_story` on the control instance), skills, the dashboard and story import.

---

## 7. Feature parity

| Feature | After | Note |
|---|---|---|
| Discovery (read DEV, web search, proposal, flow, questions) | ✅ same | Read through mcp-on-now policy |
| Development: application files in pinned update sets, batches across scopes | ✅ with change | Shared context: one development run per DEV target account ([§5.4](#54-tool-changes)) |
| Development: reference data captured in the update set | ❌ deferred | No REST route into `sys_update_xml` for data records |
| Development: Flow Designer authoring/publishing | ❌ deferred | Already off in v2 |
| Development: ATF test written by the agent | ⚠️ spike | Test steps as text still go to the card and story |
| Code review | ✅ same | `sn_dev_review_update_set` adds collision checks |
| Promotion DEV→TEST→PROD with preview and problem review | ✅ same | Now audited, and PROD access limited to the `release` profile |
| Story ATF run and evidence | ✅ with change | CI/CD everywhere; screenshots need the attachment spike |
| Export update set to XML | ⚠️ changed | Link to the update set on the DEV target, where people use the platform's *Export to XML* |
| OpenAI | ❌ removed | By decision |
| Several projects, each on its own DEV instance | ✅ simpler | A project names target records instead of an OAuth-connected Agent |
| Per-user identity on the target | ⚠️ same as mcp-on-now | Service account per target. The person is stamped into update sets and work notes, not into `sys_created_by` |

---

## 8. Change list: v1 (`x_2294806_relcent`)

As migrated, v1 can't run agent work on dev295575 (F2). Because of that, the cleanest v1 route is to apply this plan **instead of** installing the missing Agent app and global helpers.

### 8.1 Pros and cons

Compared with the alternative: getting v1 working as it was designed, by installing the Release Center Agent app and the global helpers on each development instance (and the helpers on the control instance).

**Pros**

| # | Pro | Why it matters for v1 |
|---|---|---|
| P1 | **Nothing is installed on targets** | v1 needs the Agent app (pinned at 1.0.13, with a version check on every decision) plus global-scope helpers on every DEV instance. The helpers' source isn't available: it's not in the v1 update set, and v2 had to rewrite them from the call sites. A clone-down from production can't wipe an app that isn't there, and upgrades happen on one instance |
| P2 | **API keys stay on the control instance** | Fixes F5. Today `RCGateway.pushConfig` decrypts `anthropic_key`/`openai_key` and writes them into the Agent's `_config` table on every decision. With this plan they stay in a credential alias that only the gateway reads |
| P3 | **One audit trail** | Every target call and model call gets audit, transaction and model-call rows under one correlation id and the person who decided. Today the Agent writes on the target through GlideRecord with no central log. `RCPromoter` holds a TEST/PROD OAuth token, and nothing records what it does with it |
| P4 | **Policy is enforced outside Release Center's own code** | Allowed and denied tables and fields, the read-only switch, write groups, and "no `dev` profile on Production" are set per target and enforced by mcp-on-now. Today the only guards are v1's regexes (`SECRET_TABLE`, `WRITE_BLOCKED`), which run inside the Agent on the target |
| P5 | **A much simpler v1** | Five instance roles become one. `RCGateway`, `RCLink`, `RCProvision` (862 lines), the sync job, the 18 sync rules and the Setup REST API go away. That also removes the duplicate rules (F3), the missing `closeRemoteUpdateSet` (F4) and the `control_id` mapping between mirrored records |
| P6 | **No sync lag** | Runs, steps and card changes are written directly, instead of being pulled every 15 seconds. The job also stops polling every project's instance when nothing is happening |
| P7 | **Tested code instead of untested code** | The mcp-on-now tools have 221 `bun test` cases and were validated against the test stories on `workpactd05`. v1 has 12 single-step ATF tests and no tests for the helpers |
| P8 | **One target set-up for every client** | The same target record serves Claude Code (MCP), the chat page and Release Center: one place to set credentials, tables and write switches |
| P9 | **Promotions get narrower access to PROD** | The `release` profile allows only the `sn_release_*` tools on Production. Today's PROD token can do anything its account can |

**Cons**

| # | Con | Why it matters for v1 |
|---|---|---|
| C1 | **The work is probably done twice** | v1 is an update-set app edited on the instance: there's no repo, no build and no unit tests, and changes go through Studio or `sn_dev_save_artifact`. v2 is rebuilding the same app in Fluent. The same `AgentHarness`, `RCPromoter`, settings and skills changes would have to be made in both, and v1's copy would be thrown away once v2 replaces it. v1 also has no data on dev295575 (F1), so no users depend on it here |
| C2 | **Features are lost** | Flow Designer authoring (6 tools) and `capture_data` are deferred. ATF test writing depends on a spike. Export to XML becomes a link. OpenAI is removed. A v1 user who relied on any of these loses it |
| C3 | **One development run per target account** | v1 pins each run's writes in-process, so several cards can build on one DEV instance at once. mcp-on-now shares one current scope and update set per agent account. Today the Agent app queues runs into slots; with it gone, v1 needs a new queue in `AgentHarness`, or several target records per instance |
| C4 | **Slower agent turns** | A tool call that was an in-process GlideRecord on the target becomes one or more REST calls from the control instance. `sn_dev_save_artifact` makes about 10–15 outbound calls per write. A 40–60 turn development run makes hundreds of them |
| C5 | **More load and higher stakes on the control instance** | Every project's agent loop runs there now, with model calls of up to 290 s each holding a worker, along with the credentials for every target. Today the loops run on each project's DEV instance |
| C6 | **A new dependency between apps** | v1 depends on another app's version, its tool names and schemas, a cross-scope privilege and the `trusted_caller_scopes` property. Renaming a tool or changing a schema in mcp-on-now changes v1's prompts and skills. The 21-tools-per-profile cap limits what can be added |
| C7 | **Prompts and skills have to be rewritten and the agent re-checked** | Tool names change (`query_records` → `sn_query`, …), which touches 4 system prompts, the briefs and 7 skills. Each change can alter how the agent behaves, so discovery, development and review need checking again on real stories |
| C8 | **mcp-on-now has to allow writes on Production** | The `release` profile is narrow, but it's the first exception to the rule "Production targets never get writes beyond the generic, approved ones". It has to be reviewed as such |
| C9 | **Identity is no better** | It's still one account per target, with the person stamped into update sets and work notes, not into `sys_created_by`. mcp-on-now has no per-user outbound OAuth yet, so this plan doesn't fix it |

**Verdict for v1:** the pros are about the design, and v2 gets all of them. The con specific to v1 is C1, and it outweighs the rest: the integration means rewriting code that v2 is about to replace, and no one on dev295575 is using it. Recommendation:

- Limit v1 to the clean-up in step 1 below (F3, F6), so it does no harm while it's installed.
- Build the integration in v2 only.
- Do the full v1 change list only if v1 has to stay in service somewhere, for example on another instance with live cards, until v2 ships.

### 8.2 Steps

1. **Clean up first.**
   - Deactivate or delete the duplicate business rules (F3). After step 6 only "Record the decision", "Log the decision", "Log the outcome", "Run the decision in ServiceNow", "Notify when a promotion stops" and **one** card "Notify…" rule are left. That rule notifies and, after a deploy, closes the story.
   - Remove the dev486158 OAuth entity and its profile, and reset `write_instance`/`env_label` (F6).
2. **Tables:** the dictionary changes in [§6.1](#61-data-model) on `x_2294806_relcent_project`, `_run` and the `control_id` columns.
3. **New Script Include** `RCMcpClient`, plus a cross-scope privilege for `x_1040823_mcp_now.McpGateway`.
4. **`AgentHarness`** (`eca0134983e09f503e40c670ceaad319`): as [§6.3](#63-agentharness).
5. **`RCPromoter`** (`095f1f4d83649f503e40c670ceaad3f0`): as [§6.4](#64-rcpromoter). Also fixes F4.
6. **Delete** `RCGateway`, `RCLink` and `RCProvision`, the "agent sync" job, the 18 sync rules, the Setup REST API, the six aliases and the 12 privileges to `x_2294806_rcagent`.
7. **`RCSettings`:** drop the OpenAI, OAuth, executor and role settings. Add the three targets per project and the transport.
8. **Skills** (`x_2294806_relcent_agent_skill`, 7 records): tool names.
9. **The Setup portal widget** (`rc_setup`): replace "connect the development instance / install the Agent" with "choose DEV/TEST/PROD targets" (calls `health`).

## 9. Change list: v2 (`x_1040823_rcv2`)

### 9.1 Pros and cons

Compared with finishing v2 as it's designed on the `rebuild` branch, where the Controller talks to the Release Center Agent app (`x_2294806_rcagent`) on each development instance and calls the `RC2*` global helpers. Many points are the same as for v1 (§8.1); this table covers what's different, or weighs more, for v2.

**Pros**

| # | Pro | Why it matters for v2 |
|---|---|---|
| P1 | **v2 never needs its own Agent app** | v2 still sends decisions to **v1's** Agent app: the `x_2294806_rcagent` scope, with 12 privileges whose target scope sys_id is still on the "must be checked" list. Without this plan, v2 has to depend on a v1 companion app, or build and maintain a v2 Agent: another Fluent app, its versioning, and installing it on every DEV instance. With this plan, there's nothing to build or install there |
| P2 | **The riskiest untested code leaves the critical path** | The `RC2*` helpers were written without the v1 source, and the migration status lists each of their paths as "test on an instance": pinning, the ATF writer, local suite runs, export, OAuth. With this plan the agent's writes go through mcp-on-now's dev toolkit, which has tests and has already been validated on `workpactd05`. Only `saveSetting` and `RC2StoryImport` stay, and they run on the control instance only |
| P3 | **The timing is right** | v2 is at 0.0.1 on a branch with two commits, with no users and no data. Changing its tables, settings and setup screens now costs a code change, not a data migration. After it ships, the same change means migrating projects that already have OAuth connections and keys |
| P4 | **Same owner, same tooling** | mcp-on-now and v2 share the vendor prefix `x_1040823`, the SDK (4.15) and the repo layout, and you own both. `trusted_caller_scopes`, the cross-scope privilege and releasing the two together are all under your control. v2 already has the pieces the gateway expects: an integration user (`release_center_v2.integration`) to act for people, and retries with `retry-after` to pair with the gateway's `retryable` |
| P5 | **Less is lost than in v1** | v2 already turned the six flow tools off ("Flow editing is not in v2 yet"), so the biggest deferred feature costs v2 nothing new |
| P6 | **Keys, audit and policy, as for v1** | §8.1 P2–P4 and P9 apply as they are: no keys in the Agent's `_config` table, one audit trail, policy enforced per target, and narrower access to PROD |
| P7 | **Less code to finish and support** | `RCGateway`, `RCLink` and `RCProvision` (870 lines in v2), `business-rules/sync.ts`, the sync job, the setup API, the OAuth parts of `RC2Connect`, and most of `RC2UpdateSetWriter` (652 lines) go away before they're ever released |
| P8 | **A single-instance project needs nothing installed either** | v2 throws "the Release Center Agent is not installed on this instance" for a local project without the Agent. With this plan, a local project is a DEV target that points at the control instance itself |

**Cons**

| # | Con | Why it matters for v2 |
|---|---|---|
| C1 | **Two unproven pieces at once** | v2 hasn't been through its own "must be checked on an instance" list yet, and the gateway, model API and release toolkit don't exist yet. Doing both together makes failures harder to pin down: is it v2 or mcp-on-now? §10 builds mcp-on-now first and starts Release Center with read-only discovery to keep the two apart |
| C2 | **v2 features that were built get removed** | The ATF writer, local test runs, `capture_data` (named 7 times across 5 skills, including `reference-data` and `update-sets`), export through the Agent's `_rc_export.do` page, the OAuth connect flow in setup, and the OpenAI settings and UI. Some of that work is thrown away, and ATF writing depends on a spike |
| C3 | **The new React setup and settings views are reworked** | `src/client/views/setup` and `views/settings` were just built around "connect the DEV instance, install the Agent, enter keys". They have to change to "choose DEV/TEST/PROD targets", which also means a new way to check targets, because the target table isn't readable from v2's scope |
| C4 | **Policy disagreements between the apps** | v2 deliberately stops the agent reading `sys_journal_field`, `sys_audit`, `sys_email`, `syslog` and others (`READ_BLOCKED`), while mcp-on-now serves `sn_get_journal` to every client. Denying those tables on the target record would take them away from Claude Code and chat users of the same target too. So a `relcenter` profile is needed, and the two apps' rules have to be kept in step |
| C5 | **One development run per target account** | As for v1 (§8.1 C3). The slot queue that lives in the Agent app today has to be rebuilt in `AgentHarness` |
| C6 | **Slower turns and a busier control instance** | As for v1 (§8.1 C4, C5): REST round trips instead of in-process GlideRecord, and every project's model calls run on the control instance |
| C7 | **v2's releases are tied to mcp-on-now's** | Tool names and schemas become part of v2's contract (prompts, the tool allowlist per run kind, 7 skills). The `MAX_TOOLS_PER_PROFILE` cap of 21 applies to any `relcenter` profile. Installing v2 now also means installing mcp-on-now on the control instance, though nothing more on any DEV instance |
| C8 | **The control instance is a target of itself** | A project local to the control instance gives mcp-on-now's `dev` profile write access to the instance that hosts both apps. Deny the `x_1040823_mcp_now` and `x_1040823_rcv2` scopes (and the global helpers) on that target record, or the agent could change the apps it runs in |
| C9 | **Production writes and identity, as for v1** | §8.1 C8 and C9: the `release` profile is the first write exception on Production, and people are stamped into what's written, not recorded as `sys_created_by` |

**Verdict for v2:** do it, and do it before v2 ships. The cons are real but mostly one-off costs: rework of screens and features that have just been built (C2, C3), a policy profile (C4) and a queue (C5). The pros remove things v2 would otherwise have to carry from now on: a companion app on every DEV instance, helpers written without the original source, and model keys copied across instances. Two things to watch:

- **C1 (sequencing):** follow §10 so each failure is easy to trace to one app.
- **C2 (`capture_data` and ATF writing):** decide them early (open question 5 and the ATF spike), because they're the only cons that change what the agent can deliver.

### 9.2 Files

The same steps in the rebuild's files:

| Step | Files |
|---|---|
| Tables | `src/fluent/tables/project.now.ts`, `run.now.ts`, `action.now.ts`, `card.now.ts`, `promotion.now.ts`, `log.now.ts`, `step.now.ts` |
| Client | new `src/fluent/logic/script-includes/RCMcpClient.server.js` + registration in `script-includes.now.ts`; privilege in `src/fluent/app/privileges.now.ts` (replacing the 12 to the Agent) |
| Harness | `src/fluent/logic/script-includes/AgentHarness.server.js` (new slot queue, moved from the Agent app: one development slot per DEV target; `RCBoard` already shows `run.slot`) |
| Promoter | `RCPromoter.server.js` |
| Retire | `RCGateway.server.js`, `RCLink.server.js`, `RCProvision.server.js`, `src/server/business-rules/sync.ts`, the sync rules in `business-rules.now.ts`, the agent-sync job in `events.now.ts` / `src/server/jobs/handlers.ts`, `src/fluent/api/setup-api.now.ts` + `src/server/api/setup/handlers.ts`, the aliases in `src/fluent/app/aliases.now.ts` |
| Settings and setup UI | `RCSettings.server.js`, `RCBoard.server.js` (`setup()`), `src/server/api/ui/handlers.ts`, `src/client/views/setup` and `views/settings` (targets instead of Agent install and OAuth connect) |
| Properties | `src/fluent/app/properties.now.ts` |
| Skills | `src/fluent/skills/html/*.html` (7 files) |
| Global helpers | `global-helpers/`: drop everything only targets needed (`write`, `remove`, `ensureUpdateSet`, `joinBatch`, `closeBatch`, `reopen`, `writeAtfTest`, `flowRead`, `runSuite`, `exportUpdateSet`, `RC2Promotion`, the `RC2Connect` provider/OAuth parts). Keep `saveSetting` and `RC2StoryImport` |
| Tests | `src/fluent/tests/atf.now.ts`: drop the tests that cover the Agent and the helpers. Add ATF for the client (in-process path against a PDI target) |

`answer()` on a stopped promotion reopens the update set with `RCUpdateSetWriter.reopen` today. Do that with `sn_update_record` on `sys_update_set` (`state=in progress`) on the DEV target, or add `reopen` to `sn_dev_complete_update_set`.

---

## 10. Order of work

1. **mcp-on-now, without Release Center:**
   - `McpGateway` (tools, call, health)
   - model gateway, model-call log
   - `sn_dev_create_update_set` (`story_ref`, `name`)
   - unit tests

   Deploy to dev295575. Smoke test it with `now-sdk exec` from a scratch scope listed in `trusted_caller_scopes`.
2. **Spikes:**
   - REST quota for the model route
   - cross-scope `copyAttachment`
   - ATF step inputs over REST
   - flow reading over REST
   - the anthropic-version header (F8)
3. **Release Center discovery only:** `RCMcpClient` (in-process), `AgentHarness` reads and model calls. Run a discovery on a test card against `workpactd05`. Check the audit, transaction and model-call rows under one correlation id.
4. **Development:** dev toolkit mapping, one development slot per target, skills rewording. Build a small story end to end on `workpactd05`.
5. **Release toolkit**, then `RCPromoter` on top of it. Promote to a TEST target.
6. **Retire** the Agent path, sync and roles ([§6.5](#65-retired)). Do this in v2 first, then in v1 if v1 is kept.
7. **HTTP transport**, tested by pointing Release Center on one PDI at mcp-on-now on another.

## 11. Open questions

1. **Keep v1 at all?** v1 has no data on dev295575 and can't run there without its helpers. If v2 replaces it, the v1 work could be limited to steps 1–2 of [§8](#8-change-list-v1-x_2294806_relcent) (clean-up), with the integration built only in v2.
2. **Per-user identity on targets.** `RCProvision` used OAuth authorization code: a person allowed the Controller on each DEV instance, but every call then ran as that one person. mcp-on-now's service account per target is equivalent. Per-user outbound OAuth is deferred in mcp-on-now. Is the stamped attribution enough for Release Center's users?
3. **Model defaults.** Release Center v1 defaults to `claude-opus-5-5`, and mcp-on-now chat to `claude-sonnet-5-6`. Which models go in `model_allowlist` for Release Center, and is one daily cap shared between chat and Release Center, or one per scope?
4. **How many DEV accounts per target.** Is one development run at a time per DEV instance acceptable, or should targets come with two or three agent accounts (slots)?
5. **Reference data.** Is "listed in dev notes, added by a person" acceptable for `capture_data` stories (locations, departments, cost centers, articles)? If not, the only routes are code on the target or an unofficial endpoint.
6. **One app or two?** Merge v2 into mcp-on-now, keep two apps in two repos, or keep two apps built from one repo? See [§12](#12-alternative-merge-v2-into-mcp-on-now).

---

## 12. Alternative: merge v2 into mcp-on-now

The plan above keeps two apps and connects them through `McpGateway`. The alternative is to move v2 into `x_1040823_mcp_now`: one scope, one repo, one version. v2 is at 0.0.1 with no data, so this is the cheapest time to choose.

### 12.1 What a merge looks like

- **Renames.** v2's tables, roles, properties, events, ACLs, REST APIs and UI page are renamed from `x_1040823_rcv2_*` to `x_1040823_mcp_now_*`. For example, `x_1040823_rcv2_card` becomes `x_1040823_mcp_now_rc_card`, and the board moves to `x_1040823_mcp_now_relcenter.do`. The email links (`rc_email`) and `RCGlobals.MODULE` follow. This is about 120 source files: mechanical work, but large.
- **Target references.** The project's `dev_target`, `test_target` and `prod_target` become real references to `x_1040823_mcp_now_target`, not strings checked through `health()`.
- **No gateway API.** `AgentHarness` calls `buildServer(...)`/`runTool` and `McpAnthropicClient` directly, the way `McpChatWorker` does. `McpGateway`, `trusted_caller_scopes`, the cross-scope privilege, `RCMcpClient` and its HTTP transport aren't needed. A `delegate` role and the HTTP model API are only needed if some other app wants them.
- **The global helpers stay separate.** A scoped app can't contain global Script Includes, so "everything in one scope" stops at `saveSetting` and the story import. Either keep a small global app for those two, or find scoped equivalents. That needs checking: the story import uses `GlideImportSetLoader`/`GlideImportSetTransformer`, and settings capture uses `GlideUpdateSet`.

### 12.2 Pros

| # | Pro | Detail |
|---|---|---|
| P1 | **No contract between apps** | Tool names, schemas, prompts and skills change in the same commit, and `bun test` covers them together. §9.1 C7 (releases tied to mcp-on-now's tool names) goes away |
| P2 | **Less integration code** | No `McpGateway`, `RCMcpClient`, trusted-scope check, cross-scope privilege or second transport: roughly the M item of §5.7 and §6.2 disappear |
| P3 | **One model layer** | Chat and Release Center share `chat/anthropic.ts`, `McpAnthropicClient`, the per-target key, the model allowlist, the model-call log and one daily cap, so the caps question (open question 3) has one answer |
| P4 | **One concurrency lock for the shared dev context** | The `dev` profile in **chat** already has the same "one developer per target account" problem as Release Center's development runs (§5.4). A single lock per target record, in one app, protects chat, MCP clients and Release Center from each other. With two apps, this lock needs a shared table or API |
| P5 | **One policy** | v2's `READ_BLOCKED` and write guards become a `relcenter` profile in `profiles.ts`, next to the others, with the 21-tool test. §9.1 C4 is solved in one place |
| P6 | **v2's logic can move into tested modules** | v2's server code (about 6,000 lines, mostly `.server.js` Script Includes) has no unit tests, only ATF. In mcp-on-now, the agent loop, tool mapping and promotion state machine can be TypeScript modules under `bun test` with `mock-servicenow.ts`, like the chat loop |
| P7 | **One install, one version, one set of roles** | You install and upgrade one app on the control instance. There's one integration user, and Release Center's roles (`viewer`, `approver`, `admin`) sit next to `user`, `chat` and `admin` |

### 12.3 Cons

| # | Con | Detail |
|---|---|---|
| C1 | **The security boundary becomes a convention** | This is the main con. mcp-on-now holds credentials for every target. With two apps, the platform enforces the boundary: Release Center can only reach targets through `McpGateway`, which checks the caller scope, the user and the target policy. In one scope, any Release Center code, such as a board REST handler, a business rule or an import transform, can call `McpTargetClient` or read a credential alias directly, and only code review stops it. The amount of code inside the credential boundary grows from about 7,000 lines (mcp-on-now's server modules and Script Includes) to about 13,000, including UI APIs that take browser input |
| C2 | **Admin rights are no longer separate** | Whoever administers or develops Release Center (projects, skills, notifications, the board) is now an admin or developer of the app that holds target credentials and policy. With two apps, a Release Center admin needn't be an MCP admin |
| C3 | **The gateway can't be installed alone** | Anyone who wants only the MCP endpoint or chat also gets cards, a 1-minute backlog sync job, notifications, a dashboard, story import (System Import Sets dependency) and an optional `rm_story` dependency. Every Release Center fix is a new version of the gateway, re-installed on the control instance |
| C4 | **The front ends clash** | mcp-on-now's chat uses React 18.2 with custom components. v2 uses React 19 with Mantine 9 and `@servicenow/isomorphic-rollup`. One `package.json` means one React version: the chat moves to React 19, or the board moves back to 18 (check Mantine 9's peer range first). The two client builds also have to share one SDK project |
| C5 | **A big rename for a 0.0.1 app** | About 120 files, plus re-checking everything on v2's "must be checked on an instance" list under new names, plus a new `keys.ts`. That's cheap compared with a later data migration, but it's still a week of churn before any integration work |
| C6 | **The product's name and identity** | Release Center (or "Shipyard", `_notes/app_names.md`) becomes a feature of an app called mcp-on-now. That matters if either is ever shared beyond you or listed in the Store |
| C7 | **Still not one scope** | The global helpers for settings and the import remain a separate global app unless scoped replacements are found (§12.1) |

### 12.4 A middle option: one repo, two apps

Keep the two scopes but build both from one repo, for example `apps/mcp-on-now`, `apps/release-center` and `packages/shared`. The shared package holds:

- the tool names and argument types Release Center uses
- `anthropic.ts` request and response types
- the agent loop pieces both apps can use

Each Fluent project bundles it into its own modules. Check that now-sdk bundles a local workspace package the way it bundles npm packages.

That option gets P1 (one commit changes both sides, and the same tests run), most of P3, P5 and P6, and keeps C1–C3 from happening: the platform still enforces the boundary, admin rights stay separate, and the gateway can still be installed alone. It doesn't get P2: `McpGateway` and the client are still needed. P4 needs the lock to be exposed by `McpGateway`, for example `lock(target)` / `unlock(target)`, which chat uses as well.

### 12.5 Recommendation

**Keep two apps, and move to one repo if the contract churn hurts.** The merge mostly saves integration code that's a one-off cost (P2) and a contract that a shared package can also keep in step (P1). In exchange, it puts about 6,000 lines of workflow code and its admins inside the boundary that protects every target's credentials (C1, C2), and ties the gateway's releases to the board's (C3). Merge only if both of these hold:

- mcp-on-now will never be used without Release Center
- the same small group administers both

In that case, do it now, before v2 ships and while there's no data, and give Release Center's server code a rule that review can check: it reaches targets only through one internal module (an in-scope `McpGateway`), never through `McpTargetClient` or credential aliases.

---

## 13. Alternative: rewrite Release Center on top of mcp-on-now

Instead of retrofitting v1 or v2, design a new Release Center as an orchestrator in front of mcp-on-now. It has:

- a pipeline state machine and versioned artifacts
- platform approvals
- stories referenced on their source instance
- an agent run runtime and target leases in mcp-on-now
- developer take-over

See [release-center-rewrite.md](release-center-rewrite.md).
