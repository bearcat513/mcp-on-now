/**
 * Temporary files for binary uploads and downloads in one request.
 *
 * RESTMessageV2 in a scoped app can only send a string or an existing attachment, and can only keep a
 * binary response as an attachment. So binary content is staged as attachments on the target's own record
 * (x_1040823_mcp_now_target) and deleted by dispose() when the request ends.
 */
var McpStaging = Class.create();

McpStaging.prototype = {
    initialize: function (targetSysId) {
        /** Where downloads are saved: saveResponseBodyAsAttachment(table, recordSysId, ...). */
        this.table = McpTargetConfig.TABLE;
        this.recordSysId = targetSysId;
        this.staged = [];
    },

    /** Stages base64 content; returns the attachment's sys_id. */
    fromBase64: function (base64, contentType) {
        var gr = new GlideRecord(this.table);
        if (!gr.get(this.recordSysId)) throw new Error("Can't stage the file: target record " + this.recordSysId + ' was not found');
        var id = String(new GlideSysAttachment().writeBase64(gr, 'mcp-upload', contentType, base64) || '');
        if (!id) throw new Error('Could not stage the file on the control instance');
        this.staged.push(id);
        return id;
    },

    /** Stages text content (a body RESTMessageV2 would otherwise rewrite); returns the attachment's sys_id. */
    fromText: function (text, contentType) {
        var gr = new GlideRecord(this.table);
        if (!gr.get(this.recordSysId)) throw new Error("Can't stage the file: target record " + this.recordSysId + ' was not found');
        var id = String(new GlideSysAttachment().write(gr, 'mcp-upload', contentType, text) || '');
        if (!id) throw new Error('Could not stage the file on the control instance');
        this.staged.push(id);
        return id;
    },

    /** Remembers an attachment created elsewhere (a download) so it is deleted with the rest. */
    track: function (attachmentSysId) {
        if (attachmentSysId) this.staged.push(attachmentSysId);
    },

    /** Reads a staged file as text (e.g. the error body of a failed download); '' if it can't. Never throws. */
    readText: function (attachmentSysId) {
        if (!attachmentSysId) return '';
        try {
            var att = new GlideRecord('sys_attachment');
            if (!att.get(attachmentSysId)) return '';
            return String(new GlideSysAttachment().getContent(att) || '');
        } catch (err) {
            gs.error('MCP: could not read staged attachment ' + attachmentSysId + ': ' + McpHandler.messageOf(err));
            return '';
        }
    },

    /** Deletes every staged file. Never throws. */
    dispose: function () {
        var sa = new GlideSysAttachment();
        var ids = this.staged.splice(0);
        for (var i = 0; i < ids.length; i++) {
            try {
                sa.deleteAttachment(ids[i]);
            } catch (err) {
                gs.error('MCP: could not delete staged attachment ' + ids[i] + ': ' + McpHandler.messageOf(err));
            }
        }
    },

    type: 'McpStaging',
};
