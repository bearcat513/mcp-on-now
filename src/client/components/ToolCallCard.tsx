/** One tool call: its name, arguments and result preview; Approve/Reject while a write waits for the user. */
import React, { useState } from 'react'
import type { CallView } from '../services/api'
import { Badge, Button, type Tone } from './ui'

const STATUS: Record<string, { label: string; tone: Tone }> = {
    pending: { label: 'Needs approval', tone: 'warning' },
    approved: { label: 'Approved', tone: 'positive' },
    rejected: { label: 'Rejected', tone: 'critical' },
    cancelled: { label: 'Not run', tone: 'neutral' },
}

function status(call: CallView): { label: string; tone: Tone } {
    if (call.decision !== 'auto' && call.decision !== 'approved') return STATUS[call.decision]!
    if (!call.done) return { label: call.decision === 'approved' ? 'Approved, running' : 'Running', tone: 'info' }
    if (call.isError) return { label: 'Error', tone: 'critical' }
    return call.decision === 'approved' ? STATUS.approved! : { label: 'Done', tone: 'positive' }
}

export function ToolCallCard({ call, name, onDecide }: { call?: CallView; name: string; onDecide: (id: string, d: 'approve' | 'reject') => Promise<unknown> }) {
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    if (!call) {
        return (
            <div className="mc-call">
                <div className="mc-call__head"><code>{name}</code></div>
            </div>
        )
    }
    const s = status(call)
    const pending = call.decision === 'pending'
    const decide = async (d: 'approve' | 'reject') => {
        setBusy(true)
        try {
            await onDecide(call.id, d)
        } finally {
            setBusy(false)
        }
    }
    return (
        <div className={`mc-call${pending ? ' mc-call--pending' : ''}`}>
            <button type="button" className="mc-call__head" aria-expanded={open || pending} onClick={() => setOpen(!open)}>
                <span className="mc-call__chevron" aria-hidden="true">{open || pending ? '▾' : '▸'}</span>
                <code>{call.name}</code>
                {call.needsApproval && <Badge label="write" tone="warning" title="Changes data on the target" />}
                <Badge label={s.label} tone={s.tone} />
            </button>
            {(open || pending) && (
                <div className="mc-call__body">
                    <div className="mc-call__label">Arguments</div>
                    <pre className="mc-code">{JSON.stringify(call.input, null, 2)}</pre>
                    {call.done && call.preview && (
                        <>
                            <div className="mc-call__label">{call.isError ? 'Error' : 'Result'}</div>
                            <pre className="mc-code mc-code--result">{call.preview}</pre>
                        </>
                    )}
                    {call.decidedBy && <div className="mc-call__meta">{s.label} by {call.decidedBy}{call.decidedAt ? ` at ${call.decidedAt} UTC` : ''}</div>}
                </div>
            )}
            {pending && (
                <div className="mc-call__actions">
                    <span>Claude wants to run this write on the target.</span>
                    <Button label="Approve" variant="positive" size="sm" disabled={busy} onClick={() => void decide('approve')} />
                    <Button label="Reject" variant="danger" size="sm" disabled={busy} onClick={() => void decide('reject')} />
                </div>
            )}
        </div>
    )
}
