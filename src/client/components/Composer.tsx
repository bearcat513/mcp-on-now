/** The message box. Enter sends, Shift+Enter adds a line. */
import React, { useState } from 'react'
import { Button } from './ui'

const MAX = 20000

type Props = { disabled: boolean; placeholder: string; onSend: (text: string) => Promise<boolean> }

export function Composer({ disabled, placeholder, onSend }: Props) {
    const [text, setText] = useState('')
    const [sending, setSending] = useState(false)
    const trimmed = text.trim()
    const canSend = !disabled && !sending && trimmed.length > 0 && text.length <= MAX

    const send = async () => {
        if (!canSend) return
        setSending(true)
        try {
            if (await onSend(trimmed)) setText('')
        } finally {
            setSending(false)
        }
    }

    return (
        <form
            className="mc-composer"
            onSubmit={(e) => {
                e.preventDefault()
                void send()
            }}
        >
            <textarea
                className="mc-composer__input"
                aria-label="Message"
                rows={3}
                value={text}
                placeholder={placeholder}
                disabled={disabled}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        void send()
                    }
                }}
            />
            <div className="mc-composer__bar">
                {text.length > MAX * 0.9 && <span className="mc-composer__count">{MAX - text.length} characters left</span>}
                <Button type="submit" label={sending ? 'Sending…' : 'Send'} variant="primary" disabled={!canSend} />
            </div>
        </form>
    )
}
