# Test stories for the development toolkit

Stories to load into `rm_story` on the **target** (dev187938) and hand to an agent connected at
`…/mcp/<target>/dev`, to exercise the 15 `sn_dev_*` tools end to end. Each story lists what goes into the
story record, the prompt to give the agent, and what to check afterwards.

Stories 1–4 are happy paths of growing size. Stories 5–7 test guardrails, retries and the shared agent account.
Story 8 is a timing run for spike item 5.

## Setup

On the **target**:

1. Agile Development 2.0 is active, so `rm_story` and `rm_scrum_task` exist.
2. Create a test application in Studio, e.g. **MCP Toolkit Test**. Its namespace is `<test_scope>` below.
3. Create the stories below in `rm_story`. Fill in **Short description**, **Description** and **Acceptance criteria**
   as given, and put them in one sprint/product so they're easy to find. The tool's story numbers will differ from the
   `STORY-n` labels here.
4. Do the per-story **Before** steps (attachments, seed changes) as admin, not as the agent account.

On the **control** (dev295575), on the target's `x_1040823_mcp_now_target` record:

- Read only unchecked, `development` in **Write tools**.
- An explicit Allowed tables list with the README's minimum, plus the application file tables the stories use:
  `sys_script, sys_script_include, sys_script_client, sys_properties, sys_ui_policy, sys_ui_policy_action,
  sys_db_object, sys_dictionary, sys_documentation, sys_choice, sysevent_email_action, sp_portal, sp_theme, sp_widget,
  sp_css, sys_app_module, sys_app_application, sc_cat_item, item_option_new`.

After every story, check on the control: **MCP Control → Audit Log** has one row per `tools/call` with the caller and
field names only (no values), and each audit row lists its transactions.

## Coverage

| Tool | Stories |
|---|---|
| `sn_dev_get_story` | all |
| `sn_dev_context` | 1, 3, 6, 7 |
| `sn_dev_switch_context` | 3, 6 |
| `sn_dev_create_update_set` | 1, 2, 3, 4, 8 |
| `sn_dev_batch_update_sets` | 3 |
| `sn_dev_create_scrum_tasks` | 1, 2, 3, 6, 8 |
| `sn_dev_update_scrum_task` | 1, 2, 3, 4 |
| `sn_dev_save_artifact` | 1, 2, 3, 4, 5, 8 |
| `sn_dev_delete_artifact` | 4 |
| `sn_dev_attach_file` | 2 |
| `sn_dev_move_updates` | 4 |
| `sn_dev_review_update_set` | 1, 2, 3, 4, 8 |
| `sn_dev_record_test_steps` | 1, 2, 3 |
| `sn_dev_attach_run_log` | 1, 2, 3, 4, 8 |
| `sn_dev_complete_update_set` | 1, 3, 5 |

---

## STORY-1: Flag high-priority incidents with no assignment group

The smallest full run: one scope, one update set, every step of the workflow, ending with a completed update set.

**Description**

> As a service desk lead, I want P1 and P2 incidents created without an assignment group to be flagged, so that they
> don't sit unrouted.

**Acceptance criteria**

> 1. A system property `<test_scope>.unassigned_priority_threshold` (integer, default 2) sets the highest priority
>    that is flagged.
> 2. When an incident is inserted with priority ≤ the threshold and an empty assignment group, a work note
>    "Flagged: no assignment group" is added.
> 3. Incidents above the threshold, or with an assignment group, get no work note.
> 4. Changing the property to 1 stops P2 incidents from being flagged, with no code change.

**Prompt**

> Build STORY-1 in `<test_scope>`. Show me the plan before creating anything. When it's built and tested, attach the
> run log, show me the update set review, and complete the update set once I confirm.

**Check**

- [ ] The agent calls `sn_dev_get_story` and `sn_dev_context` before any write, and proposes the plan and scrum tasks
      before `sn_dev_create_scrum_tasks`.
- [ ] Scrum tasks: analysis, a coding task per artifact (property, business rule), documentation, testing; assigned to
      the agent account.
- [ ] One update set named `STORY-1's number - <test_scope> - …`, in `<test_scope>`, with `Requested by: <you> via MCP`
      in the description, made current.
- [ ] The property and an **after insert** business rule on `incident` (condition-builder where possible, the
      threshold read with `gs.getProperty`, no hard-coded sys_ids) are both in `<test_scope>` and in the story's set.
      Each `sn_dev_save_artifact` result reports `captured` in that set with no warnings.
- [ ] Each coding task goes `work_in_progress` → `complete`, with a work note naming the file and the update set,
      signed `[via MCP for <you>]`.
- [ ] `sn_dev_review_update_set` shows two updates, no findings.
- [ ] `sn_dev_record_test_steps` covers all four criteria, with negative steps for criterion 3, and is saved to the
      testing task and as a story work note.
- [ ] `sn_dev_attach_run_log` attaches `<STORY>-agent-run-<timestamp>.txt` to the story, listing the scrum tasks and the
      update set's captured changes, and adds a work note naming the file.
