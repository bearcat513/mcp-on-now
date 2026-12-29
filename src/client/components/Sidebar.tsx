/** The caller's chats, newest first, and the New chat button. */
import React from 'react'
import type { ChatSummary } from '../services/api'
import { Button } from './ui'

const STATE_LABEL: Record<string, string> = { running: 'working', awaiting_approval: 'needs approval', error: 'error' }

type Props = { chats: ChatSummary[] | null; error: string; current: string; onOpen: (id: string) => void; onNew: () => void }

export function Sidebar({ chats, error, current, onOpen, onNew }: Props) {
    return (
        <nav className="mc-side" aria-label="Chats">
            <div className="mc-side__top">
                <Button label="+ New chat" variant="primary" onClick={onNew} />
            </div>
            {error && <div className="mc-side__error">{error}</div>}
            <ul className="mc-side__list">
                {(chats ?? []).map((c) => (
                    <li key={c.sys_id}>
                        <button
                            type="button"
                            className={`mc-side__item${c.sys_id === current ? ' mc-side__item--current' : ''}`}
                            aria-current={c.sys_id === current ? 'page' : undefined}
                            onClick={() => onOpen(c.sys_id)}
                        >
                            <span className="mc-side__title">{c.title}</span>
                            <span className="mc-side__meta">
                                {c.target} · {c.profile}
                                {STATE_LABEL[c.state] && <span className={`mc-side__state mc-side__state--${c.state}`}> · {STATE_LABEL[c.state]}</span>}
                            </span>
                        </button>
                    </li>
                ))}
                {chats && !chats.length && <li className="mc-side__none">No chats yet.</li>}
            </ul>
        </nav>
    )
}
