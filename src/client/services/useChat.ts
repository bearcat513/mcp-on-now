/**
 * One chat's live state. Polls GET /chats/{id} every 1.5 s while the worker has the turn (state running), asking
 * only for messages after the last sequence and calls changed since the last poll, and merges them in.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type CallView, type ChatSummary, type MessageView } from './api'

const POLL_MS = 1500

export interface ChatData {
    chat: ChatSummary | null
    messages: MessageView[]
    calls: Map<string, CallView>
    error: string
    loading: boolean
}

export function useChat(id: string) {
    const [data, setData] = useState<ChatData>({ chat: null, messages: [], calls: new Map(), error: '', loading: true })
    const cursor = useRef({ after: 0, since: '' })
    const inFlight = useRef(false)

    const refresh = useCallback(async () => {
        if (inFlight.current) return
        inFlight.current = true
        try {
            const res = await api.poll(id, cursor.current.after, cursor.current.since)
            cursor.current = { after: Math.max(cursor.current.after, res.lastSequence), since: res.now }
            setData((d) => {
                const calls = new Map(d.calls)
                for (const c of res.calls) calls.set(c.id, c)
                const seen = new Set(d.messages.map((m) => m.sequence))
                const messages = d.messages.concat(res.messages.filter((m) => !seen.has(m.sequence)))
                return { chat: res.chat, messages, calls, error: '', loading: false }
            })
        } catch (e) {
            setData((d) => ({ ...d, error: (e as Error).message, loading: false }))
        } finally {
            inFlight.current = false
        }
    }, [id])

    // A new chat id starts from scratch.
    useEffect(() => {
        cursor.current = { after: 0, since: '' }
        setData({ chat: null, messages: [], calls: new Map(), error: '', loading: true })
        void refresh()
    }, [id, refresh])

    const running = data.chat?.state === 'running'
    useEffect(() => {
        if (!running) return
        const timer = window.setInterval(() => void refresh(), POLL_MS)
        return () => window.clearInterval(timer)
    }, [running, refresh])

    /** Runs an action that returns the chat summary, then polls for what changed. */
    const act = useCallback(
        async (fn: () => Promise<{ chat: ChatSummary }>) => {
            try {
                const res = await fn()
                setData((d) => ({ ...d, chat: res.chat, error: '' }))
            } catch (e) {
                setData((d) => ({ ...d, error: (e as Error).message }))
                return false
            } finally {
                await refresh()
            }
            return true
        },
        [refresh],
    )

    return { ...data, refresh, act }
}
