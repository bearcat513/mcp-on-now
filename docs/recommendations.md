# mcp-on-now — Recommendations & Next Steps

| | |
|---|---|
| **Baseline** | Commit `d121ff4` ("moved server side logic to script includes for easier human readability") |
| **Date** | 2026-12-28 (progress on the top 5 noted the same day) |
| **Companion docs** | [`README.md`](../README.md) · [`run-on-servicenow.md`](./run-on-servicenow.md) (design) · [`test_stories.md`](./test_stories.md) |

Effort is relative: **S** is a contained change, **M** touches several files, **L** needs design work or new tables.

## Where things stand

The port of `servicenow-mcp` onto a control instance is **feature-complete for everything except QBR and per-user
OAuth**, and has been used live from Claude Code.

| Area | State |
|---|---|
| Platform pieces | Scripted REST API `POST /{target}/{profile}` (GET → 405), target / audit / transaction tables with forms, `user` and `admin` roles, ACLs, MCP Control navigator, `request_timeout_ms` property, Table Cleaner rules (transactions 30 days, audit 90 days) |
| Instance-facing code | Moved into readable Script Includes in `d121ff4`: `McpHandler`, `McpTargetConfig`, `McpTargetClient`, `McpStaging`, `McpAuditLog`, `McpTransactionLog`, `McpModules`. The TypeScript server modules are reached through `src/server/bridge.ts` |
| MCP layer | Hand-written JSON-RPC dispatch (`initialize`, `ping`, `tools/list`, `tools/call`, notifications, batches); JSON Schema validation, no Zod |
| Tools | All core, records, journal, knowledge and approvals tools; the 15 `sn_dev_*` development tools; profiles `default`, `itsm`, `esc`, `csm`, `cmdb`, `dev` |
| Work notes | Caller is stamped into update set descriptions, scrum task / story work notes, test plans and run logs (`90c1f15`) |
| Tests | `bun test`: **173 pass, 0 fail** across 9 files. `npm run typecheck` is clean. No ATF tests |
| Live use | Control `dev295575` → the active target record points at `workpactd05`. Read tools and the dev toolkit have been driven end to end from Claude Code, including a full story build (STRY0011002, a Service Portal widget) |

### Spike status (updated)

| # | Item | Status |
|---|---|---|
| 1 | async/await in a Scripted REST transaction | Avoided: synchronous client contract |
| 2 | Zod on the instance | Avoided: JSON Schema + hand validator |
| 3 | Unwrapped `getStreamWriter()` replies | **Works in practice**: real MCP clients connect and call tools (README updated) |
| 4 | Per-user outbound OAuth | Deferred; a `per_user` target is refused |
| 5 | Worst-case timing | Dev toolkit used live but **not timed**. STORY-8 in `test_stories.md` is the timing run |
| 6 | Retries | Dropped (no supported sleep) |
| 7 | Licensing of instance-to-instance REST | Still open: ask the account team |

## Start here

1. ✅ **Fix `${…}` being stripped from written values** (Correctness 1). Root cause confirmed on the instance:
   RESTMessageV2 substitutes `${…}` in the body **and** in query parameters. Fixed in `src/server/outbound.ts` +
   `McpTargetClient` / `McpStaging.fromText`; deployed and checked with a read-only query.
2. ✅ **Refuse the `dev` profile on production targets** (Safety 4). 403 from `McpHandler`; `dev` dropped from a
   production target's default profiles, and refused if listed explicitly.
3. ⏳ **Run STORY-8 and record timings** (Testing 10). Not run yet: needs the story and a test application created on
   the target, then about 15 live writes.
4. ✅ **Refresh the README** (DX 13): test count, spike item 3, production guard, Table Cleaner, `${}` handling.
5. ✅ **Add Table Cleaner entries** (Operations 7). `src/fluent/table-cleaner.now.ts`, deployed.

---

## 1. Correctness

