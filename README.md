# mcp-on-now

The ServiceNow MCP server (`~/local-dev/dev-tools/servicenow-mcp`) running as a Scripted REST API on a **control
instance**, calling **target** instances over REST. This implements the design in
[run-on-servicenow.md](docs/run-on-servicenow.md), first pass: the platform pieces plus the core tools.

```
MCP client ── POST JSON-RPC, signed in to the control instance
   ▼
/api/x_1040823_mcp_now/mcp/{target}/{profile}      (rest_endpoint ACL: x_1040823_mcp_now.user)
   │  McpHandler (Script Include) → mcp/dispatch.ts → tools → policy
   │  McpTargetClient (Script Include): RESTMessageV2 + the target's credential profile
   ▼
Target instance: Table API, Stats API, Knowledge API
```

## What's in this pass

| Piece | Where |
|---|---|
| REST API: `POST /{target}/{profile}` (JSON-RPC), `GET` → 405 | `src/fluent/api/mcp.now.ts`, Script Include `McpHandler` |
| Script Includes: the instance-facing logic, readable in **System Definition → Script Includes**: `McpHandler` (the request), `McpTargetConfig` (target record), `McpTargetClient` (RESTMessageV2), `McpStaging`, `McpAuditLog`, `McpTransactionLog`, and `McpModules`, which loads the server modules | `src/script-includes/`, `src/fluent/script-includes/mcp.now.ts` |
| JSON-RPC: `initialize`, `ping`, `tools/list`, `tools/call`, notifications, batches | `src/server/mcp/dispatch.ts` |
| Tools: find/describe table, choices, query, get record, aggregate, whoami, journal, knowledge, approvals, create/update record, comments/work notes | `src/server/tools/` |
| Development toolkit: the 15 `sn_dev_*` tools (stories, scrum tasks, update sets, scope switching, any application file, attachments, test steps, run logs), plus 4 opt-in `sn_dev_flow_*` tools for Flow Designer flows | `src/server/tools/development/` |
| Profiles: `default`, `itsm`, `esc`, `csm`, `cmdb`, `dev` (the only one serving the development toolkit) | `src/server/profiles.ts` |
| Policy: table allow/deny lists, dot-walk checks, denied fields, `javascript:` allowlist | `src/server/policy.ts` |
| Target config, one record per target instance | `x_1040823_mcp_now_target`, `src/server/config.ts` |
| Audit: one row per `tools/call` (field names, never values) | `x_1040823_mcp_now_audit`, `McpAuditLog` |
| Transaction log: one row per HTTP exchange with a target (method, path, parameter and body field names, sizes, status, records, timing, errors; never values), linked to its audit row; rows of one request share a correlation id, returned in the `X-MCP-Correlation-Id` response header | `x_1040823_mcp_now_transaction`, `src/server/traffic.ts`, `McpTransactionLog` |
| Roles: `x_1040823_mcp_now.user` (call the endpoint), `.admin` (targets, audit log) | `src/fluent/security/` |
| Navigator: **MCP Control → Targets / Audit Log / Transaction Log** (admins); audit rows list their transactions | `src/fluent/navigation.now.ts` |
| Property: `x_1040823_mcp_now.request_timeout_ms` (default 30000) | `src/fluent/properties.now.ts` |
| Table Cleaner: transaction log kept 30 days, audit log 90 days (edit the `sys_auto_flush` records to change) | `src/fluent/table-cleaner.now.ts` |

| Chat: **MCP Control → Chat**, a page where people with `x_1040823_mcp_now.chat` ask Claude about a target. The tools run in-process as for the MCP endpoint; writes wait for the user's Approve/Reject. See [adding_chat_interface.md](docs/adding_chat_interface.md) | `src/server/chat/`, `src/client/`, Script Includes `McpChat`, `McpChatWorker`, `McpChatStore`, `McpAnthropicClient` |

**Not ported yet:** `sn_customer_qbr` and the deck, per-user outbound OAuth
(the field exists; such a target is refused), the metadata cache table, ATF tests.

## How it differs from the container server

