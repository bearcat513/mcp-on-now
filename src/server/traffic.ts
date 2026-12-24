/**
 * The transaction log: one x_1040823_mcp_now_transaction row per HTTP exchange between the control instance
 * and a target. Like the audit table it records the shape of the data flow (path, parameter and field names,
 * sizes, status, timing), never field values. Pure, so it's testable off-instance.
 */
import { describeError } from './errors.ts'
import type { RequestOptions, SnClient } from './types.ts'

export type BodyKind = 'none' | 'json' | 'text' | 'binary'

/** What the client saw of one exchange with the target. */
export interface Exchange {
    path: string
    opts: RequestOptions
    /** HTTP status; 0 = no response. */
    status: number
    responseBytes?: number
    responseType?: string
    ms: number
    /** What the call returned, when it succeeded. */
    result?: unknown
    /** What it threw, when it failed. */
    error?: unknown
}

/** The column values of one transaction row (the request-level columns are added by the writer). */
export interface TransactionRow {
    /** Order within the request to the control instance, from 1. */
    sequence: number
    method: string
    /** Path on the target, without the query string. */
    path: string
    /** Query parameter names, never values. */
    params: string
    request_kind: BodyKind
    request_bytes?: number
    /** Top-level field names of a JSON body, never values. */
    request_fields: string
    status: number
    response_kind: BodyKind
    response_bytes?: number
    /** Records in the response's result: its length for a list, 1 for one record, 0 for none. */
    records?: number
    ms: number
    is_error: boolean
    error_kind: string
    error_message: string
}

/** What the transport saw of the response, filled in as the exchange goes. */
export interface Seen {
    /** HTTP status; stays 0 when there was no response. */
    status: number
    responseBytes?: number
    responseType?: string
}

/** Sends one request; fills in `seen` as it learns about the response. */
export type Send = (path: string, opts: RequestOptions, seen: Seen) => unknown

/** An SnClient that reports every exchange to `log`, whether it returned or threw. */
export function withTraffic(send: Send, log?: TrafficLog, now: () => number = Date.now): SnClient {
    return ((path: string, opts: RequestOptions = {}) => {
        const started = now()
        const seen: Seen = { status: 0 }
        const report = (outcome: { result: unknown } | { error: unknown }) => log?.observe({ path, opts, ...seen, ms: now() - started, ...outcome })
        let result: unknown
        try {
            result = send(path, opts, seen)
        } catch (error) {
            report({ error })
            throw error
        }
        report({ result })
        return result
    }) as SnClient
}

export interface TrafficLog {
    /** Records one exchange. Never throws. */
    observe(x: Exchange): void
    /** The rows observed since the last drain, in order. */
    drain(): TransactionRow[]
}

const MAX_LIST = 1000
const MAX_MESSAGE = 1000

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const names = (keys: string[]) => clip(keys.join(','), MAX_LIST)
const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** UTF-8 length of a string, without TextEncoder (not available on the instance). */
export function utf8Bytes(s: string): number {
    if (!/[^\x00-\x7f]/.test(s)) return s.length // the usual case, without a per-character loop over a large body
    let n = 0
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i)
        if (c < 0x80) n += 1
        else if (c < 0x800) n += 2
        else if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
            n += 4
            i++
        } else n += 3
    }
    return n
}

const base64Bytes = (b64: string) => {
    const s = b64.replace(/\s/g, '')
    const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0
    return Math.max(0, Math.floor((s.length * 3) / 4) - pad)
}

function describeRequest(opts: RequestOptions): Pick<TransactionRow, 'request_kind' | 'request_bytes' | 'request_fields'> {
    const { upload, body } = opts
    if (upload) {
        if ('text' in upload) return { request_kind: 'text', request_bytes: utf8Bytes(upload.text), request_fields: '' }
        if ('base64' in upload) return { request_kind: 'binary', request_bytes: base64Bytes(upload.base64), request_fields: '' }
        return { request_kind: 'binary', request_fields: '' } // a staged attachment: its size isn't known here
    }
    if (body === undefined) return { request_kind: 'none', request_bytes: 0, request_fields: '' }
    return { request_kind: 'json', request_bytes: utf8Bytes(JSON.stringify(body)), request_fields: isObject(body) ? names(Object.keys(body)) : '' }
}

function countRecords(result: unknown): number | undefined {
    if (Array.isArray(result)) return result.length
    if (result === undefined || result === null) return 0
    return isObject(result) ? 1 : undefined
}

/** Turns one exchange into its row. */
export function summarize(x: Exchange, sequence: number): TransactionRow {
    const failed = x.error !== undefined
    const err = failed ? describeError(x.error) : undefined
    const responseKind: BodyKind = x.opts.download
        ? 'binary'
        : !x.responseBytes
          ? 'none'
          : /json/i.test(x.responseType ?? '')
            ? 'json'
            : 'text'
    const records = failed || x.opts.download ? undefined : countRecords(x.result)
    return {
        sequence,
        method: (x.opts.method ?? 'GET').toUpperCase(),
        path: clip(x.path.split('?')[0]!, MAX_LIST),
        params: names(Object.keys(x.opts.params ?? {}).filter((k) => x.opts.params![k] !== undefined)),
        ...describeRequest(x.opts),
        status: x.status,
        response_kind: responseKind,
        ...(x.responseBytes !== undefined && { response_bytes: x.responseBytes }),
        ...(records !== undefined && { records }),
        ms: x.ms,
        is_error: failed,
        error_kind: err?.kind ?? '',
        error_message: err ? clip(err.message, MAX_MESSAGE) : '',
    }
}

export function makeTrafficLog(): TrafficLog {
    let sequence = 0
    let pending: TransactionRow[] = []
    return {
        observe(x) {
            sequence++
            try {
                pending.push(summarize(x, sequence))
            } catch {
                // A malformed exchange must not fail the call; the gap in sequence numbers shows it.
            }
        },
        drain() {
            const rows = pending
            pending = []
            return rows
        },
    }
}
