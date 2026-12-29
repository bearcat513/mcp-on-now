/**
 * How a request to the target is put on the wire. Pure, so it's testable off-instance; McpTargetClient uses it.
 *
 * RESTMessageV2 treats `${name}` in the request body, the endpoint and query parameters as a variable to fill
 * from setStringParameter(), and replaces any it doesn't know with ''. A value such as a Service Portal template
 * (`${Chess}`) or a script with template literals would reach the target with every `${…}` removed. So:
 *   - JSON bodies send `$` as the JSON escape `\u0024`, which the target parses back to `$`;
 *   - the query string is built here, percent-encoded (`$` → `%24`), and passed in the endpoint, not through
 *     setQueryParameter();
 *   - a text body containing `${` can't be escaped, so the client sends it from a staged attachment instead.
 * Verified on the instance: `${Chess}` in a body or query parameter is dropped; `\u0024{Chess}` in a JSON body
 * and `%24%7BChess%7D` in the endpoint arrive intact.
 */

/** The JSON request body, with every `$` escaped so RESTMessageV2 can't substitute it. */
export function jsonBody(body: unknown): string {
    // `$` can only occur inside JSON strings, where `\u0024` means the same character.
    return JSON.stringify(body).replace(/\$/g, '\\u0024')
}

/** The percent-encoded query string (no leading `?`), always with sysparm_exclude_reference_link=true. */
export function queryString(params: Record<string, unknown> = {}): string {
    const all: Record<string, unknown> = { sysparm_exclude_reference_link: 'true', ...params }
    return Object.keys(all)
        .filter((k) => all[k] !== undefined && all[k] !== null)
        .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(all[k]))}`)
        .join('&')
}

/** The full endpoint: base URL + path + query string. */
export function endpoint(baseUrl: string, path: string, params?: Record<string, unknown>): string {
    return `${baseUrl}${path}?${queryString(params)}`
}

/** True when RESTMessageV2 would rewrite this text body (it contains `${`). */
export function needsStaging(text: string): boolean {
    return text.indexOf('${') >= 0
}
