import '@servicenow/sdk/global'
import { Property } from '@servicenow/sdk/core'
import { mcpAdmin } from './security/roles.now'

const adminOnly = { read: [mcpAdmin], write: [mcpAdmin] }

Property({
    $id: Now.ID['request-timeout-ms'],
    name: 'x_1040823_mcp_now.request_timeout_ms',
    type: 'integer',
    value: 30000,
    description: 'Timeout for each call to a target instance, in milliseconds (1000-120000)',
    roles: adminOnly,
})

// ---------------------------------------------------------------------------
// Chat page (MCP Control → Chat). Read by McpChat and McpChatWorker.

Property({
    $id: Now.ID['chat-model'],
    name: 'x_1040823_mcp_now.chat_model',
    type: 'string',
    value: 'claude-sonnet-5-6',
    description: 'Claude model for new chats (a chat keeps the model it started with). claude-sonnet-5-6 works under zero data retention; claude-opus-5-6 needs 30-day data retention on the Anthropic organization.',
    roles: adminOnly,
})

Property({
    $id: Now.ID['chat-effort'],
    name: 'x_1040823_mcp_now.chat_effort',
    type: 'string',
    value: 'medium',
    description: 'Effort for chat requests: low, medium, high, xhigh or max. Higher is more thorough and uses more tokens.',
    roles: adminOnly,
})

Property({
    $id: Now.ID['chat-max-tokens'],
    name: 'x_1040823_mcp_now.chat_max_tokens',
    type: 'integer',
    value: 16000,
    description: 'Most output tokens per model call (1024-64000).',
    roles: adminOnly,
})

Property({
    $id: Now.ID['chat-max-iterations'],
    name: 'x_1040823_mcp_now.chat_max_iterations',
    type: 'integer',
    value: 25,
    description: 'Most model calls in one chat turn before it stops and asks the user to continue (1-100).',
    roles: adminOnly,
})

Property({
    $id: Now.ID['chat-daily-token-cap'],
    name: 'x_1040823_mcp_now.chat_daily_token_cap',
    type: 'integer',
    value: 2000000,
    description: 'Tokens one user may use per day across all chats (input + cache writes + output; cache reads excluded). 0 = no cap.',
    roles: adminOnly,
})

Property({
    $id: Now.ID['chat-max-context-tokens'],
    name: 'x_1040823_mcp_now.chat_max_context_tokens',
    type: 'integer',
    value: 400000,
    description: 'A chat stops (the user starts a new one) once a prompt reaches this many tokens.',
    roles: adminOnly,
})

Property({
    $id: Now.ID['chat-api-timeout-ms'],
    name: 'x_1040823_mcp_now.chat_api_timeout_ms',
    type: 'integer',
    value: 300000,
    description: 'Timeout for each call to the Anthropic Messages API, in milliseconds (10000-600000).',
    roles: adminOnly,
})