- **Synchronous.** `SnClient` returns values, not promises: `RESTMessageV2.execute()` blocks anyway, and this avoids
  depending on how promises behave in a Scripted REST transaction (spike item 1 doesn't apply).
- **No Zod.** Tool inputs are plain JSON Schema (`src/server/schema.ts`) with a small validator. Unknown arguments
  are rejected, not silently dropped. Validator-only keys (`$message`, `$upper`) are stripped from `tools/list`.
- **Errors are tagged `Error`s** (`errors.ts`), because built-ins can't be subclassed on the instance.
- **No retries.** Scoped scripts can't sleep, so a 429/503 is returned to the model with a hint.
- **Per-request cache only.** Metadata lookups are cached within one transaction.
- **Identity on the target is the agent account.** `sn_whoami`, `sn_my_approvals` and `javascript:gs.getUserID()`
  refer to the target's service account, not the caller. The audit table records the real caller.
- **The dev toolkit's context is shared.** Switching scope and update set writes the agent account's
  `sys_user_preference` rows, so everyone using the `dev` profile on a target shares one current scope and update set:
  one developer per target at a time. The caller is stamped into what the toolkit writes instead: update set
  descriptions (`Requested by: …`), scrum task and story work notes (`[via MCP for …]`), test plans and run logs.
  `sn_dev_context` warns when the current update set was requested by someone else.
- **Binary files go through staging.** A scoped RESTMessageV2 can only send a string or an existing attachment, and
  can only keep a binary response as an attachment. So `sn_dev_attach_file` stages files as temporary attachments on
  the target's own `x_1040823_mcp_now_target` record (`McpStaging`) and deletes them when the request ends.
  Base64 uploads are capped at about 700 KB by the 1 MB request body limit; copying an attachment allows 5 MB.
- **`${…}` never reaches RESTMessageV2.** It treats `${name}` in the endpoint, query parameters and body as a variable
  and drops any it doesn't know, which emptied Service Portal templates like `${Chess}`. So `src/server/outbound.ts`
  sends `$` in JSON bodies as `\u0024`, percent-encodes the query string into the endpoint instead of using
  `setQueryParameter()`, and `McpTargetClient` sends a text body containing `${` from a staged attachment.
- **Relative imports end in `.ts`.** The instance resolves modules by their stored path (`…/registry.ts`), and the SDK
  doesn't rewrite import specifiers, so `import … from './registry'` fails at runtime.

## Develop

```sh
bun test            # 254 tests: tools and the dev toolkit (ported from servicenow-mcp), dispatch, the handler and target client Script Includes, outbound encoding, transaction log, config, validator, profiles, and the chat (loop, Script Includes against an in-memory instance, page components)
npm run typecheck   # server modules and the chat page
npm run build       # now-sdk build
npm run deploy      # now-sdk install (default auth alias)
```

The split: everything that touches the instance (the REST request and response, GlideRecord, attachments,
RESTMessageV2) is in the Script Includes under `src/script-includes/` (plain JavaScript, `Class.create`). The MCP
logic (JSON-RPC, tools, policy, profiles) is TypeScript server modules in `src/server/`, with no `@servicenow/glide`
imports, so it runs under `bun test` with the mock in `test/mock-servicenow.ts`. The Script Includes reach the modules
through `src/server/bridge.ts`, which `McpModules` requires by its stored path
(`x_1040823_mcp_now/mcp-on-now/<version>/src/server/bridge.ts`). **Bumping the version in `package.json` means
updating `McpModules.PATH`** as well: `test/bridge.test.ts` fails until you do.

## Set up a target

On the **target** instance:

1. Create the agent account and give it the roles the tools need (read on the allowed tables, and write on the
   writable ones if writes are on).

On the **control** instance (as admin):

2. Create a **Basic Auth Configuration** (`sys_auth_profile_basic`) with the agent account's user name and password,
   or an OAuth profile against the target's `oauth_token.do`.
3. **MCP Control → Targets → New:**
   - Name: the URL segment, e.g. `acmedev`
   - Instance URL: `https://acmedev.service-now.com`
   - Environment, Basic auth profile (or OAuth profile)
   - Start with Read only checked and an explicit Allowed tables list.
   - Chat API key (credential alias): only for the chat page, see [Set up chat](#set-up-chat).
4. Give callers `x_1040823_mcp_now.user`, and target managers `x_1040823_mcp_now.admin`.
5. Connect a client:

   ```sh
   claude mcp add --transport http sn-acmedev \
     https://<control>.service-now.com/api/x_1040823_mcp_now/mcp/acmedev/default \
     --header "Authorization: Bearer <control-instance OAuth token>"
   ```

   For a quick test on a PDI, Basic auth works too: `--header "Authorization: Basic $(printf 'user:pass' | base64)"`.

6. Optional: a REST API rate limit rule on the **MCP** API. Table Cleaner rules for the audit (90 days) and
   transaction (30 days) logs come with the app; the transaction log grows fastest, at 10–15 rows per dev toolkit write.

### The `dev` profile (development toolkit)

Only for a **sub-production** target whose stories (`rm_story`) are synced from production. A target whose
Environment is **Production** never serves it: `/<target>/dev` returns 403, and listing `dev` in its Profiles served
is refused as a misconfiguration. On the target record,
the read tools (`sn_dev_get_story`, `sn_dev_context`, `sn_dev_review_update_set`) appear whenever `rm_story` and
`sys_update_set` are allowed. The write tools also need **Read only** unchecked and `development` in **Write tools**.
They don't use Writable tables: each tool writes only its own tables (scrum tasks, story work notes, update sets, the
agent account's own preferences, any table extending `sys_metadata` except ACLs, attachments on them, and
`sys_update_xml` when moving changes). Credential tables are always denied in this profile.

With an explicit Allowed tables list, include at least `rm_story, rm_scrum_task, sys_update_set, sys_update_xml,
sys_scope, sys_user_preference, sys_user, sys_choice, sys_journal_field, sys_attachment` plus the application file
tables to build in. The agent account on the target needs `admin` (or delegated developer rights on each scope), write
on `rm_scrum_task`, rights to create and complete update sets, and write on its own `sys_user_preference` records.

**Flow authoring** (`sn_dev_flow_actions`, `_get`, `_save`, `_publish`): off unless **Allow flow authoring** is checked on
the target record. The tools use Flow Designer's internal REST calls and refuse any release without a verified adapter;
none is verified yet, so only `sn_dev_flow_actions` works today. With an explicit Allowed tables list, also include
`sys_properties, sys_hub_action_type_definition, sys_hub_action_input, sys_hub_action_output, sys_hub_flow,
sys_hub_flow_input, sys_hub_flow_output`. See [flow_designer_rest.md §9](docs/flow_designer_rest.md#9-build-status).

Connect at `…/mcp/<target>/dev`.

## Set up chat

1. Put the Anthropic API key in a **Connection & Credential alias** (an API Key credential with the key in its
   `api_key` attribute) and pick that alias in **Chat API key (credential alias)** on each target record users may chat
   with. Targets can share one alias or each use their own (for example, to bill production and sub-production chats to
   different Anthropic workspaces). A target without one is listed on the chat page but can't start a chat; the MCP
   endpoint doesn't use the field.
2. Give users `x_1040823_mcp_now.chat`. They see the targets and profiles the target records allow (never `dev` on a
   Production target).
3. Optional properties: `chat_model` (default `claude-sonnet-5-6`), `chat_effort` (`medium`), `chat_max_tokens`,
   `chat_max_iterations` (model calls per turn, 25), `chat_daily_token_cap` (per user; input + cache writes + output,
   2,000,000), `chat_max_context_tokens` (400,000), `chat_api_timeout_ms` (300000).

What users send and what the tools read on the target goes to the Anthropic API; the page says so. Every tool call is
in the audit and transaction logs under the chatting user, with the chat turn's correlation id.

## Spike status

| # | Item | Status |
|---|---|---|
| 1 | async/await in a Scripted REST transaction | Avoided: the client contract is synchronous |
| 2 | Zod on the instance | Avoided: hand JSON Schema; validator verified on the instance via `now-sdk exec` |
| 3 | Unwrapped `getStreamWriter()` replies; `Accept: application/json, text/event-stream` | Works: Claude Code connects over HTTP and calls tools |
| 4 | Per-user outbound OAuth | Deferred |
| 5 | Worst-case timing | Dev toolkit ported; `sn_dev_save_artifact` makes about 10–15 outbound calls per write. Not yet timed on an instance |
| 6 | Retries | Dropped (no supported sleep) |
| 7 | Licensing of instance-to-instance REST | Ask the account team |
