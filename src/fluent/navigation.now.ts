import '@servicenow/sdk/global'
import { ApplicationMenu, Record } from '@servicenow/sdk/core'
import { mcpAdmin, mcpChat } from './security/roles.now'

export const mcpMenu = ApplicationMenu({
    $id: Now.ID['mcp-menu'],
    title: 'MCP Control',
    hint: 'Chat, MCP targets, audit log and transaction log',
    roles: [mcpAdmin, mcpChat],
    active: true,
})

Record({
    $id: Now.ID['mcp-module-targets'],
    table: 'sys_app_module',
    data: {
        title: 'Targets',
        application: mcpMenu,
        name: 'x_1040823_mcp_now_target',
        link_type: 'LIST',
        order: 100,
        roles: [mcpAdmin],
        active: true,
    },
})

Record({
    $id: Now.ID['mcp-module-audit'],
    table: 'sys_app_module',
    data: {
        title: 'Audit Log',
        application: mcpMenu,
        name: 'x_1040823_mcp_now_audit',
        link_type: 'LIST',
        filter: 'ORDERBYDESCsys_created_on',
        order: 200,
        roles: [mcpAdmin],
        active: true,
    },
})

Record({
    $id: Now.ID['mcp-module-transactions'],
    table: 'sys_app_module',
    data: {
        title: 'Transaction Log',
        application: mcpMenu,
        name: 'x_1040823_mcp_now_transaction',
        link_type: 'LIST',
        filter: 'ORDERBYDESCsys_created_on^ORDERBYDESCsequence',
        order: 300,
        roles: [mcpAdmin],
        active: true,
    },
})

Record({
    $id: Now.ID['mcp-module-chat'],
    table: 'sys_app_module',
    data: {
        title: 'Chat',
        application: mcpMenu,
        link_type: 'DIRECT',
        query: 'x_1040823_mcp_now_chat.do',
        hint: 'Chat with Claude about a target instance',
        order: 50,
        roles: [mcpChat],
        active: true,
    },
})

Record({
    $id: Now.ID['mcp-module-chats'],
    table: 'sys_app_module',
    data: {
        title: 'All Chats',
        application: mcpMenu,
        name: 'x_1040823_mcp_now_chat',
        link_type: 'LIST',
        filter: 'ORDERBYDESCsys_updated_on',
        order: 400,
        roles: [mcpAdmin],
        active: true,
    },
})
