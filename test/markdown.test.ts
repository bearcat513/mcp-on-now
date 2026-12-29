import { describe, expect, test } from 'bun:test'
import { parseInline, parseMarkdown, safeHref } from '../src/client/lib/markdown.ts'

describe('chat markdown', () => {
    test('inline formatting', () => {
        expect(parseInline('a **b** *c* `d` _e_')).toEqual([
            { type: 'text', text: 'a ' },
            { type: 'strong', children: [{ type: 'text', text: 'b' }] },
            { type: 'text', text: ' ' },
            { type: 'em', children: [{ type: 'text', text: 'c' }] },
            { type: 'text', text: ' ' },
            { type: 'code', text: 'd' },
            { type: 'text', text: ' ' },
            { type: 'em', children: [{ type: 'text', text: 'e' }] },
        ])
        expect(parseInline('snake_case_name stays')).toEqual([{ type: 'text', text: 'snake_case_name stays' }])
        expect(parseInline('`a **not bold**`')).toEqual([{ type: 'code', text: 'a **not bold**' }])
    })

    test('links keep only http(s) URLs', () => {
        const url = 'https://dev1.service-now.com/nav_to.do?uri=incident.do?sys_id=abc'
        expect(parseInline(`[INC1](${url})`)).toEqual([{ type: 'link', href: url, children: [{ type: 'text', text: 'INC1' }] }])
        expect(parseInline('[x](javascript:alert(1))')).toEqual([{ type: 'text', text: '[x](javascript:alert(1))' }])
        expect(parseInline('see https://example.com/a.')).toEqual([
            { type: 'text', text: 'see ' },
            { type: 'link', href: 'https://example.com/a', children: [{ type: 'text', text: 'https://example.com/a' }] },
            { type: 'text', text: '.' },
        ])
        expect(safeHref('data:text/html,<b>')).toBeNull()
        expect(safeHref('/relative')).toBeNull()
    })

    test('HTML is plain text', () => {
        expect(parseMarkdown('<img src=x onerror=alert(1)>')).toEqual([
            { type: 'paragraph', children: [{ type: 'text', text: '<img src=x onerror=alert(1)>' }] },
        ])
    })

    test('blocks', () => {
        const md = ['## Open incidents', '', 'Two found:', '', '| Number | State |', '|---|:---:|', '| INC1 | New |', '| INC2 \\| x | Closed |', '', '1. first', '2. second', '   continued', '', '- a', '- b', '', '```js', 'x = 1', '```', '> quoted', '---'].join('\n')
        const blocks = parseMarkdown(md)
        expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'table', 'list', 'list', 'code', 'quote', 'rule'])
        const table = blocks[2] as Extract<(typeof blocks)[number], { type: 'table' }>
        expect(table.head.length).toBe(2)
        expect(table.rows[1]![0]).toEqual([{ type: 'text', text: 'INC2 | x' }])
        const list = blocks[3] as Extract<(typeof blocks)[number], { type: 'list' }>
        expect(list.ordered).toBe(true)
        expect(list.items[1]).toEqual([{ type: 'text', text: 'second\ncontinued' }])
        expect(blocks[5]).toEqual({ type: 'code', lang: 'js', text: 'x = 1' })
    })

    test('an unclosed fence runs to the end', () => {
        expect(parseMarkdown('```\na\nb')).toEqual([{ type: 'code', lang: '', text: 'a\nb' }])
    })
})
