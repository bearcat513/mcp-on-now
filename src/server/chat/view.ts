/**
 * What the chat REST API accepts and returns: request checks and the shapes the page renders. Pure; McpChat
 * (the Script Include behind /api/x_1040823_mcp_now/chat) reads and writes the tables and calls these.
 */
import { profileRefusal, type Target } from '../config.ts'
import { buildServer } from '../mcp/server.ts'
import { PROFILES, type ProfileName } from '../profiles.ts'
import type { SnClient } from '../types.ts'
import type { ContentBlock } from './anthropic.ts'
import type { Decision } from './loop.ts'
import { needsApproval } from './tools.ts'

export const MAX_USER_TEXT = 20000
export const MAX_TITLE = 100
export const PREVIEW_CHARS = 2000

export type Checked<T> = { value: T; error?: undefined } | { value?: undefined; error: string }

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

export function parseNewChat(body: unknown): Checked<{ target: string; profile: string }> {
    if (!isObject(body)) return { error: 'Send a JSON object: { "target": "<name>", "profile": "<profile>" }' }
    const target = typeof body.target === 'string' ? body.target.trim().toLowerCase() : ''
    const profile = typeof body.profile === 'string' ? body.profile.trim().toLowerCase() : ''
    if (!target || !profile) return { error: '"target" and "profile" are required' }
    return { value: { target, profile } }
}

export function parseUserText(body: unknown): Checked<string> {
    const text = isObject(body) && typeof body.text === 'string' ? body.text.trim() : ''
    if (!text) return { error: '"text" is required' }
    if (text.length > MAX_USER_TEXT) return { error: `"text" is longer than ${MAX_USER_TEXT} characters` }
    return { value: text }
}

export function parseDecision(body: unknown): Checked<'approved' | 'rejected'> {
    const d = isObject(body) ? body.decision : undefined
    if (d === 'approve' || d === 'approved') return { value: 'approved' }
    if (d === 'reject' || d === 'rejected') return { value: 'rejected' }
    return { error: '"decision" must be "approve" or "reject"' }
}

export function parseTitle(body: unknown): Checked<string> {
    const title = isObject(body) && typeof body.title === 'string' ? body.title.trim() : ''
    if (!title) return { error: '"title" is required' }
    return { value: title.slice(0, MAX_TITLE) }
}

/** A chat's title from its first message: the first line, shortened. */
export function titleFrom(text: string): string {
    const line = text.split('\n').find((l) => l.trim())?.trim() ?? 'New chat'
    return line.length > 60 ? `${line.slice(0, 57)}…` : line
}

// ---------------------------------------------------------------------------
// Targets and profiles the page offers

export interface ProfileChoice {
    name: string
    description: string
    /** Tools that change the target are served (each call still needs the user's approval). */
    writes: boolean
    tools: number
}

export interface TargetChoice {
    name: string
    environment: string
    production: boolean
    readOnly: boolean
    profiles: ProfileChoice[]
    /** Why a chat with this target can't call the Claude API (shown on the page), or '' when it can. */
    problem: string
}

/** Why a chat with this target can't call the Claude API, or '' when its record names a credential alias. */
export function chatSetupProblem(target: Pick<Target, 'name' | 'chatCredentialAlias'>): string {
    if (target.chatCredentialAlias) return ''
    return `Chat is not set up for target "${target.name}": an MCP admin needs to set its Chat API key (credential alias) to a Connection & Credential alias holding the Anthropic API key.`
}

const notConnected = (() => {
    throw new Error('not connected')
}) as SnClient

/** The profiles this target serves to the chat, with whether each can write. */
export function targetChoice(target: Target): TargetChoice {
    const profiles: ProfileChoice[] = []
    for (const name of target.profiles) {
        if (profileRefusal(target, name)) continue
        const tools = buildServer(notConnected, target.config, name as ProfileName).tools
        profiles.push({ name, description: PROFILES[name as ProfileName].description, writes: tools.some(needsApproval), tools: tools.length })
    }
    return {
        name: target.name,
        environment: target.environment,
        production: target.environment === 'production',
        readOnly: target.config.readOnly,
        profiles,
        problem: chatSetupProblem(target),
    }
}

/** Why this profile can't be chatted with on this target, or null. */
export function chatProfileRefusal(target: Pick<Target, 'name' | 'environment' | 'profiles'>, profile: string): string | null {
    const refusal = profileRefusal(target, profile)
    if (refusal) return refusal
    if (!target.profiles.includes(profile as ProfileName)) return `Target "${target.name}" does not serve the "${profile}" profile.`
    return null
}

// ---------------------------------------------------------------------------
// Messages and calls, as the page renders them

export type Part =
    | { type: 'text'; text: string }
    | { type: 'tool_use'; id: string; name: string }
    | { type: 'note'; text: string }

export interface MessageView {
    sequence: number
    role: 'user' | 'assistant' | 'notice'
    parts: Part[]
    created: string
}

/** The parts of a stored message the page shows. Thinking is never shown; tool results appear on the call cards. */
export function messageParts(role: string, content: unknown): Part[] {
    if (typeof content === 'string') return content ? [{ type: 'text', text: content }] : []
    if (!Array.isArray(content)) return []
    const parts: Part[] = []
    for (const b of content as ContentBlock[]) {
        if (!b || typeof b !== 'object') continue
        if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) parts.push({ type: 'text', text: b.text })
        else if (role === 'assistant' && b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string') {
            parts.push({ type: 'tool_use', id: b.id, name: b.name })
        } else if (role === 'assistant' && b.type === 'fallback') {
            const to = isObject(b.to) && typeof b.to.model === 'string' ? b.to.model : 'a fallback model'
            parts.push({ type: 'note', text: `Answered by ${to}.` })
        }
    }
    return parts
}

export interface CallView {
    id: string
    name: string
    input: unknown
    needsApproval: boolean
    decision: Decision
    done: boolean
    isError: boolean
    preview: string
    decidedBy: string
    decidedAt: string
}

/** The start of a tool result, for the call card. */
export function preview(text: string): string {
    return text.length > PREVIEW_CHARS ? `${text.slice(0, PREVIEW_CHARS)}…` : text
}

/** Chat states. idle: ready for a message; running: the worker has it; awaiting_approval: a call waits for the user. */
export const CHAT_STATES = ['idle', 'running', 'awaiting_approval', 'error'] as const
export type ChatState = (typeof CHAT_STATES)[number]
