/** The chat page's components, rendered to static markup: escaping, call cards and approval controls. */
import { describe, expect, test } from 'bun:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from '../src/client/components/Markdown.tsx'
import { MessageList } from '../src/client/components/MessageList.tsx'
import { ToolCallCard } from '../src/client/components/ToolCallCard.tsx'
import type { CallView } from '../src/client/services/api.ts'

const call = (over: Partial<CallView> = {}): CallView => ({
    id: 'tu1',
    name: 'sn_update_record',
    input: { table: 'incident', values: { work_notes: '<b>x</b>' } },
    needsApproval: true,
    decision: 'pending',
    done: false,
    isError: false,
    preview: '',
    decidedBy: '',
    decidedAt: '',
    ...over,
})
const noop = async () => undefined

describe('chat page components', () => {
    test('markdown never emits model HTML or unsafe links', () => {
        const html = renderToStaticMarkup(<Markdown text={'<script>alert(1)</script> [x](javascript:alert(1)) [ok](https://a.example/b)'} />)
        expect(html).not.toContain('<script>')
        expect(html).toContain('&lt;script&gt;')
        expect(html).not.toContain('href="javascript')
        expect(html).toContain('<a href="https://a.example/b" target="_blank" rel="noopener noreferrer">ok</a>')
    })

    test('a pending write shows its arguments and Approve/Reject', () => {
        const html = renderToStaticMarkup(<ToolCallCard name="sn_update_record" call={call()} onDecide={noop} />)
        expect(html).toContain('Approve')
        expect(html).toContain('Reject')
        expect(html).toContain('Needs approval')
        expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
    })

    test('a finished read is collapsed and shows no controls', () => {
        const html = renderToStaticMarkup(<ToolCallCard name="sn_whoami" call={call({ name: 'sn_whoami', needsApproval: false, decision: 'auto', done: true, preview: '{}' })} onDecide={noop} />)
        expect(html).toContain('Done')
        expect(html).not.toContain('Approve')
        expect(html).not.toContain('Arguments')
    })

    test('messages put each call card where the call was made', () => {
        const html = renderToStaticMarkup(
            <MessageList
                running
                onDecide={noop}
                calls={new Map([['tu1', call({ decision: 'rejected', decidedBy: 'Ada Lovelace' })]])}
                messages={[
                    { sequence: 1, role: 'user', parts: [{ type: 'text', text: 'note **it**' }], created: '' },
                    { sequence: 2, role: 'assistant', parts: [{ type: 'text', text: 'Adding a **note**.' }, { type: 'tool_use', id: 'tu1', name: 'sn_update_record' }], created: '' },
                    { sequence: 3, role: 'notice', parts: [{ type: 'text', text: 'Cancelled.' }], created: '' },
                ]}
            />,
        )
        expect(html).toContain('note **it**') // the user's text is shown as typed
        expect(html).toContain('<strong>note</strong>')
        expect(html.indexOf('Adding a')).toBeLessThan(html.indexOf('sn_update_record'))
        expect(html).toContain('Rejected')
        expect(html).toContain('Cancelled.')
        expect(html).toContain('Claude is working')
    })
})
