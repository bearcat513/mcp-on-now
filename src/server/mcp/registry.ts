/** Tool registration and execution: replaces McpServer.registerTool and makeToolRegistrar. */
import type { ServerConfig } from '../config.ts'
import { describeError, type ErrorKind } from '../errors.ts'
import type { Metadata } from '../metadata.ts'
import type { Policy } from '../policy.ts'
import { publicSchema, validate, type JsonSchema } from '../schema.ts'
import type { Caller, SnClient } from '../types.ts'

export interface ToolAnnotations {
    readOnlyHint?: boolean
    destructiveHint?: boolean
    idempotentHint?: boolean
    openWorldHint?: boolean
}

export interface ToolDefinition {
    title: string
    description: string
    /** An object schema built with obj() from ../schema. */
    inputSchema: JsonSchema
    annotations: ToolAnnotations
}

/** Per-call details the audit table records for this call. */
export interface CallAudit {
    ms?: number
    error_kind?: ErrorKind
    sn_status?: number
    /** For writes: the record written and the names (never values) of the fields set. */
    sys_id?: string
    fields?: string[]
}

export interface CallInfo {
    audit(details: Pick<CallAudit, 'sys_id' | 'fields'>): void
}

/** Receives validated arguments (defaults filled in); returns data (sent as JSON) or throws (sent as a tool error). */
export type ToolHandler = (args: any, call: CallInfo) => unknown

export interface RegisteredTool extends ToolDefinition {
    name: string
    handler: ToolHandler
}

export interface ToolContext {
    sn: SnClient
    config: ServerConfig
    meta: Metadata
    policy: Policy
    /** The control-instance user who made the request; null when unknown (tests, tool listing). */
    caller: Caller | null
    tool(name: string, def: ToolDefinition, handler: ToolHandler): void
}

export type RegisterTool = (ctx: ToolContext) => void

export interface ToolResult {
    content: Array<{ type: 'text'; text: string }>
    isError?: boolean
}

/** The tools/list entry for a tool. */
export const listEntry = (t: RegisteredTool) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    inputSchema: publicSchema(t.inputSchema),
    annotations: { title: t.title, ...t.annotations },
})

const errorResult = (text: string): ToolResult => ({ isError: true, content: [{ type: 'text', text }] })

/** Validates the arguments and runs the tool. Never throws: failures become tool errors. */
export function runTool(tool: RegisteredTool, args: unknown, now: () => number = Date.now): { result: ToolResult; audit: CallAudit } {
    const started = now()
    const audit: CallAudit = {}
    let result: ToolResult
    const checked = validate(tool.inputSchema, args ?? {})
    if (checked.errors.length) {
        audit.error_kind = 'invalid_input'
        result = errorResult(`Invalid arguments for ${tool.name}: ${checked.errors.join('; ')}`)
    } else {
        try {
            const data = tool.handler(checked.value, { audit: (d) => Object.assign(audit, d) })
            result = { content: [{ type: 'text', text: JSON.stringify(data ?? null) }] }
        } catch (err) {
            const { kind, snStatus, message } = describeError(err)
            audit.error_kind = kind
            if (snStatus !== undefined) audit.sn_status = snStatus
            result = errorResult(message)
        }
    }
    audit.ms = now() - started
    return { result, audit }
}
