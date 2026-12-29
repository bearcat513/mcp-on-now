/**
 * A small markdown parser for the model's answers: headings, paragraphs, lists, fenced code, pipe tables, quotes and
 * inline bold/italic/code/links. It returns a tree that components/Markdown.tsx renders as React elements, so nothing
 * the model writes is ever parsed as HTML. Links keep only http(s) URLs; anything else stays plain text.
 */
export type Inline =
    | { type: 'text'; text: string }
    | { type: 'code'; text: string }
    | { type: 'strong'; children: Inline[] }
    | { type: 'em'; children: Inline[] }
    | { type: 'link'; href: string; children: Inline[] }

export type Block =
    | { type: 'heading'; level: number; children: Inline[] }
    | { type: 'paragraph'; children: Inline[] }
    | { type: 'code'; lang: string; text: string }
    | { type: 'list'; ordered: boolean; start: number; items: Inline[][] }
    | { type: 'table'; head: Inline[][]; rows: Inline[][][] }
    | { type: 'quote'; children: Inline[] }
    | { type: 'rule' }

const FENCE = /^\s*(```|~~~)\s*([\w+-]*)\s*$/
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/
const BULLET = /^\s*[-*+]\s+(.*)$/
const NUMBERED = /^\s*(\d{1,9})[.)]\s+(.*)$/
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const QUOTE = /^\s*>\s?(.*)$/

/** http(s) URLs only. */
export function safeHref(href: string): string | null {
    try {
        const url = new URL(href)
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
    } catch {
        return null
    }
}

function cells(line: string): string[] {
    let s = line.trim()
    if (s.startsWith('|')) s = s.slice(1)
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
    return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
}

const startsBlock = (line: string, next: string | undefined) =>
    FENCE.test(line) || HEADING.test(line) || BULLET.test(line) || NUMBERED.test(line) || RULE.test(line) || QUOTE.test(line) ||
    (line.includes('|') && next !== undefined && TABLE_SEP.test(next))

export function parseMarkdown(source: string): Block[] {
    const lines = source.replace(/\r\n?/g, '\n').split('\n')
    const blocks: Block[] = []
    let i = 0
    while (i < lines.length) {
        const line = lines[i]!
        if (!line.trim()) {
            i++
            continue
        }
        const fence = FENCE.exec(line)
        if (fence) {
            const body: string[] = []
            i++
            while (i < lines.length && !(lines[i]!.trim().startsWith(fence[1]!) && FENCE.test(lines[i]!))) body.push(lines[i++]!)
            i++ // closing fence (or end of input)
            blocks.push({ type: 'code', lang: fence[2] ?? '', text: body.join('\n') })
            continue
        }
        const heading = HEADING.exec(line)
        if (heading) {
            blocks.push({ type: 'heading', level: heading[1]!.length, children: parseInline(heading[2]!) })
            i++
            continue
        }
        if (RULE.test(line)) {
            blocks.push({ type: 'rule' })
            i++
            continue
        }
        if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]!)) {
            const head = cells(line).map(parseInline)
            const rows: Inline[][][] = []
            i += 2
            while (i < lines.length && lines[i]!.includes('|') && lines[i]!.trim()) rows.push(cells(lines[i++]!).map(parseInline))
            blocks.push({ type: 'table', head, rows })
            continue
        }
        if (QUOTE.test(line)) {
            const body: string[] = []
            while (i < lines.length && QUOTE.test(lines[i]!)) body.push(QUOTE.exec(lines[i++]!)![1]!)
            blocks.push({ type: 'quote', children: parseInline(body.join('\n')) })
            continue
        }
        const numbered = NUMBERED.exec(line)
        if (numbered || BULLET.test(line)) {
            const ordered = Boolean(numbered)
            const pattern = ordered ? NUMBERED : BULLET
            const items: string[] = []
            while (i < lines.length) {
                const m = pattern.exec(lines[i]!)
                if (m) items.push(ordered ? m[2]! : m[1]!)
                else if (lines[i]!.trim() && /^\s{2,}/.test(lines[i]!) && items.length) items[items.length - 1] += `\n${lines[i]!.trim()}`
                else break
                i++
            }
            blocks.push({ type: 'list', ordered, start: numbered ? Number(numbered[1]) : 1, items: items.map(parseInline) })
            continue
        }
        const body: string[] = [line]
        i++
        while (i < lines.length && lines[i]!.trim() && !startsBlock(lines[i]!, lines[i + 1])) body.push(lines[i++]!)
        blocks.push({ type: 'paragraph', children: parseInline(body.join('\n')) })
    }
    return blocks
}

const INLINE = /(`+)([\s\S]*?[^`])\1(?!`)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*([^*\s][\s\S]*?)\*|(?<![\w])_([^_\s][\s\S]*?)_(?![\w])|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/

export function parseInline(text: string): Inline[] {
    const out: Inline[] = []
    let rest = text
    while (rest) {
        const m = INLINE.exec(rest)
        if (!m) {
            push(out, rest)
            break
        }
        if (m.index) push(out, rest.slice(0, m.index))
        if (m[1]) out.push({ type: 'code', text: m[2]!.trim() || m[2]! })
        else if (m[3] !== undefined || m[4] !== undefined) out.push({ type: 'strong', children: parseInline((m[3] ?? m[4])!) })
        else if (m[5] !== undefined || m[6] !== undefined) out.push({ type: 'em', children: parseInline((m[5] ?? m[6])!) })
        else if (m[7] !== undefined) {
            const href = safeHref(m[8]!)
            if (href) out.push({ type: 'link', href, children: parseInline(m[7]) })
            else push(out, m[0])
        } else {
            const href = safeHref(m[9]!)
            if (href) out.push({ type: 'link', href, children: [{ type: 'text', text: m[9]! }] })
            else push(out, m[9]!)
        }
        rest = rest.slice(m.index + m[0].length)
    }
    return out
}

function push(out: Inline[], text: string) {
    const last = out[out.length - 1]
    if (last?.type === 'text') last.text += text
    else out.push({ type: 'text', text })
}
