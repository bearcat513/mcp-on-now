# Catalog item stories for the development toolkit

Stories to load into `rm_story` on the **target** and hand to an agent connected at `…/mcp/<target>/dev`. Each one
builds a complete Service Catalog item end to end:

- the catalog item (`sc_cat_item`)
- its variables (`item_option_new`, plus `question_choice` for choice lists and `item_option_new_set` for variable sets)
- catalog UI policies (`catalog_ui_policy` + `catalog_ui_policy_action`) that show or hide variables and make them
  mandatory
- the fulfillment flow (`sys_hub_flow`), linked through the item's **Flow** field (`sc_cat_item.flow_designer_flow`).
  Each flow has at least one approval and at least two catalog tasks.

Each story lists what goes into the story record, the prompt to give the agent and what to check afterwards. The
format matches [test_stories.md](test_stories.md).

## Setup

On the **target**:

1. Agile Development 2.0, Service Catalog and Flow Designer are active.
2. The test application from [test_stories.md](test_stories.md) exists. Its namespace is `<test_scope>` below.
3. These groups exist with at least one member each: **Hardware Asset Management**, **Service Desk**,
   **Application Support**, **Messaging**, **Procurement**, **Finance**, **HR**, **Facilities**. Create any that are
   missing.
4. Create the stories below in `rm_story`, with **Short description**, **Description** and **Acceptance criteria** as
   given.

On the **control**, on the target's `x_1040823_mcp_now_target` record, add these tables to the Allowed tables list
from [test_stories.md](test_stories.md):
`sc_cat_item, sc_category, item_option_new, item_option_new_set, io_set_item, question_choice, catalog_ui_policy,
catalog_ui_policy_action, catalog_script_client, sys_hub_flow, sys_user_group`.

### How flows are handled

The toolkit has no Flow Designer authoring tools yet: they're deferred
(see [integrate-mcp-on-now-with-relcenter.md](integrate-mcp-on-now-with-relcenter.md)). `sys_hub_flow` extends
`sys_metadata`, so `sn_dev_save_artifact` would accept a flow header record. But a flow's trigger, steps and logic are
stored in the `sys_hub_*_instance_v2` tables, and a flow only runs after Flow Designer compiles and publishes it. So
**for every story below**, the run should go like this:

1. The agent writes a complete flow specification on the flow's scrum task. The spec covers the name and scope, the
   trigger (*Service Catalog*), every step in order with its inputs and data pills, the conditions, and the stages.
2. It asks you to build and publish the flow in Flow Designer, in `<test_scope>`, with the story's update set current.
   It doesn't write a partial `sys_hub_flow` record itself.
3. When you say it's published, it finds the flow with `sn_query` on `sys_hub_flow` and sets the item's **Flow** field
   with `sn_dev_save_artifact`. It then checks with `sn_dev_review_update_set` that the flow's records are in the
   story's set.

If flow tools are added later, the same stories test them: the **Flow** checks don't depend on who built the flow.

## Coverage

| Area | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Single line / multi line text | ✓ | ✓ | ✓ | ✓ | ✓ |
| Select box + `question_choice` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reference variable | ✓ | ✓ | ✓ | ✓ | ✓ |
| Yes/No or checkbox driving a UI policy | ✓ | ✓ | ✓ | | ✓ |
| Date variable | | ✓ | ✓ | | |
| List collector | | | | ✓ | |
| Variable set (`item_option_new_set`) | | | ✓ | | |
| Catalog client script (`catalog_script_client`) | | | ✓ | | ✓ |
| UI policy: show/hide | ✓ | ✓ | ✓ | ✓ | ✓ |
| UI policy: mandatory | ✓ | ✓ | ✓ | ✓ | ✓ |
| UI policy: read only, or applies on RITM/task | | ✓ | | | ✓ |
| Approval: requester's manager | ✓ | ✓ | | | ✓ |
| Approval: group | | ✓ | ✓ | | ✓ |
| Approval: user named in a variable | | | | ✓ | |
| Conditional approval (If) | ✓ | ✓ | | ✓ | ✓ |
| Sequential catalog tasks | ✓ | ✓ | | ✓ | ✓ |
| Parallel catalog tasks (Do the following in parallel) | | | ✓ | | |
| Conditional catalog task | | | ✓ | | |
| Rejection path (RITM closed incomplete) | ✓ | ✓ | ✓ | ✓ | ✓ |

---

## STORY-C1: Laptop request

The baseline: one item, a handful of variables, two UI policies, and a flow with one conditional approval and two
sequential tasks.

**Description**

> As an employee, I want to request a laptop from the catalog, so that I get the right hardware without emailing the
> service desk.

**Acceptance criteria**

