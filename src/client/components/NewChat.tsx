/** Starting a chat: pick a target and profile; shows what the profile can do and where the data goes. */
import React, { useEffect, useMemo, useState } from 'react'
import { api, type TargetChoice } from '../services/api'
import { Alert, Badge, Button, Select, Spinner } from './ui'

export function NewChat({ onCreated }: { onCreated: (id: string) => void }) {
    const [targets, setTargets] = useState<TargetChoice[] | null>(null)
    const [error, setError] = useState('')
    const [target, setTarget] = useState('')
    const [profile, setProfile] = useState('')
    const [creating, setCreating] = useState(false)

    useEffect(() => {
        api.targets().then(
            (res) => {
                setTargets(res.targets)
                if (res.targets[0]) setTarget(res.targets[0].name)
            },
            (e) => setError((e as Error).message),
        )
    }, [])

    const chosen = useMemo(() => targets?.find((t) => t.name === target), [targets, target])
    useEffect(() => setProfile(chosen?.profiles[0]?.name ?? ''), [chosen])
    const prof = chosen?.profiles.find((p) => p.name === profile)
    const problem = chosen?.problem ?? ''

    const create = async () => {
        setCreating(true)
        setError('')
        try {
            onCreated((await api.create(target, profile)).chat.sys_id)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setCreating(false)
        }
    }

    if (!targets) return <div className="mc-center">{error ? <Alert tone="critical">{error}</Alert> : <Spinner label="Loading targets…" />}</div>
    return (
        <section className="mc-new">
            <h2>New chat</h2>
            {!targets.length && <Alert tone="info">No active targets are available. An MCP admin adds them under MCP Control → Targets.</Alert>}
            {targets.length > 0 && (
                <div className="mc-new__form">
                    <Select label="Target" value={target} onChange={setTarget} options={targets.map((t) => ({ value: t.name, label: `${t.name} (${t.environment})` }))} />
                    {problem && <Alert tone="warning" title="Chat is not set up for this target">{problem}</Alert>}
                    <Select label="Profile" value={profile} onChange={setProfile} options={(chosen?.profiles ?? []).map((p) => ({ value: p.name, label: p.name }))} />
                    {chosen && prof && (
                        <div className="mc-new__summary">
                            <div className="mc-chat__tags">
                                {chosen.production && <Badge label="Production" tone="critical" />}
                                {prof.writes ? <Badge label="can write, each write needs your approval" tone="warning" /> : <Badge label="read-only" tone="positive" />}
                                <Badge label={`${prof.tools} tools`} />
                            </div>
                            <p>{prof.description}</p>
                        </div>
                    )}
                    <Alert tone="info" title="Where your data goes">
                        Your messages and the records the tools read on {target || 'the target'} are sent to Anthropic's Claude API to answer you.
                        Every tool call is recorded in the MCP audit log under your name.
                    </Alert>
                    {error && <Alert tone="critical">{error}</Alert>}
                    <div>
                        <Button label={creating ? 'Starting…' : 'Start chat'} variant="primary" disabled={!target || !profile || creating || Boolean(problem)} onClick={() => void create()} />
                    </div>
                </div>
            )}
        </section>
    )
}
