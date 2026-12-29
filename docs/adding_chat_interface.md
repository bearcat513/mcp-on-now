# Adding a chat interface to mcp-on-now

| | |
|---|---|
| **Status** | Option A built on branch `add-chat-ui`; tested locally, not deployed (see [Implementation status](#implementation-status)) |
| **Date** | 2026-12-29 |
| **Baseline** | `d121ff4` + working tree (outbound.ts, Table Cleaner) |
| **Companion docs** | [`README.md`](../README.md) · [`run-on-servicenow.md`](./run-on-servicenow.md) · [`recommendations.md`](./recommendations.md) |

## The idea

Today the only way to use the app is from an external MCP client (Claude Code, Claude Desktop), signed in to the control
instance. The client runs the LLM and the agent loop. The control instance runs only the tools.

This proposal adds a **chat page on the control instance itself**. A user opens **MCP Control → Chat**, picks a target
and profile, and talks to Claude. The instance runs the agent loop itself. It calls the Claude Messages API with an
**Anthropic API key stored on the control instance**, and runs the model's tool calls against the same tools the MCP
endpoint serves. Users don't need an MCP client, a local install or an OAuth token for the instance. They need only a
browser session and the right role.

```
Browser (UI Page, signed-in session)
   │  POST /api/x_1040823_mcp_now/chat/...         (session auth + X-UserToken, role x_1040823_mcp_now.chat)
   ▼
McpChat (Script Include)  ── queues a turn ──►  McpChatWorker (background job)
                                                   │  loop:
                                                   │    RESTMessageV2 → api.anthropic.com/v1/messages   (API key)
                                                   │    tool_use → buildServer(...).tools → runTool()    (in-process)
                                                   │    McpTargetClient → target instance               (unchanged)
                                                   ▼
                                        x_1040823_mcp_now_chat_message rows  ◄── UI polls
```

The main decision: **the chat calls the tools in-process, not through the MCP REST endpoint.** The endpoint is
"on the same instance", but going through it would mean a loopback HTTP call that needs its own credential, adds a
transaction and quota, and loses the caller's identity. `buildServer()` and `runTool()` (`src/server/mcp/server.ts`,
`src/server/mcp/registry.ts`) are already pure functions, exported through `bridge.ts`. The chat worker uses the same
pieces `McpHandler` uses: target config, target client, staging, audit and transaction logs. It skips only the JSON-RPC
layer.

## Options considered

| | Where the loop runs | How tools are reached | Verdict |
|---|---|---|---|
| **A. Loop on the instance** (recommended) | `McpChatWorker` Script Include, raw HTTP to the Messages API | In-process: `buildServer` + `runTool` | Keeps the caller's identity, the audit trail and policy exactly as they are. The API key never leaves the instance. Write confirmation can be enforced in code |
| B. Anthropic's MCP connector | Anthropic's servers (`mcp_servers` + `mcp_toolset`, beta `mcp-client-2025-11-20`) | Anthropic calls `/api/x_1040823_mcp_now/mcp/{target}/{profile}` over the internet | Least code: the instance makes one Messages API call per turn. But the endpoint then needs an inbound credential that Anthropic sends (an instance API key or OAuth token), so every call is made as **that one account**, not the chatting user. The audit loses the real caller, and writes can't be paused for confirmation, because the connector runs tool calls without asking. Good for a quick demo, not for this app's audit model |
| C. Loop in the browser | Client-side JS | Browser → MCP endpoint | No: it puts the Anthropic key in the browser |
| D. Now Assist / Generative AI Controller | ServiceNow's own LLM layer | Skills / custom actions | Worth checking if the org is licensed. It's a different product with different model choice and governance, out of scope here |

Everything below assumes **A**.

## Why not just use the Anthropic SDK

The instance runs Rhino JavaScript (Script Includes) and SDK server modules. npm packages like `@anthropic-ai/sdk`
can't run there. They need `fetch`/Node, and `RESTMessageV2` is the only outbound HTTP. So the worker builds the Messages
API request as raw JSON and sends it with `RESTMessageV2`. This is the same pattern `McpTargetClient` already uses. The
request-building and response-parsing logic should be a **TypeScript server module** (`src/server/chat/`) so it is
unit-tested under `bun test`, just like `dispatch.ts`. The Script Include does only the HTTP call.

## Pieces to add

### 1. Credential: the Anthropic API key

| Option | Notes |
|---|---|
| **Connection & Credential alias** (recommended) | A Connection & Credential alias in the app's scope with an **API Key** credential. Read it in the worker with `sn_cc.StandardCredentialsProvider` and send it as the `x-api-key` header. Admins rotate it in the platform UI. Nothing is stored in the app's own tables |
| Encrypted field on a config record | A `password2` field on a new `x_1040823_mcp_now_llm_config` record, read with `getDecryptedValue()`. Simpler, but the app then owns secret storage |

**Spike item:** confirm that `StandardCredentialsProvider` returns the API key value to a scoped script on this
release. If not, fall back to the encrypted field.

A **dedicated Anthropic workspace and key** for this instance makes spend visible and lets an admin cut it off
without touching other integrations.

### 2. Tables

| Table | Purpose | Key fields |
|---|---|---|
| `x_1040823_mcp_now_chat` | One conversation | `user`, `target` (ref), `profile`, `title`, `state` (idle / running / awaiting_approval / error), `model`, token totals |
| `x_1040823_mcp_now_chat_message` | One API-level message, in order | `chat` (ref), `sequence`, `role` (user / assistant), `content_json` (the **full** content block array, stored as an attachment or a large string field), `display_text` (what the UI shows), `stop_reason`, `usage_json`, `correlation_id` |
| `x_1040823_mcp_now_chat_approval` (or a state on the message) | A pending write the user must approve | `chat`, `tool_use_id`, `tool`, `args_json`, `decision`, `decided_by`, `decided_at` |

Store assistant content **exactly as the API returned it**, thinking blocks included, and send it back unchanged on
every later request. Current models check that history is append-only, and an edited or reordered history can return a
400. Never rebuild assistant messages from `display_text`.

Add ACLs: users read and create only their own chats (`user == gs.getUserID()`), and admins read all of them. Add
Table Cleaner rules next to the existing ones. Tool results contain target data, so keep them for a short time
(e.g. 30 days).

### 3. REST API for the page: `/api/x_1040823_mcp_now/chat`

A second `RestApi` in `src/fluent/api/chat.now.ts`, with an ACL that requires a new `x_1040823_mcp_now.chat` role (or reuse `.user`):

| Route | Does |
|---|---|
| `GET /targets` | Targets and profiles the caller may use (active targets; `dev` hidden on production, as `profileRefusal` already decides) |
| `POST /` | New chat: `{ target, profile }` |
| `POST /{chat}/messages` | Append a user message, set `state=running`, queue the worker. Returns right away |
| `GET /{chat}?after={sequence}` | Messages after a sequence number, plus `state`: the UI polls this |
| `POST /{chat}/approvals/{tool_use_id}` | `{ decision: approve \| reject }` for a pending write; re-queues the worker |
| `POST /{chat}/cancel` | Sets a flag the worker checks between steps |

The page calls these with the browser session (`X-UserToken: g_ck`), so there's no extra credential for users.

### 4. The worker: why it's a background job

A Scripted REST transaction is capped by the REST transaction quota (about a minute by default). One agent turn is
several Messages API calls, each of which can take tens of seconds, plus 10 to 15 target calls for a dev-toolkit write.
So `POST /messages` only queues the work:

- `gs.eventQueue('x_1040823_mcp_now.chat.turn', chatGr, userSysId)` → a **Script Action** runs `McpChatWorker`, or
  a one-off `sys_trigger` job. Either one runs in a worker thread with no transaction quota.
- **The worker does not run as the user.** `gs.getUserID()` there is not the chatting user, so `McpAuditLog.write` and
  `McpTransactionLog` need the user passed in explicitly. Today they read `gs.getUserID()`. Add a `userSysId`
  parameter, defaulting to the current behavior for the MCP endpoint. Check the user's role and the target/profile
  again **when the job starts**, not just when it was queued.
- The `caller` passed to `buildServer` (for work-note stamping) comes from the chat's `user`, not the session.

### 5. The loop (`src/server/chat/loop.ts` + `McpChatWorker`)

The worker uses a manual loop, not a tool runner, because writes need a human-in-the-loop pause:

```
build tools once: buildServer(sn, target.config, profile, { caller }).tools
  → Messages API tools: { name, description, input_schema: publicSchema(inputSchema) }   (same as tools/list)
system = profile instructions (server.instructions) + chat-specific rules (below)

loop (max N iterations, check cancel flag each time):
  response = POST /v1/messages { model, max_tokens, system, tools, messages, ... }
  store assistant message (full content)
  switch stop_reason:
    end_turn            → state = idle; done
    tool_use            → for each tool_use block:
                             tool is read-only (annotations.readOnlyHint) → runTool() now
                             tool writes                                → record approval, state = awaiting_approval; stop
                           all ran → append ONE user message with all tool_result blocks; continue
    pause_turn          → send again as-is; continue
    max_tokens          → store, tell the user the answer was cut off; done
    refusal             → store stop_details, show it; done
```

After each `runTool()` call, write the audit row and drain the traffic log into the transaction table, exactly as
`McpHandler`'s `onCall` does. Use the same correlation id for every row in one turn, and store it on the chat message
so an admin can go from a chat to its target traffic.

When the user approves, run the pending call(s), append the `tool_result` blocks (a reject becomes
`is_error: true` with "The user declined this change"), and resume the loop. Return every result for one assistant
message in **one** user message, as the API expects.

Today, the rule "always show the user what will change and get confirmation" lives only in `SERVER_INSTRUCTIONS`, as a
request to the model. The chat turns it into **enforcement**. That is a real gain over the MCP client path.

### 6. Messages API request details

| Setting | Value | Why |
|---|---|---|
| Endpoint | `POST https://api.anthropic.com/v1/messages`, headers `x-api-key`, `anthropic-version: 2023-06-01`, `content-type: application/json` | Raw HTTP from `RESTMessageV2` |
| `model` | `claude-sonnet-5-6`, set per chat from a property (`x_1040823_mcp_now.chat_model`) | Current default; not a Covered Model, so it works under zero data retention. `claude-opus-5-5` also works under ZDR; `claude-opus-5-6` **needs 30-day data retention on the Anthropic org** |
| `thinking` | Omit (adaptive is always on for this model) | `{type: "disabled"}` and `budget_tokens` return 400 |
| `output_config.effort` | `medium` to start, set by a property | Default is `medium` on Opus 5.6. Test `high` on the dev profile |
| `max_tokens` | ~16000 | Non-streaming request, see below |
| `tool_choice` | Leave as `auto` | Forced `any`/`tool` returns 400 on this model |
| `cache_control` | Top-level `{type: "ephemeral"}` | Tools and system prompt are the same for every turn in a chat: keep them byte-stable (fixed tool order, no timestamps in `system`) so they cache |
| Refusal fallback | Beta `anthropic-beta: server-side-fallback-2026-07-01` + `fallbacks: "default"` | On a refusal, the API retries on a fallback model in the same call |

**No streaming.** `RESTMessageV2` buffers the whole response and the work runs in a background job anyway, so the UI
shows progress one step at a time ("Querying incident…", then the answer) by polling, not token by token. Set
`setHttpTimeout` generously (a few minutes) on the Anthropic call, separate from `request_timeout_ms` for targets.
**Spike item:** the platform's maximum outbound timeout for a background script.

**Reuse `jsonBody()` from `outbound.ts`** for the request body. The `${…}` substitution problem applies to *any*
`RESTMessageV2` body. Chat history will contain `${…}` (Service Portal templates, the user's own text), and
RESTMessageV2 would drop it. That fix already exists, so the chat client should go through the same helper.

**Tool schemas:** `publicSchema()` already strips the `$message` / `$upper` validator keys. Opus 5.6 rejects schema
keywords that aren't JSON Schema with a 400, so add a test that every tool's public schema uses only standard keywords.
Tool names (`sn_query`, `sn_dev_save_artifact`, …) are already valid.

**System prompt for chat**, added after the profile instructions. Keep it stable so it caches:

- The tools act on target `<name>` (`<environment>`) as its agent account, not as the user.
- Writes are paused for the user's approval automatically. Describe the change in plain words before calling the tool.
- Answer in short markdown. Link records as `<target url>/nav_to.do?uri=<table>.do?sys_id=<id>`.

### 7. The page

A Fluent **UI Page** in the app (`src/fluent/ui-pages/chat.now.ts` + a client bundle), linked from **MCP Control → Chat**:

- Target / profile picker (from `GET /targets`), a "read only" or "writes on" badge, and **Production** shown clearly.
- Message list with markdown rendering, collapsible tool-call cards (tool, arguments, short result, error kind),
  and **Approve / Reject** cards for pending writes showing the tool and the exact field values.
- A "working…" indicator while `state=running`, polling every ~1.5 s, plus a Cancel button.
- A conversation list (the user's own chats), with new chat and rename.
- The correlation id in a footer menu, for support requests.

A Service Portal widget or a UI Builder page would also work. A UI Page keeps it inside the app with no portal setup.

### 8. Governance and cost

- **Data leaves the instance.** Everything a tool returns is sent to Anthropic. The policy layer (denied tables and
  fields, the `javascript:` allowlist) still applies and is now also the data-egress control. Get this reviewed, and
  put a notice on the page.
- **Spend:** record `usage` per message. Add per-user daily token caps (property + check before each call), and a
  per-chat iteration cap (e.g. 25 model calls per turn). Show spend per user/target in the audit report suggested in
  recommendations #9.
- **Roles:** a separate `x_1040823_mcp_now.chat` role lets the org give chat to people who should not have raw MCP
  access, or the reverse. The `dev` profile should still need the developer role proposed in recommendations #5.
- **Context length:** long chats grow with every tool result. Start with a hard cap ("start a new chat") and add
  compaction later if users need it.

## What changes in existing code

| File | Change |
|---|---|
| `src/script-includes/mcp-audit-log.js`, `mcp-transaction-log.js` | Accept an explicit user sys_id (the worker has no user session) |
| `src/server/bridge.ts` | Export `buildServer`, `runTool`, `listEntry`/`publicSchema` and the new `chat/*` helpers to the Script Includes |
| `src/script-includes/mcp-handler.js` | Move target/profile resolution (`_resolve`) into a shared helper so chat uses the same 404/403/500 rules |
| `src/server/outbound.ts` | No change. Its `jsonBody` is reused for the Anthropic call |
| New | `src/server/chat/` (request builder, response parser, loop state machine, approval rules), `McpChat` + `McpChatWorker` + `McpAnthropicClient` Script Includes, chat tables/ACLs/role/API/UI page/menu, properties (`chat_model`, `chat_effort`, `chat_max_iterations`, `chat_daily_token_cap`) |
| `test/` | Loop tests with a mocked Messages API (tool_use → result → end_turn, approval pause/resume, refusal, pause_turn, iteration cap, `${}` in history), schema-keyword test |

## Suggested order

1. **Spike (S):** from `now-sdk exec`, call the Messages API from a scoped script with the key read from a
   Connection & Credential alias. Measure the outbound timeout and check `${}` handling with `jsonBody`.
2. **Loop module + tests (M):** `src/server/chat/`, read-only tools only, no UI. Drive it from a background script.
3. **Tables, worker, REST API (M):** persistence, background execution, explicit user in audit rows.
4. **UI Page (M):** read-only chat end to end against `workpactd05`.
5. **Approvals (S–M):** pause on write tools, approval cards, resume.
6. **Governance (S):** token caps, Table Cleaner rules, usage reporting.

## Open questions

Decided 2026-12-29: a new `x_1040823_mcp_now.chat` role (admin contains it); default model `claude-sonnet-5-6` (changed from `claude-opus-5-5`)
(the org is treated as zero-data-retention); the `dev` profile is offered, with every write paused for approval;
the page uses its own React components, not `@servicenow/react-components`.

- Is option B (MCP connector, as one service account) worth offering as a lightweight "ask the instance" mode for
  read-only targets, alongside A?

## Implementation status

Built on `add-chat-ui`, all steps of the suggested order except the spike, which needs the deployed app and a key.
`bun test` (221 tests), `bun run typecheck` and `npm run build` pass. Nothing has been deployed and no request has
been sent to the Anthropic API.

| Piece | Where |
|---|---|
| Request builder, response parser, error kinds | `src/server/chat/anthropic.ts` |
| Turn loop (approvals, pause_turn, refusal, caps, ownership) | `src/server/chat/loop.ts` |
| Tool definitions, approval rule, system prompt, setup fingerprint | `src/server/chat/tools.ts` |
| Request parsing and the views the page renders | `src/server/chat/view.ts` |
| Target/profile resolution shared with the MCP endpoint | `resolveTarget` in `src/server/config.ts` |
| Script Includes | `McpChat` (REST routes), `McpChatWorker` (the turn), `McpChatStore` (tables), `McpAnthropicClient` (RESTMessageV2) |
| Tables | `x_1040823_mcp_now_chat`, `_chat_message`, `_chat_call` (`src/fluent/tables/chat.now.ts`) |
| Event + script action | `x_1040823_mcp_now.chat.turn` (`src/fluent/events/chat-turn.now.ts`) |
| REST API | `/api/x_1040823_mcp_now/chat` (`src/fluent/api/chat.now.ts`) |
| Page | `x_1040823_mcp_now_chat.do` (`src/fluent/ui-pages/chat.now.ts`, `src/client/`) |
| Role, ACLs, menu, properties, Table Cleaner (chats kept 30 days after last update) | `src/fluent/security/`, `navigation.now.ts`, `properties.now.ts`, `table-cleaner.now.ts` |
| Tests | `test/chat.test.ts` (loop and helpers), `test/chat-instance.test.ts` (Script Includes against an in-memory instance, `test/fake-glide.ts`), `test/markdown.test.ts`, `test/chat-ui.test.tsx` |

To check on the instance after deploying (the spike):

1. **API key access:** `sn_cc.StandardCredentialsProvider().getCredentialByAliasID(<alias sys_id>).getAttribute('api_key')`
   from the app scope, with an API Key credential on the alias the target record names in `chat_credential_alias`
   (a reference to `sys_alias`; one alias per target, replacing the earlier single `chat_credential_alias` property).
2. **Outbound timeout:** a long turn on `api.anthropic.com` against `chat_api_timeout_ms` (default 300 s) and any
   instance-wide outbound limit.
3. **Event latency:** the delay between queueing `x_1040823_mcp_now.chat.turn` and the script action starting.
4. **Large strings:** `content_json` and `result_text` are string columns of 4,000,000 characters; check what the
   instance's database makes of them.
5. **Role check:** the worker reads `sys_user_has_role` for the chat user from the app scope.
6. **`gs.beginningOfToday()`** for the daily token cap, in the script action's (system) session.