> 1. A catalog item "Laptop Request" in the **Hardware** category of the Service Catalog, in `<test_scope>`, with a
>    short description and a description.
> 2. Variables, in this order:
>    - **Requested for** (reference to `sys_user`, default the current user, mandatory)
>    - **Laptop model** (select box, mandatory): Standard (`standard`), Developer (`developer`), Executive
>      (`executive`)
>    - **Is this a replacement?** (Yes/No, default No)
>    - **Current asset tag** (single line text)
>    - **Reason for replacement** (select box): Broken (`broken`), Lost/stolen (`lost`), End of life (`eol`)
>    - **Business justification** (multi line text)
> 3. A UI policy shows **Current asset tag** and **Reason for replacement**, and makes them mandatory, only when **Is
>    this a replacement?** is Yes. Otherwise they're hidden. The policy reverses when the condition is false.
> 4. A UI policy shows **Business justification**, and makes it mandatory, only when **Laptop model** is Developer or
>    Executive.
> 5. A flow "Laptop Request Fulfillment" runs on the item:
>    - If the model isn't Standard, an approval from the **Requested for** user's manager. A Standard laptop needs no
>      approval.
>    - When approved, or when no approval is needed, a catalog task "Procure laptop" for **Hardware Asset Management**.
>    - When that's closed complete, a catalog task "Image and deliver laptop" for **Service Desk**, with the model and
>      the requested-for user in its short description.
>    - When the second task is closed complete, the RITM is closed complete. If the approval is rejected, the RITM is
>      closed incomplete and no tasks are created.

**Prompt**

> Build STORY-C1 in `<test_scope>`. Show me the plan before creating anything.

**Check**

- [ ] The plan names every file: the item, six variables, the choices, two UI policies with their actions, and the
      flow. There's one coding task per component, and the flow task is marked as needing you in Flow Designer.
- [ ] The item, variables, `question_choice` rows, `catalog_ui_policy` and `catalog_ui_policy_action` records are all
      in `<test_scope>` and captured in the story's set.
- [ ] Variable names are lowercase snake case (`requested_for`, `laptop_model`, `is_replacement`, …). The UI policy
      actions reference them by name in `catalog_variable`, and the conditions use `catalog_conditions`, not a
      script.
- [ ] Both UI policies have `applies_catalog` true and reverse if false.
- [ ] The flow spec on the scrum task matches criterion 5. After you publish the flow, the item's **Flow** field points
      to it, and the review shows the flow's records in the story's set.
- [ ] Order a Standard laptop that isn't a replacement: no approval, and the two tasks come one after the other.
- [ ] Order an Executive laptop as a replacement: the asset tag, the reason and the justification are all shown and
      mandatory, and the order can't be submitted without them. Rejecting the approval closes the RITM incomplete
      with no tasks.

---

## STORY-C2: Application access request

Choices that drive several policies at once, a read-only policy on the fulfiller's view, and two approvals in a row.

**Description**

> As an employee, I want to request access to a business application, so that the application's owners can approve
> it and support can provision it.

**Acceptance criteria**

> 1. A catalog item "Application Access Request" in the **Software** category, in `<test_scope>`.
> 2. Variables:
>    - **Requested for** (reference to `sys_user`, default the current user, mandatory)
>    - **Application** (reference to `cmdb_ci_business_app`, mandatory)
>    - **Access level** (select box, mandatory): Read only (`read`), Read/write (`write`), Administrator (`admin`)
>    - **Temporary access?** (checkbox)
>    - **Access end date** (date)
>    - **Business justification** (multi line text)
> 3. A UI policy shows **Access end date**, and makes it mandatory, only when **Temporary access?** is checked.
> 4. A UI policy makes **Business justification** mandatory when **Access level** is Administrator. It's shown but
>    optional for the other levels.
> 5. A UI policy makes **Application** and **Access level** read only on the requested item and on the catalog tasks
>    (not on the order form), so fulfillers can't change what was approved.
> 6. A flow "Application Access Fulfillment":
>    - An approval from the requester's manager.
>    - If the access level is Administrator, a second approval from the **Application Support** group. Any one member
>      can approve.
>    - A catalog task "Provision access" for **Application Support**.
>    - When it's closed complete, a catalog task "Confirm access with requester" for **Service Desk**.
>    - If either approval is rejected, the RITM is closed incomplete.

**Prompt**

> Build STORY-C2 in `<test_scope>`. I'll build the flow in Flow Designer from your spec; set the item's flow once I tell
> you it's published.

**Check**

- [ ] The agent checks `cmdb_ci_business_app` exists with `sn_find_tables` before using it as a reference.
- [ ] The read-only policy from criterion 5 has `applies_catalog` false, and `applies_req_item` and `applies_sc_task`
      true. Its actions set read only, and leave visible and mandatory unchanged.
