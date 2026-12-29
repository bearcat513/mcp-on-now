/**
 * MCP Chat page. Views live in the URL: ?chat=<sys_id> opens a chat, no parameter shows New chat.
 * Inside the Polaris frame, the outer URL and title follow along.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { ChatView } from './components/ChatView'
import { NewChat } from './components/NewChat'
import { Sidebar } from './components/Sidebar'
import { api, type ChatSummary } from './services/api'

const chatFromUrl = () => new URLSearchParams(window.location.search).get('chat') ?? ''

function setLocation(chat: string, title: string, push: boolean) {
    const params = new URLSearchParams(chat ? { chat } : {})
    const path = `${window.location.pathname}${chat ? `?${params}` : ''}`
    if (push) window.history.pushState({ chat }, '', path)
    document.title = title
    if (window.self !== window.top) {
        try {
            ;(window as any).CustomEvent?.fireTop?.('magellanNavigator.permalink.set', { relativePath: path, title })
        } catch {
            // Not in the Polaris frame after all.
        }
    }
}

export default function App() {
    const [current, setCurrent] = useState(chatFromUrl)
    const [chats, setChats] = useState<ChatSummary[] | null>(null)
    const [listError, setListError] = useState('')

    const loadChats = useCallback(() => {
        api.chats().then(
            (res) => {
                setChats(res.chats)
                setListError('')
            },
            (e) => setListError((e as Error).message),
        )
    }, [])

    useEffect(loadChats, [loadChats])
    useEffect(() => {
        const onPop = () => setCurrent(chatFromUrl())
        window.addEventListener('popstate', onPop)
        return () => window.removeEventListener('popstate', onPop)
    }, [])

    const title = (current && chats?.find((c) => c.sys_id === current)?.title) || (current ? 'Chat' : 'New chat')
    useEffect(() => setLocation(current, `MCP Chat - ${title}`, false), [current, title])

    const open = (id: string) => {
        if (id === current) return
        setLocation(id, 'MCP Chat', true)
        setCurrent(id)
    }

    return (
        <div className="mc-app">
            <Sidebar chats={chats} error={listError} current={current} onOpen={open} onNew={() => open('')} />
            <main className="mc-main">
                {current ? (
                    <ChatView key={current} id={current} onChanged={loadChats} />
                ) : (
                    <NewChat
                        onCreated={(id) => {
                            loadChats()
                            open(id)
                        }}
                    />
                )}
            </main>
        </div>
    )
}