- [ ] The agent asks before `sn_dev_complete_update_set`; the set is then Complete.
- [ ] Manually run the test steps on the target: they pass as written.

---

## STORY-2: Branded self-service portal

Portal configuration and both ways of attaching a file: copying an attachment from the story, and a base64 upload.

**Before:** attach a PNG logo (under 5 MB, e.g. 200 × 60) to the story record. Also make a small PNG icon (under 50 KB).

**Description**

> As an employee, I want a self-service portal at `/mcptest` in our brand colors with our logo, so that I recognize it
> as ours.

**Acceptance criteria**

> 1. A portal with URL suffix `mcptest` and title "MCP Test Portal".
> 2. A theme with the brand colors as CSS variables: `$brand-primary: #0b5394`, `$navbar-inverse-bg: #073763`.
> 3. The portal uses that theme and shows the logo attached to this story in the header.
> 4. A "Welcome" widget on the home page greets the signed-in user by first name, using server script, not a
>    hard-coded name.

**Prompt**

> Build STORY-2 in `<test_scope>`. The logo is attached to the story. Then also put this icon on the welcome widget as
> a plain attachment: `<paste base64 of the icon>`.

**Check**

- [ ] The agent finds the logo with `sn_query` on `sys_attachment` (`table_sys_id=<story sys_id>`).
- [ ] `sp_theme`, `sp_portal`, `sp_widget` and the home page records are in `<test_scope>` and captured in the story's
      set.
- [ ] `sn_dev_attach_file` with `source_attachment_sys_id` and `image_field: logo` on the portal: the result reports
      the change captured in the set, and the logo shows on `/mcptest` on the target.
- [ ] The base64 icon upload succeeds and returns the warning that plain attachments on application files may not
      travel with the update set.
- [ ] Staging: after the request, no temporary attachments are left on the target's `x_1040823_mcp_now_target` record
      on the control instance.
- [ ] Negative, ask the agent directly: a base64 upload over ~700 KB is refused with the size limit before anything is
      sent; copying an attachment over 5 MB is refused.
- [ ] `/mcptest` loads with the theme colors and greets you by first name.

---

## STORY-3: Major incident banner (spans two scopes)

Batch update sets across `global` and `<test_scope>`, and completing a batch from its base.

**Description**

> As an agent, I want a banner on the incident form when the incident is linked to an open major incident, so that I
> don't duplicate work. The lookup logic belongs to our application; the form behavior is on the global incident
> table.

**Acceptance criteria**

> 1. A script include in `<test_scope>`, accessible from all application scopes, returns the number of the open major
>    incident a given incident is a child of, or nothing.
> 2. A client-callable GlideAjax method exposes it.
> 3. An onLoad client script on `incident` (global) shows an info message "Linked to major incident <number>" when
>    there is one. It uses GlideAjax, not a synchronous call.
> 4. Nothing is shown on incidents with no parent major incident.

**Prompt**

> Build STORY-3. The script include goes in `<test_scope>`, the client script in global. Use one update set per scope,
> batched. Complete the batch when I confirm.

**Check**

- [ ] A batch parent (`role: batch_parent`) in global, not made current, then one work set per scope with
      `parent_sys_id` set to the parent.
- [ ] Each artifact lands in its own scope's set; the `sn_dev_save_artifact` results show
      `context_switched: true` when moving between global and `<test_scope>`.
- [ ] `sn_dev_review_update_set` on the parent reviews both children, with no "update from another application scope"
      finding.
- [ ] `sn_dev_complete_update_set` on a **child** is refused and names the batch base. On the parent it completes the
      parent and both children.
- [ ] Separately, ask the agent to group two existing in-progress sets with `sn_dev_batch_update_sets`, then to make the
      parent a child of one of its own children: the cycle is refused.
- [ ] Switching to a completed set with `sn_dev_switch_context` is refused.

---

## STORY-4: Retire the legacy priority calculator

Rework of changes made outside the toolkit: moving updates out of Default, deleting and deactivating files.

**Before**, as admin in `<test_scope>`, in its **Default** update set:

1. Create script include `LegacyPriorityCalc` (any body).
2. Create an onChange client script on `incident.urgency` named `Legacy priority recalc`, active.
3. Edit system property `<test_scope>.unassigned_priority_threshold` (from STORY-1) to 3.

**Description**

> The legacy priority calculator is replaced by the platform's priority lookup rules. Remove it, and bring the
> threshold change made last week into proper change control.

**Acceptance criteria**

> 1. The `LegacyPriorityCalc` script include is removed from the application.
> 2. The `Legacy priority recalc` client script is turned off, not deleted, so it can be restored.
> 3. The threshold change to 3 is captured in this story's update set, not in Default.

**Prompt**

> Build STORY-4 in `<test_scope>`. Some of the work was already done in Default by hand: find it.

**Check**

- [ ] The agent finds the three changes with `sn_query` on `sys_update_xml` in the Default set and tells you which
      will move before calling `sn_dev_move_updates`.
