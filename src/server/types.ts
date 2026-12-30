/**
 * The contract between the tools and the target instance. Unlike the container server, calls are
 * synchronous: RESTMessageV2.execute() blocks, and a synchronous contract avoids depending on how the
 * instance engine schedules promises inside a Scripted REST transaction (spike item 1).
 */

export type Params = Record<string, string | number | boolean | undefined>

/**
 * A file held on the control instance for the rest of the request, e.g. a target attachment that was
 * downloaded so it can be uploaded again. Scoped scripts can't hold binary data in memory, so files
 * travel as temporary control-instance attachments.
 */
export interface StagedFile {
    staged_id: string
    content_type: string
}

/** A raw request body (Attachment API uploads) instead of JSON. */
export type Upload = { contentType: string } & ({ text: string } | { base64: string } | { staged: StagedFile })

export interface RequestOptions {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    params?: Params
    /** Sent as JSON. */
    body?: unknown
    /** Sent as the raw body with its content type, instead of `body`. */
    upload?: Upload
    /** Keep the response body as a staged file instead of parsing JSON: the call returns a StagedFile. */
    download?: boolean
}

/** Calls a REST path on the target instance and returns the response's `result` field. Throws a ServiceNow error. */
export type SnClient = <T = any>(path: string, opts?: RequestOptions) => T

/** Who called the MCP endpoint on the control instance. The target only ever sees its agent account. */
export interface Caller {
    user_name: string
    name: string
}
