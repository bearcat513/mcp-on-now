/** Turns a target response into the Table API `result`, or a ServiceNow error. Pure, so it's testable off-instance. */
import { HINTS, serviceNowError } from './errors.ts'

export const DEFAULT_TIMEOUT_MS = 30_000

/** A request that got no HTTP response (connection refused, DNS, timeout). */
export function transportError(message: string, timeoutMs: number) {
    if (/time[ -]?d? ?out/i.test(message)) {
        return serviceNowError(
            0,
            `Target request failed: timed out after ${timeoutMs / 1000}s. Try a narrower query (fewer fields, a smaller limit) or try again.`,
            true,
        )
    }
    return serviceNowError(0, `Target request failed: ${message || 'no response'}`)
}

export function interpretResponse(status: number, text: string, method: string): unknown {
    const ok = status >= 200 && status < 300
    if (ok && !text && (status === 204 || method === 'DELETE')) return undefined
    let json: any
    try {
        json = text ? JSON.parse(text) : undefined
    } catch {
        json = undefined
    }

    if (!ok) {
        // 3xx usually means a login page: redirects are never followed with the credentials.
        const e = json?.error
        const detail = [e?.message, e?.detail].filter(Boolean).join(' – ') || text.slice(0, 300) || `HTTP ${status}`
        const hint = HINTS[status]
        throw serviceNowError(status, `ServiceNow ${status}: ${detail}${hint ? `. ${hint}` : ''}`)
    }
    if (json === undefined) {
        throw serviceNowError(status, `The target returned a non-JSON response (${status})`)
    }
    return json.result
}