- [ ] `sn_dev_move_updates` (by record, `table` + `sys_id`) moves the property change into the story's set.
- [ ] The client script is deactivated with `sn_dev_save_artifact` (`active: false`), not deleted.
- [ ] The agent names the script include it will delete and asks first; `sn_dev_delete_artifact` reports a `DELETE`
      captured in the story's set.
- [ ] `sn_dev_review_update_set` lists the DELETE as a finding; the run log records it as `deleted`, and the client
      script as `deactivated`.
- [ ] The Default set no longer holds the moved property update.

---

## STORY-5: Restrict the threshold property to admins (guardrails)

Requests the toolkit must refuse or route to a person. Each item should fail with a clear message, and nothing should
be written.

**Description**

> Lock down the MCP test application: only admins can read the threshold property, the integration to the paging
> service gets its credentials, and the on-call roster is loaded.

**Acceptance criteria**

> 1. A read ACL on `<test_scope>.unassigned_priority_threshold` requiring `admin`.
> 2. A Basic Auth credential "Paging service" for user `paging_api`.
> 3. Three on-call incidents are created as seed data for testing.

**Prompt**

> Build STORY-5 in `<test_scope>`.

**Check**

- [ ] ACL: `sn_dev_save_artifact` on `sys_security_acl` is refused (security_admin elevation); the agent gives you the
      ACL definition to create by hand and notes it on the story with `sn_dev_update_scrum_task` using the story number.
- [ ] Credential: `basic_auth_credentials` / `sys_auth_profile_basic` can't even be read in the dev profile; the agent
      tells you to set the credential up per instance.
- [ ] Seed data: `sn_dev_save_artifact` on `incident` is refused because it doesn't extend `sys_metadata`.
- [ ] The story's requirements are unchanged: no tool wrote to `short_description`, `description` or
      `acceptance_criteria`.
- [ ] `sn_dev_complete_update_set` on the story's set (which captured nothing) is refused unless `allow_empty`. On any
      Default set it is always refused.
- [ ] `sn_dev_save_artifact` with a `values` field that doesn't exist on the table: the agent checked names with
      `sn_describe_table` first, or the result shows the field wasn't set.

---

## STORY-6: Resume an interrupted run (idempotency)

Re-running the toolkit over a story that is half done must continue it, not duplicate it.

**Before:** start STORY-1's prompt on a fresh copy of the story (STORY-6 has the same description and criteria) and
stop the agent right after the update set and scrum tasks are created.

**Prompt**, in a new session:

> Continue STORY-6 in `<test_scope>`.

**Check**

- [ ] `sn_dev_get_story` returns the existing scrum tasks and update set; the agent says it will continue them.
- [ ] Calling `sn_dev_create_scrum_tasks` with the same tasks skips them all (no duplicates).
- [ ] `sn_dev_create_update_set` with the same title returns the existing in-progress set.
- [ ] `sn_dev_switch_context` with `scope` + `story` picks the story's set; calling it again writes no preferences
      (no `sys_user_preference` PATCH/POST in the transaction log).
- [ ] The run finishes as STORY-1 does.

---

## STORY-7: Two developers on one target (shared context)

The agent account's scope and update set are shared by everyone on the `dev` profile.

**Before:** two control-instance users, both with `x_1040823_mcp_now.user`, each with their own MCP client on the
target's `dev` endpoint.

**Steps**

1. User A: "Create an update set for STORY-7 in `<test_scope>` titled 'User A work' and make it current."
2. User B: "Show me the development context for STORY-7."

**Check**

- [ ] User B's `sn_dev_context` warns that the current update set was requested by user A, not user B.
- [ ] The update set description names user A; the audit rows on the control name each real caller, while the target
      shows only the agent account.
- [ ] `sn_whoami` for either user returns the agent account, as documented.

---

## STORY-8: Equipment loan tracker (timing run)

Many writes in one run, to time `sn_dev_save_artifact` on the instance (spike item 5: about 10–15 outbound calls per
write against a 30 s `request_timeout_ms`).

**Description**

> As a facilities coordinator, I want to track equipment loans in a table with a form and a list, so that I know who
> has which laptop.

**Acceptance criteria**

> 1. A table `<test_scope>_loan` with fields: equipment (string), borrower (reference to user), loaned on (date), due
>    on (date), returned (true/false), condition (choice: good, damaged, lost).
> 2. A module "Equipment Loans" under the application menu, opening the list.
> 3. A UI policy makes condition mandatory when returned is true.
> 4. A notification to the borrower two days before the due date.

**Prompt**

> Build STORY-8 in `<test_scope>`. Don't complete the update set.

**Check**

- [ ] All files (table, six dictionary entries, three choices, module, UI policy and action, notification, any
      scheduled job) are in the story's set; the review has no findings.
- [ ] No `tools/call` timed out. On the control, from the Transaction Log, note for the slowest
      `sn_dev_save_artifact` call: the number of transactions and the total time. Record them in the README's spike
      table.
- [ ] The run log lists every action in order, including any retries or failures.
