/**
 * Errors are plain Error objects tagged with a `kind`: the instance engine doesn't allow subclassing
 * built-ins, so `class ServiceNowError extends Error` from the container server can't be used.
 */

export type ErrorKind =
    | 'invalid_input'
    | 'auth'
    | 'acl'
    | 'not_found'
    | 'rate_limit'
    | 'bad_request'
    | 'timeout'
    | 'network'
    | 'upstream'
    | 'internal'

export interface TaggedError extends Error {
    mcpKind?: 'input' | 'servicenow'
    /** HTTP status the target returned; 0 = no response. */
    snStatus?: number
    timedOut?: boolean
}

/** An input problem the model can fix; reported as a tool error without calling the target. */
export function inputError(message: string): TaggedError {
    const err: TaggedError = new Error(message)
    err.mcpKind = 'input'
    return err
}

export function serviceNowError(status: number, message: string, timedOut = false): TaggedError {
    const err: TaggedError = new Error(message)
    err.mcpKind = 'servicenow'
    err.snStatus = status
    err.timedOut = timedOut
    return err
}

export const isInputError = (err: unknown): boolean => (err as TaggedError | null)?.mcpKind === 'input'

export const isServiceNowError = (err: unknown, status?: number): boolean => {
    const e = err as TaggedError | null
    return e?.mcpKind === 'servicenow' && (status === undefined || e.snStatus === status)
}

export const snStatusOf = (err: unknown): number | undefined =>
    isServiceNowError(err) ? (err as TaggedError).snStatus : undefined

/** What the model should do about an error, appended to the target's message. */
export const HINTS: Record<number, string> = {
    401: 'The target instance rejected the control instance\'s credentials. Tell the user; an MCP admin must fix the target\'s credential profile.',
    403: "The agent account's roles or ACLs on the target don't allow this. Don't retry; tell the user it has no access.",
    404: 'No such record or table, or the agent account can\'t see it.',
    429: 'The target instance is rate-limiting requests. Wait a moment, then try again.',
    500: 'The target instance had an internal error. Try again later.',
    502: 'The target instance is unreachable or restarting. Try again later.',
    503: 'The target instance is unavailable or overloaded. Try again later.',
    504: 'The target instance took too long. Try a narrower query or try again later.',
}

/** Classifies an error for the audit table. */
export function describeError(err: unknown): { kind: ErrorKind; snStatus?: number; message: string } {
    const message = err instanceof Error ? err.message : String(err)
    if (isInputError(err)) return { kind: 'invalid_input', message }
    if (isServiceNowError(err)) {
        const e = err as TaggedError
        const s = e.snStatus ?? 0
        const kind: ErrorKind =
            s === 0
                ? e.timedOut
                    ? 'timeout'
                    : 'network'
                : s === 401
                  ? 'auth'
                  : s === 403
                    ? 'acl'
                    : s === 404
                      ? 'not_found'
                      : s === 429
                        ? 'rate_limit'
                        : s === 400
                          ? 'bad_request'
                          : 'upstream'
        return { kind, snStatus: s, message }
    }
    return { kind: 'internal', message }
}
