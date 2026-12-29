/** The conversation: user and assistant messages, notices, and a card for every tool call where it was made. */
import React, { useEffect, useRef } from 'react'
import type { CallView, MessageView } from '../services/api'
import { Markdown } from './Markdown'
import { ToolCallCard } from './ToolCallCard'
import { Spinner } from './ui'

type Props = {
    messages: MessageView[]
    calls: Map<string, CallView>
    running: boolean
    onDecide: (id: string, d: 'approve' | 'reject') => Promise<unknown>
}

function Message({ message, calls, onDecide }: { message: MessageView } & Pick<Props, 'calls' | 'onDecide'>) {
    if (message.role === 'notice') {
        return <div className="mc-notice">{message.parts.map((p) => ('text' in p ? p.text : '')).join(' ')}</div>
    }
    return (
        <div className={`mc-msg mc-msg--${message.role}`}>
            <div className="mc-msg__who">{message.role === 'user' ? 'You' : 'Claude'}</div>
            <div className="mc-msg__body">
                {message.parts.map((p, i) => {
                    if (p.type === 'tool_use') return <ToolCallCard key={p.id} name={p.name} call={calls.get(p.id)} onDecide={onDecide} />
                    if (p.type === 'note') return <div key={i} className="mc-msg__note">{p.text}</div>
                    return message.role === 'user' ? <p key={i} className="mc-msg__plain">{p.text}</p> : <Markdown key={i} text={p.text} />
                })}
            </div>
        </div>
    )
}

export function MessageList({ messages, calls, running, onDecide }: Props) {
    const list = useRef<HTMLDivElement>(null)
    const count = messages.length
    useEffect(() => {
        // Scroll only the message list: scrollIntoView would also scroll the page and the Polaris frame.
        const el = list.current
        if (el) el.scrollTop = el.scrollHeight
    }, [count, running])
    return (
        <div className="mc-messages" ref={list} aria-live="polite">
            {!count && !running && <div className="mc-empty">Ask about records on this target. Claude answers using the target's tools.</div>}
            {messages.map((m) => (
                <Message key={m.sequence} message={m} calls={calls} onDecide={onDecide} />
            ))}
            {running && (
                <div className="mc-working">
                    <Spinner label="Claude is working…" />
                </div>
            )}
        </div>
    )
}
