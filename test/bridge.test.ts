import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import * as bridge from '../src/server/bridge.ts'
import pkg from '../package.json'
import config from '../now.config.json'

const scriptInclude = (name: string) => readFileSync(new URL(`../src/script-includes/${name}.js`, import.meta.url), 'utf8')

describe('Script Include bridge', () => {
    test('McpModules requires the bridge module at its stored path', () => {
        const path = /McpModules\.PATH = '([^']+)'/.exec(scriptInclude('mcp-modules'))?.[1]
        // Scoped apps use resolver 1.0.0: <scope>/<package name>/<package version>/<file>
        expect(path).toBe(`${config.scope}/${pkg.name}/${pkg.version}/src/server/bridge.ts`)
    })

    test('the bridge exports everything the Script Includes use', () => {
        const used = new Set<string>()
        for (const name of ['mcp-handler', 'mcp-target-client', 'mcp-staging', 'mcp-anthropic-client', 'mcp-chat', 'mcp-chat-store', 'mcp-chat-worker']) {
            for (const [, member] of scriptInclude(name).matchAll(/\b(?:this\.)?m\.([A-Za-z_]\w*)/g)) used.add(member!)
        }
        expect(used.size).toBeGreaterThan(0)
        for (const member of used) expect(bridge).toHaveProperty(member)
    })
})