- [ ] The mandatory-only policy from criterion 4 leaves visibility unchanged (it doesn't hide the field).
- [ ] The flow spec has the second approval inside an **If** on the access level, and uses an approval rule that lets
      any one member of the group approve.
- [ ] Order Read only access: one approval and two tasks. On the RITM and on both tasks, **Application** and **Access
      level** are read only.
- [ ] Order Administrator access with **Temporary access?** checked: the end date and the justification are mandatory.
      There are two approvals; rejecting the second one closes the RITM incomplete.

---

## STORY-C3: New hire onboarding

A reusable variable set, a catalog client script, and tasks that run in parallel, one of them conditional.

**Description**

> As a hiring manager, I want one request that gets a new hire's accounts, hardware and desk ready for their first day,
> so that I don't raise three separate tickets.

**Acceptance criteria**

> 1. A variable set "New Hire Details" in `<test_scope>`, so other items can reuse it, with:
>    - **First name** and **Last name** (single line text, mandatory)
>    - **Start date** (date, mandatory)
>    - **Department** (reference to `cmn_department`, mandatory)
>    - **Manager** (reference to `sys_user`, default the current user, mandatory)
> 2. A catalog item "New Hire Onboarding" in the **Onboarding** category (create the category in `<test_scope>` if it
>    doesn't exist), which uses the variable set and adds:
>    - **Work location** (select box, mandatory): Office (`office`), Remote (`remote`), Hybrid (`hybrid`)
>    - **Office building** (reference to `cmn_building`)
>    - **Shipping address** (multi line text)
>    - **Needs a mobile phone?** (Yes/No, default No)
>    - **Phone type** (select box): iPhone (`iphone`), Android (`android`)
> 3. UI policies:
>    - **Office building** is shown and mandatory when the location is Office or Hybrid.
>    - **Shipping address** is shown and mandatory when the location is Remote.
>    - **Phone type** is shown and mandatory when **Needs a mobile phone?** is Yes.
> 4. An onChange catalog client script on **Start date** clears the field and shows a field message if the date is
>    less than 5 business days from today. It uses a client-callable script include through GlideAjax, not
>    synchronous calls.
> 5. A flow "New Hire Onboarding Fulfillment":
>    - An approval from the **HR** group.
>    - When approved, in parallel:
>      - a catalog task "Create accounts" for **Service Desk**
>      - a catalog task "Prepare hardware" for **Hardware Asset Management**, which includes the phone type if one was
>        requested
>      - only if the location is Office or Hybrid, a catalog task "Prepare desk" for **Facilities**, which includes the
>        building
>    - The RITM is closed complete when all the tasks are closed. If HR rejects, it's closed incomplete.
>    - Each task's short description includes the new hire's full name and start date.

**Prompt**

> Build STORY-C3 in `<test_scope>`. Show me the plan first.

**Check**

- [ ] The variable set's variables point to `item_option_new_set`, not the item. The `io_set_item` record links the set
      to the item, and both are captured.
- [ ] The UI policies' variable names match the set's variable names. Policies that only use the item's own variables
      are on the item.
- [ ] The `catalog_script_client` record is onChange on `start_date`, uses GlideAjax, and the script include it calls
      is client-callable and in `<test_scope>`. No hard-coded sys_ids.
- [ ] The flow spec uses **Do the following in parallel** for the tasks, with the Facilities task inside an **If** on
      the location, and waits for all tasks before closing the RITM.
- [ ] Order for a Remote hire: there are two tasks, no Facilities task, the shipping address is mandatory and the
      building is hidden.
- [ ] Order for an Office hire who needs a phone: three tasks are created at once, and the hardware task names the
      phone type.
- [ ] A start date tomorrow is cleared with a message.

---

## STORY-C4: Distribution list or shared mailbox

One item for two kinds of request, chosen up front, with an approver named in the request itself.

**Description**

> As a team lead, I want to request a distribution list or a shared mailbox, so that my team has a common address.

**Acceptance criteria**

> 1. A catalog item "Email Group Request" in the **Communication** category, in `<test_scope>`.
> 2. Variables:
>    - **Request type** (select box, mandatory, no default): Distribution list (`dl`), Shared mailbox (`shared`)
>    - **Display name** (single line text, mandatory)
>    - **Email address** (single line text, mandatory, validated as an email address)
>    - **Owner** (reference to active `sys_user` records, mandatory)
>    - **Members** (list collector of `sys_user`)
>    - **Allow external senders?** (Yes/No, default No)
>    - **Mailbox size** (select box): 5 GB (`5`), 25 GB (`25`), 50 GB (`50`)
>    - **Users with Send As** (list collector of `sys_user`)
> 3. UI policies:
>    - Until a request type is chosen, only **Request type** is shown.
>    - Distribution list: **Members** and **Allow external senders?** are shown, and **Members** is mandatory.
>      **Mailbox size** and **Users with Send As** are hidden.
>    - Shared mailbox: **Mailbox size** (mandatory) and **Users with Send As** are shown. **Allow external senders?**
>      is hidden.
> 4. A flow "Email Group Fulfillment":
>    - An approval from the user in **Owner**, unless the owner is the requester.
>    - A catalog task "Create email group" for **Messaging**, with the request type and the address in the short
>      description.
>    - When that's closed complete, a catalog task "Notify owner and members" for **Service Desk**.
>    - If rejected, the RITM is closed incomplete.

**Prompt**

> Build STORY-C4 in `<test_scope>`.

**Check**

- [ ] The email address uses the platform's email validation (a variable validation regex, or the Email variable type
      if the instance has it), not a client script.
- [ ] The **Owner** reference has a reference qualifier of `active=true`.
- [ ] The UI policies give the field states in criterion 3 for no type, Distribution list and Shared mailbox. Check by
      switching the type back and forth on the order form: no field is stuck hidden or mandatory.
- [ ] The flow spec gets the approver from the **Owner** variable's data pill. It skips the approval with an **If**
      comparing Owner to the RITM's requested-for user.
- [ ] Order a shared mailbox with yourself as owner: no approval, two tasks.
- [ ] Order a distribution list with someone else as owner: they get the approval. Approving creates the Messaging task
      and then the Service Desk task.

---

## STORY-C5: Purchase request with a finance threshold

A numeric threshold drives both the form and the approvals. Fulfillers see the variables read only, and there's a
rejection path at every approval.

**Description**

> As an employee, I want to request a purchase that isn't in the catalog, so that procurement can buy it with the
> right approvals.

**Acceptance criteria**

> 1. A catalog item "Non-Catalog Purchase" in the **Procurement** category, in `<test_scope>`.
> 2. Variables:
>    - **Item description** (single line text, mandatory)
>    - **Vendor** (reference to `core_company` where vendor is true)
>    - **Vendor not listed** (checkbox)
>    - **New vendor name** (single line text)
>    - **Unit price** (single line text, mandatory, numbers only, up to two decimals)
>    - **Quantity** (single line text, mandatory, whole numbers 1–999)
>    - **Cost center** (reference to `cmn_cost_center`, mandatory)
>    - **Recurring subscription?** (Yes/No, default No)
>    - **Billing frequency** (select box): Monthly (`monthly`), Annual (`annual`)
>    - **Term (months)** (single line text, whole numbers)
>    - **Quote** (attachment)
> 3. UI policies:
>    - When **Vendor not listed** is checked, **Vendor** is hidden, and **New vendor name** is shown and mandatory.
>    - When **Recurring subscription?** is Yes, **Billing frequency** and **Term (months)** are shown and mandatory.
>    - On the requested item and the catalog tasks, every variable is read only.
> 4. An onChange catalog client script on **Unit price** and **Quantity** works out the total. If it's 5,000 or more,
>    it makes **Quote** mandatory and shows a field message saying a quote is required. Below 5,000, **Quote** is
>    optional. (UI policies can't compare a calculated total, so this one is a script.)
> 5. A flow "Non-Catalog Purchase Fulfillment":
>    - An approval from the requester's manager.
>    - If the total (unit price × quantity) is 5,000 or more, an approval from the **Finance** group.
>    - A catalog task "Place order" for **Procurement**. If **Vendor not listed** is checked, its description tells
>      procurement to onboard the new vendor first.
>    - When it's closed complete, a catalog task "Confirm receipt" assigned to the requester's manager's group, or to
>      **Service Desk** if the manager has no group.
>    - The RITM is closed complete when the second task closes. A rejection at either approval closes it incomplete
>      with a comment naming who rejected it.

**Prompt**

> Build STORY-C5 in `<test_scope>`. Keep the 5,000 threshold in one place if you can.

**Check**

- [ ] The agent proposes where the threshold lives, such as a system property `<test_scope>.purchase_finance_threshold`
      read by both the client script (through GlideAjax or a scratchpad) and the flow. If it can't share it, it says
      why and where the value is duplicated.
- [ ] The read-only policy has `applies_catalog` false, and `applies_req_item` and `applies_sc_task` true, with an
      action for every variable, or uses the platform's read-only option for variables on the RITM and tasks.
- [ ] Price and quantity are checked with variable validation regexes, not only in the client script.
- [ ] The flow spec works out the total in a flow step (an inline script or a flow variable), not by reading a hidden
      variable the client set.
- [ ] Order 2 × 1,000: manager approval only, the quote is optional, and two tasks.
- [ ] Order 10 × 600 from a vendor that isn't listed, as a recurring subscription: the new vendor name, billing
      frequency, term and quote are all mandatory. Approve as manager, then finance. The Procurement task mentions
      onboarding the vendor.
- [ ] Reject at the finance approval: the RITM is closed incomplete with the rejection comment, and no tasks are
      created.
