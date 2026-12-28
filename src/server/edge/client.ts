/** SnClient on RESTMessageV2: replaces makeClient in src/servicenow.ts. */
import { RESTMessageV2 } from '@servicenow/glide/sn_ws'
import type { TargetAuth } from '../config.ts'
import { serviceNowError } from '../errors.ts'
import { SERVER_NAME, VERSION } from '../mcp/server.ts'
import { interpretResponse, transportError } from '../response.ts'
import { utf8Bytes, withTraffic, type Send, type TrafficLog } from '../traffic.ts'
import type { SnClient, StagedFile } from '../types.ts'
import type { Staging } from './staging.ts'

/**
 * One outbound call per request, synchronous. No retries: scoped scripts have no supported way to wait,
 * so a 429/503 is reported to the model with a hint instead. Binary bodies go through `staging`.
 * Every exchange, failed or not, is reported to `log` for the transaction table.
 */
export function makeTargetClient(baseUrl: string, auth: TargetAuth, timeoutMs: number, staging?: Staging, log?: TrafficLog): SnClient {
    const needStaging = (): Staging => {
        if (!staging) throw new Error('Binary transfers need a staging area on the control instance')
        return staging
    }

    const send: Send = (path, { method = 'GET', params = {}, body, upload, download = false }, seen) => {
        const rm = new RESTMessageV2()
        rm.setEndpoint(`${baseUrl}${path}`)
        rm.setHttpMethod(method.toLowerCase())
        rm.setHttpTimeout(timeoutMs)
        rm.setFollowRedirect(false) // a redirect usually means a login page; never follow it with credentials
        rm.setAuthenticationProfile(auth.type, auth.profileSysId)
        rm.setRequestHeader('Accept', download ? '*/*' : 'application/json')
        rm.setRequestHeader('User-Agent', `${SERVER_NAME}/${VERSION}`)
        rm.setQueryParameter('sysparm_exclude_reference_link', 'true')
        for (const [k, v] of Object.entries(params)) {
            if (v !== undefined) rm.setQueryParameter(k, String(v))
        }
        if (upload) {
            rm.setRequestHeader('Content-Type', upload.contentType)
            if ('text' in upload) rm.setRequestBody(upload.text)
            else if ('base64' in upload) rm.setRequestBodyFromAttachment(needStaging().fromBase64(upload.base64, upload.contentType))
            else rm.setRequestBodyFromAttachment(upload.staged.staged_id)
        } else if (body !== undefined) {
            rm.setRequestHeader('Content-Type', 'application/json')
            rm.setRequestBody(JSON.stringify(body))
        }
        if (download) {
            const s = needStaging()
            rm.saveResponseBodyAsAttachment(s.table, s.recordSysId, 'mcp-download')
        }

        let status: number
        let text: string
        let stagedId = ''
        let contentType = ''
        try {
            const res = rm.execute()
            status = Number(res.getStatusCode())
            seen.status = status || 0
            contentType = String(res.getHeader('Content-Type') ?? '')
            if (download) {
                // The body went to an attachment: getBody() throws once saveResponseBodyAsAttachment is set.
                stagedId = String(res.getResponseAttachmentSysid() ?? '')
                staging?.track(stagedId)
                const length = Number(res.getHeader('Content-Length'))
                if (Number.isFinite(length) && length >= 0) seen.responseBytes = length
                // A failed download's body is the error JSON: read it back so the error says why.
                text = status >= 200 && status < 300 ? '' : (staging?.readText(stagedId) ?? '')
            } else {
                text = String(res.getBody() ?? '')
                seen.responseBytes = utf8Bytes(text)
            }
            seen.responseType = contentType
            if (!status) throw transportError(String(res.getErrorMessage() ?? ''), timeoutMs)
        } catch (err) {
            if ((err as { mcpKind?: string })?.mcpKind) throw err
            throw transportError(err instanceof Error ? err.message : String(err), timeoutMs)
        }

        if (download && status >= 200 && status < 300) {
            if (!stagedId) throw serviceNowError(status, 'The target returned the file, but the control instance could not stage it')
            return { staged_id: stagedId, content_type: contentType.split(';')[0]!.trim() || 'application/octet-stream' } satisfies StagedFile
        }
        return interpretResponse(status, text, method)
    }

    return withTraffic(send, log)
}
