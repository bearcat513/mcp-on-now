/**
 * Tool input schemas as plain JSON Schema, with a small validator. Zod isn't on the SDK's tested library
 * list and ajv is listed as unsupported, so the subset the tools use is implemented here.
 *
 * Keys starting with `$` are for the validator only and are stripped from tools/list:
 * - `$message`: the error text when `pattern` doesn't match
 * - `$upper`: upper-case the string after validating it
 */

export type JsonType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null'

export interface JsonSchema {
    type?: JsonType
    description?: string
    enum?: readonly (string | number | boolean)[]
    pattern?: string
    minLength?: number
    maxLength?: number
    minimum?: number
    maximum?: number
    items?: JsonSchema
    minItems?: number
    maxItems?: number
    properties?: Record<string, JsonSchema>
    required?: readonly string[]
    additionalProperties?: boolean | JsonSchema
    propertyNames?: JsonSchema
    minProperties?: number
    anyOf?: readonly JsonSchema[]
    default?: unknown
    $message?: string
    $upper?: boolean
}

// ---------------------------------------------------------------------------
// Builders

type Opts = Omit<JsonSchema, 'type'>

export const str = (opts: Opts = {}): JsonSchema => ({ type: 'string', ...opts })
export const int = (opts: Opts = {}): JsonSchema => ({ type: 'integer', ...opts })
export const num = (opts: Opts = {}): JsonSchema => ({ type: 'number', ...opts })
export const bool = (opts: Opts = {}): JsonSchema => ({ type: 'boolean', ...opts })
export const arr = (items: JsonSchema, opts: Opts = {}): JsonSchema => ({ type: 'array', items, ...opts })
export const oneOf = (values: readonly string[], opts: Opts = {}): JsonSchema => ({ type: 'string', enum: values, ...opts })

/** An object schema; unknown properties are rejected so a misspelled argument isn't silently ignored. */
export const obj = (properties: Record<string, JsonSchema>, required: readonly string[] = [], opts: Opts = {}): JsonSchema => ({
    type: 'object',
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
    ...opts,
})

/** A copy of `schema` with other or extra keywords, e.g. a new description. */
export const withOpts = (schema: JsonSchema, opts: Opts): JsonSchema => ({ ...schema, ...opts })

// ---------------------------------------------------------------------------
// Validation

function typeOf(v: unknown): JsonType | 'undefined' {
    if (v === null) return 'null'
    if (Array.isArray(v)) return 'array'
    if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number'
    return typeof v as JsonType
}

function typeMatches(want: JsonType, v: unknown): boolean {
    const t = typeOf(v)
    return want === t || (want === 'number' && t === 'integer')
}

const where = (path: string) => (path ? `${path}: ` : '')

/** Validates `value`, filling in defaults. Returns the cleaned value and a list of problems. */
export function validate(schema: JsonSchema, value: unknown, path = ''): { value: unknown; errors: string[] } {
    const errors: string[] = []
    const out = check(schema, value, path, errors)
    return { value: out, errors }
}

function check(s: JsonSchema, v: unknown, path: string, errors: string[]): unknown {
    if (s.anyOf) {
        for (const alt of s.anyOf) {
            const sub: string[] = []
            const out = check(alt, v, path, sub)
            if (!sub.length) return out
        }
        errors.push(`${where(path)}must be ${s.anyOf.map((a) => a.type ?? 'value').join(' or ')}`)
        return v
    }
    if (s.type && !typeMatches(s.type, v)) {
        errors.push(`${where(path)}expected ${s.type}, got ${typeOf(v)}`)
        return v
    }
    if (s.enum && !s.enum.includes(v as string)) {
        errors.push(`${where(path)}must be one of ${s.enum.map((e) => JSON.stringify(e)).join(', ')}`)
        return v
    }

    if (typeof v === 'string') {
        if (s.minLength !== undefined && v.length < s.minLength) errors.push(`${where(path)}must be at least ${s.minLength} characters`)
        if (s.maxLength !== undefined && v.length > s.maxLength) errors.push(`${where(path)}must be at most ${s.maxLength} characters`)
        if (s.pattern && !new RegExp(s.pattern).test(v)) errors.push(`${where(path)}${s.$message ?? `must match ${s.pattern}`}`)
        return s.$upper ? v.toUpperCase() : v
    }

    if (typeof v === 'number') {
        if (s.minimum !== undefined && v < s.minimum) errors.push(`${where(path)}must be at least ${s.minimum}`)
        if (s.maximum !== undefined && v > s.maximum) errors.push(`${where(path)}must be at most ${s.maximum}`)
        return v
    }

    if (Array.isArray(v)) {
        if (s.minItems !== undefined && v.length < s.minItems) errors.push(`${where(path)}must have at least ${s.minItems} items`)
        if (s.maxItems !== undefined && v.length > s.maxItems) errors.push(`${where(path)}must have at most ${s.maxItems} items`)
        return s.items ? v.map((item, i) => check(s.items!, item, `${path}[${i}]`, errors)) : v
    }

    if (v && typeof v === 'object') {
        const input = v as Record<string, unknown>
        const out: Record<string, unknown> = {}
        const props = s.properties ?? {}
        const keys = Object.keys(input)
        if (s.minProperties !== undefined && keys.length < s.minProperties) {
            errors.push(`${where(path)}must have at least ${s.minProperties} ${s.minProperties === 1 ? 'entry' : 'entries'}`)
        }
        for (const k of keys) {
            const sub = path ? `${path}.${k}` : k
            if (s.propertyNames) check(s.propertyNames, k, `${sub} (name)`, errors)
            if (props[k]) {
                // undefined is the same as leaving the argument out
                if (input[k] !== undefined) out[k] = check(props[k]!, input[k], sub, errors)
            } else if (s.additionalProperties === false) {
                errors.push(`${where(path)}unknown argument "${k}"${s.properties ? ` (expected ${Object.keys(props).join(', ') || 'none'})` : ''}`)
            } else if (s.additionalProperties && typeof s.additionalProperties === 'object') {
                out[k] = check(s.additionalProperties, input[k], sub, errors)
            } else {
                out[k] = input[k]
            }
        }
        for (const [k, p] of Object.entries(props)) {
            if (out[k] === undefined && p.default !== undefined) out[k] = p.default
        }
        for (const k of s.required ?? []) {
            if (out[k] === undefined) errors.push(`${where(path)}"${k}" is required`)
        }
        return out
    }
    return v
}

/** The schema as sent in tools/list: validator-only `$` keys removed. */
export function publicSchema(s: JsonSchema): JsonSchema {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(s)) {
        if (k.startsWith('$')) continue
        if (k === 'properties' && v) {
            out[k] = Object.fromEntries(Object.entries(v as Record<string, JsonSchema>).map(([n, p]) => [n, publicSchema(p)]))
        } else if ((k === 'items' || k === 'propertyNames' || k === 'additionalProperties') && v && typeof v === 'object') {
            out[k] = publicSchema(v as JsonSchema)
        } else if (k === 'anyOf') {
            out[k] = (v as JsonSchema[]).map(publicSchema)
        } else {
            out[k] = v
        }
    }
    return out as JsonSchema
}