| # | Recommendation | Why | Effort |
|---|---|---|---|
| 1 | ✅ **Done.** JSON bodies send `$` as `\u0024`; the query string is percent-encoded into the endpoint (no `setQueryParameter`); text uploads containing `${` go from a staged attachment. | Confirmed with `now-sdk exec`: `${Chess}` in a body or query parameter is dropped, `\u0024{Chess}` and `%24%7BChess%7D` arrive intact. Still worth one live `sn_dev_save_artifact` read-back on the next story. | S |
| 2 | After writing a script field, have `sn_dev_save_artifact` compare the stored value's length (or hash) with what was sent and report a mismatch. | Catches the class of bug above, and any other platform-side mangling, instead of reporting success. | S |
| 3 | Make `sn_dev_*` writes report which update set captured them in the tool result, not only in the audit row. | The shared agent context means another developer can switch the set between calls (STORY-7). The agent should see it immediately. | S |

## 2. Safety & access

| # | Recommendation | Why | Effort |
|---|---|---|---|
| 4 | ✅ **Done.** Refuse the `dev` profile when the target's `environment` is `production`. | `environment` is loaded into the config but never checked. The design lists this as a new safeguard; one misconfigured target record would point the dev toolkit at production. | S |
| 5 | Add an `x_1040823_mcp_now.developer` role and require it for the `dev` profile in `McpHandler`. | Today anyone with `.user` can reach the dev toolkit on any target that enables it. The design separates the two. | S |
| 6 | Add read ACLs on the audit and transaction tables for an optional auditor role. | Only admins can read them, so reviewing agent activity needs the same rights as changing targets. | S |
| — | Per-user outbound OAuth (`setRequestorProfile`). | Restores per-developer attribution and removes the one-developer-per-target limit. Only worth it if the shared account becomes a real problem. | L |

## 3. Operations

| # | Recommendation | Why | Effort |
|---|---|---|---|
| 7 | ✅ **Done** (without a property: edit `age` on the `sys_auto_flush` records). Ship Table Cleaner entries for `x_1040823_mcp_now_audit` and `x_1040823_mcp_now_transaction` in the app. | The README leaves this to setup. The transaction log grows 10–15 rows per dev write. | S |
| 8 | Ship a REST API rate limit rule for the MCP API, disabled by default. | Same: currently a manual step, and there are no retries to soften bursts. | S |
| 9 | Add a small report/dashboard on the audit table: calls per tool, error rate, slowest calls. | The data is there; nobody will look at it as a list. | S |

## 4. Testing

| # | Recommendation | Why | Effort |
|---|---|---|---|
| 10 | Run `test_stories.md` STORY-1 through STORY-8 on `dev187938` and note results (and STORY-8 timings) in that file. | Only one real story build has been done. Stories 5–7 cover guardrails, idempotency and the shared context, none of which has been exercised live. | M |
| 11 | Add ATF tests: `initialize`, `tools/list`, one read, one refused write (read-only target), GET → 405. | The Script Includes are only covered indirectly (`test/handler.test.ts` against the mock). ATF catches instance-side regressions such as the `${}` bug. | M |
| 12 | Add mock coverage for `McpStaging` cleanup on error paths. | Staged attachments on the target record must be deleted even when the upload fails. | S |

## 5. Developer experience

| # | Recommendation | Why | Effort |
|---|---|---|---|
| 13 | ✅ **Done.** Update the README: test count, spike item 3, production guard, Table Cleaner, `${}` handling. | It described the pre-`d121ff4` state in places. | S |
| 14 | Derive `McpModules.PATH` from `package.json` at build time, or keep the guard test but say so in the version bump steps. | A version bump breaks the bridge path; `test/bridge.test.ts` catches it, but only if tests are run before deploy. | S |
| 15 | Add a `predeploy` script that runs `bun test` and `typecheck`. | Makes item 14's guard automatic. | S |

## 6. Not ported yet

| Item | Note |
|---|---|
| `sn_customer_qbr` and the deck | `pptxgenjs` needs `jszip`, unsupported on the instance. Port the data tool first; rebuild the deck on `pizzip` only if someone needs it. |
| Metadata cache table | Only a per-request cache exists. Add `x_1040823_mcp_now_cache` only if timing (item 10) shows dictionary lookups dominate. |
| Per-user OAuth | See Safety. |
