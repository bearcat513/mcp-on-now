/** Builds the tool set for one request: replaces createServer/registerTools from src/tools/index.ts. */
import type { ServerConfig } from '../config.ts'
import { makeMetadata, type RequestCache } from '../metadata.ts'
import { makePolicy } from '../policy.ts'
import { applyProfile, DEFAULT_PROFILE, PROFILES, type ProfileName } from '../profiles.ts'
import { APPROVAL_TABLE, registerApprove, registerMyApprovals, registerReject } from '../tools/approvals/approvals.ts'
import { registerAggregate } from '../tools/core/aggregate.ts'
import { registerDescribeTable } from '../tools/core/describe-table.ts'
import { registerFindTables } from '../tools/core/find-tables.ts'
import { registerGetChoices } from '../tools/core/get-choices.ts'
import { registerGetRecord } from '../tools/core/get-record.ts'
import { registerQuery } from '../tools/core/query.ts'
import { registerWhoami } from '../tools/core/whoami.ts'
import { registerAddComment, registerAddWorkNote, registerGetJournal } from '../tools/journal/journal.ts'
import { KB_TABLE, registerSearchKnowledge } from '../tools/knowledge/knowledge.ts'
import { registerCreateRecord, registerUpdateRecord } from '../tools/records/records.ts'
import { registerDevAttachFile, registerDevDeleteArtifact, registerDevMoveUpdates, registerDevSaveArtifact } from '../tools/development/artifacts.ts'
import { registerDevFlowActions, registerDevFlowGet, registerDevFlowPublish, registerDevFlowSave } from '../tools/development/flow-designer.ts'
import { STORY_TABLE, UPDATE_SET_TABLE } from '../tools/development/shared.ts'
import {
    registerDevAttachRunLog,
    registerDevCreateScrumTasks,
    registerDevGetStory,
    registerDevRecordTestSteps,
    registerDevUpdateScrumTask,
} from '../tools/development/story.ts'
import {
    registerDevBatchUpdateSets,
    registerDevCompleteUpdateSet,
    registerDevContext,
    registerDevCreateUpdateSet,
    registerDevReviewUpdateSet,
    registerDevSwitchContext,
} from '../tools/development/update-sets.ts'
import type { Caller, SnClient } from '../types.ts'
import type { RegisteredTool, RegisterTool, ToolContext } from './registry.ts'

export const SERVER_NAME = 'servicenow-mcp-control'
export const VERSION = '0.1.0'

export const SERVER_INSTRUCTIONS = `Tools for reading (and, if enabled, writing) ServiceNow data on one target instance, as that
target's agent account.
Workflow:
1. Record numbers (INC0010023, CHG…, RITM…, KB…): sn_get_record with just the number; sn_get_journal for its comments/work notes
2. "How do I…" questions: sn_search_knowledge
3. Pending approvals: sn_my_approvals
4. Otherwise: sn_find_tables to find the table, sn_describe_table for its fields, sn_get_choices for values of choice fields like state,
   then sn_query / sn_aggregate to read
5. Writes (only when enabled): sn_add_comment / sn_add_work_note, sn_approve / sn_reject, sn_create_record / sn_update_record.
   Always show the user exactly what will change and get their confirmation first.
Tips: pass fields to sn_query and keep limit small. Use sn_aggregate for counts and averages. Use sn_whoami or
javascript:gs.getUserID() in encoded queries for "me"/"my" (the agent account). Invalid field names in an encoded query are
silently ignored by ServiceNow, so check names with sn_describe_table.`

export interface BuiltServer {
    tools: RegisteredTool[]
    instructions: string
}

export interface BuildOptions {
    /** Metadata cache for this request; a fresh one when omitted. */
    cache?: RequestCache
    /** The control-instance user making the request. */
    caller?: Caller
}

/** The tools a profile serves under a target's config, plus its instructions. */
export function buildServer(sn: SnClient, targetConfig: ServerConfig, profileName: ProfileName = DEFAULT_PROFILE, opts: BuildOptions = {}): BuiltServer {
    const profile = PROFILES[profileName]
    const config: ServerConfig = { ...targetConfig, ...applyProfile(targetConfig, profile) }
    const allowedNames = profile.tools ? new Set(profile.tools) : null
    const meta = makeMetadata(sn, opts.cache)
    const policy = makePolicy(config, meta)
    const registered: RegisteredTool[] = []
    const tool: ToolContext['tool'] = (name, def, handler) => {
        if (!allowedNames || allowedNames.has(name)) registered.push({ name, ...def, handler })
    }
    const ctx: ToolContext = { sn, config, meta, policy, caller: opts.caller ?? null, tool }

    const tools: RegisterTool[] = [
        registerFindTables,
        registerDescribeTable,
        registerGetChoices,
        registerQuery,
        registerGetRecord,
        registerAggregate,
        registerWhoami,
        registerGetJournal,
    ]
    // Purpose-built tools appear only when their table is allowed.
    if (policy.canRead(KB_TABLE)) tools.push(registerSearchKnowledge)
    if (policy.canRead(APPROVAL_TABLE)) tools.push(registerMyApprovals)

    const writes = config.readOnly ? new Set() : config.writeTools
    if (writes.has('generic') && config.writableTables) tools.push(registerCreateRecord, registerUpdateRecord)
    if (writes.has('comments')) tools.push(registerAddComment, registerAddWorkNote)
    if (writes.has('approvals') && policy.canRead(APPROVAL_TABLE)) tools.push(registerApprove, registerReject)

    // The development toolkit is served only by profiles that opt in (the dev profile), never by default.
    if (profile.toolkits?.includes('development') && policy.canRead(STORY_TABLE) && policy.canRead(UPDATE_SET_TABLE)) {
        tools.push(registerDevGetStory, registerDevContext, registerDevReviewUpdateSet)
        if (writes.has('development')) {
            tools.push(
                registerDevCreateScrumTasks,
                registerDevUpdateScrumTask,
                registerDevCreateUpdateSet,
                registerDevSwitchContext,
                registerDevBatchUpdateSets,
                registerDevSaveArtifact,
                registerDevDeleteArtifact,
                registerDevAttachFile,
                registerDevMoveUpdates,
                registerDevRecordTestSteps,
                registerDevAttachRunLog,
                registerDevCompleteUpdateSet,
            )
        }
        // Flow authoring (docs/flow_designer_rest.md): opt in per target. The Flow Designer calls are further
        // refused on releases without a verified adapter (tools/development/flow-adapters.ts).
        if (config.allowFlowAuthoring) {
            tools.push(registerDevFlowActions, registerDevFlowGet)
            if (writes.has('development')) tools.push(registerDevFlowSave, registerDevFlowPublish)
        }
    }

    for (const r of tools) r(ctx)
    return { tools: registered, instructions: profile.instructions ?? SERVER_INSTRUCTIONS }
}

/** The names of the tools a profile serves under a config, without a target to call. */
export function toolNames(config: ServerConfig, profile: ProfileName = DEFAULT_PROFILE): string[] {
    const notConnected = (() => {
        throw new Error('not connected')
    }) as SnClient
    return buildServer(notConnected, config, profile).tools.map((t) => t.name)
}
