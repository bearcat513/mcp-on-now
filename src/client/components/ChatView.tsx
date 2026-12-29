/** One open chat: header with target and state, the conversation, the composer and a usage footer. */
import React, { useEffect } from 'react'
import { api } from '../services/api'
import { useChat } from '../services/useChat'
import { Composer } from './Composer'
import { MessageList } from './MessageList'
import { Alert, Badge, Button, Spinner } from './ui'

const fmt = (n: number) => n.toLocaleString()

export function ChatView({ id, onChanged }: { id: string; onChanged: () => void }) {
    const { chat, messages, calls, error, loading, act } = useChat(id)
    // Keep the sidebar's title and state in step with this chat.
    const stateKey = chat ? `${chat.state}|${chat.title}` : ''
    useEffect(() => {
        if (stateKey) onChanged()
    }, [stateKey, onChanged])
    if (loading && !chat) return <div className="mc-center"><Spinner label="Loading chat…" /></div>
    if (!chat) return <div className="mc-center"><Alert tone="critical" title="Could not open this chat">{error}</Alert></div>

    const state = chat.state
    const busy = state === 'running' || state === 'awaiting_approval'
    const run = act

    return (
        <section className="mc-chat">
            <header className="mc-chat__head">
                <div className="mc-chat__title">
                    <h2>{chat.title}</h2>
                    <div className="mc-chat__tags">
                        <Badge label={chat.target} tone="info" />
                        {chat.environment === 'production' && <Badge label="Production" tone="critical" />}
                        <Badge label={`profile: ${chat.profile}`} />
                        {chat.readOnly ? <Badge label="read-only" tone="positive" /> : <Badge label="writes need approval" tone="warning" />}
                    </div>
                </div>
                <div className="mc-chat__actions">
                    {busy && <Button label="Cancel" variant="secondary" onClick={() => void run(() => api.cancel(id))} />}
                    {state === 'error' && <Button label="Retry" variant="primary" onClick={() => void run(() => api.retry(id))} />}
                </div>
            </header>

            {state === 'error' && chat.notice && <Alert tone="critical" title="The last turn stopped">{chat.notice}</Alert>}
            {state === 'idle' && chat.notice && <Alert tone="warning">{chat.notice}</Alert>}
            {state === 'awaiting_approval' && <Alert tone="warning">A write is waiting for your approval below.</Alert>}
            {error && <Alert tone="critical">{error}</Alert>}

            <MessageList messages={messages} calls={calls} running={state === 'running'} onDecide={(callId, d) => run(() => api.decide(id, callId, d))} />

            <Composer
                disabled={busy}
                placeholder={busy ? 'Wait for Claude to finish, or cancel.' : `Ask about ${chat.target}…`}
                onSend={(text) => run(() => api.send(id, text))}
            />

            <footer className="mc-chat__foot">
                <span>{chat.model}</span>
                <span title="Billed tokens for this chat">
                    in {fmt(chat.tokens.input)} · out {fmt(chat.tokens.output)} · cache read {fmt(chat.tokens.cacheRead)} · cache write {fmt(chat.tokens.cacheWrite)}
                </span>
                {chat.correlationId && <span title="Matches the audit and transaction log rows of the last turn">correlation {chat.correlationId}</span>}
            </footer>
        </section>
    )
}
