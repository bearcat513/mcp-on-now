/**
 * Temporary files for binary uploads and downloads. RESTMessageV2 in a scoped app can only send a string
 * or an existing attachment, and can only keep a binary response as an attachment, so binary content is
 * staged as attachments on the target's own record (x_1040823_mcp_now_target) and deleted when the
 * request ends.
 */
import { GlideRecord, GlideSysAttachment, gs } from '@servicenow/glide'
import { TARGET_TABLE } from './target-config.ts'

export interface Staging {
    /** Where downloads are saved: saveResponseBodyAsAttachment(table, recordSysId, ...). */
    table: string
    recordSysId: string
    /** Stages base64 content; returns the attachment's sys_id. */
    fromBase64(base64: string, contentType: string): string
    /** Remembers an attachment created elsewhere (a download) so it is deleted with the rest. */
    track(attachmentSysId: string): void
    /** Reads a staged file as text (e.g. the error body of a failed download); '' if it can't. Never throws. */
    readText(attachmentSysId: string): string
    /** Deletes every staged file. Never throws. */
    dispose(): void
}

export function makeStaging(targetSysId: string): Staging {
    const staged: string[] = []
    return {
        table: TARGET_TABLE,
        recordSysId: targetSysId,
        fromBase64(base64, contentType) {
            const gr = new GlideRecord(TARGET_TABLE)
            if (!gr.get(targetSysId)) throw new Error(`Can't stage the file: target record ${targetSysId} was not found`)
            const id = String(new GlideSysAttachment().writeBase64(gr, 'mcp-upload', contentType, base64) ?? '')
            if (!id) throw new Error('Could not stage the file on the control instance')
            staged.push(id)
            return id
        },
        track(id) {
            if (id) staged.push(id)
        },
        readText(id) {
            if (!id) return ''
            try {
                const att = new GlideRecord('sys_attachment')
                if (!att.get(id)) return ''
                return String(new GlideSysAttachment().getContent(att) ?? '')
            } catch (err) {
                gs.error(`MCP: could not read staged attachment ${id}: ${err instanceof Error ? err.message : String(err)}`)
                return ''
            }
        },
        dispose() {
            const sa = new GlideSysAttachment()
            for (const id of staged.splice(0)) {
                try {
                    sa.deleteAttachment(id)
                } catch (err) {
                    gs.error(`MCP: could not delete staged attachment ${id}: ${err instanceof Error ? err.message : String(err)}`)
                }
            }
        },
    }
}
