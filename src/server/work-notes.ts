// Work notes on stories and scrum tasks are written as HTML inside ServiceNow's [code]…[/code] journal markup, so
// people reading the activity stream see headings, lists and emphasis instead of one run-on block of text.

/** Tables whose work notes are written as HTML: stories and scrum tasks. */
export const HTML_WORK_NOTE_TABLES = ['rm_story', 'rm_scrum_task'] as const

/** Whether a table (given with its ancestors, as Metadata.hierarchy returns them) gets HTML work notes. */
export const usesHtmlWorkNotes = (hierarchy: readonly string[]) => hierarchy.some((t) => (HTML_WORK_NOTE_TABLES as readonly string[]).includes(t))

/** Escapes text for HTML, and breaks up [code]/[/code] so text can't end the block early or open another. */
export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/\[(\/?code)\]/gi, '&#91;$1&#93;')
}

/** Escapes text, then renders `code` spans and **bold**. */
export function inlineHtml(text: string): string {
    return escapeHtml(text)
        .replace(/`([^`\n]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
}

const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/
const HEADING = /^\s*#{1,6}\s+(.*)$/

/**
 * Formats plain text as HTML: blank lines separate paragraphs, "- " / "* " lines become a bulleted list, "1. " lines a
 * numbered list (indented lines continue the item above), "# " lines headings, and `code` / **bold** are kept.
 * Everything else is escaped, so the text can't inject markup.
 */
export function textToHtml(text: string): string {
    const out: string[] = []
    let para: string[] = []
    let list: { tag: 'ul' | 'ol'; items: string[] } | null = null

    const flushPara = () => {
        if (para.length) out.push(`<p>${para.join('<br>')}</p>`)
        para = []
    }
    const flushList = () => {
        if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${i}</li>`).join('')}</${list.tag}>`)
        list = null
    }
    const item = (tag: 'ul' | 'ol', body: string) => {
        flushPara()
        if (list?.tag !== tag) flushList()
        list ??= { tag, items: [] }
        list.items.push(inlineHtml(body))
    }

    for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
        let m: RegExpMatchArray | null
        if (!line.trim()) {
            flushPara()
            flushList()
        } else if ((m = line.match(HEADING))) {
            flushPara()
            flushList()
            out.push(`<h4>${inlineHtml(m[1]!)}</h4>`)
        } else if ((m = line.match(BULLET))) {
            item('ul', m[1]!)
        } else if ((m = line.match(NUMBERED))) {
            item('ol', m[1]!)
        } else if (list && /^\s/.test(line)) {
            const items: string[] = (list as { items: string[] }).items
            items[items.length - 1] += `<br>${inlineHtml(line.trim())}`
        } else {
            flushList()
            para.push(inlineHtml(line.trim()))
        }
    }
    flushPara()
    flushList()
    return out.join('')
}

/** Wraps HTML in ServiceNow's [code] journal markup, which renders it as HTML in the activity stream. */
export const codeBlock = (html: string) => `[code]${html}[/code]`

/** A plain-text note as an HTML work note. */
export const htmlWorkNote = (text: string) => codeBlock(textToHtml(text))
