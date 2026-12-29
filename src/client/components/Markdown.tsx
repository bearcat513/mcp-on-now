/** Renders the model's markdown as React elements (never as HTML); see lib/markdown.ts. */
import React, { useMemo } from 'react'
import { type Block, type Inline, parseMarkdown } from '../lib/markdown'

function Inlines({ nodes }: { nodes: Inline[] }) {
    return (
        <>
            {nodes.map((n, i) => {
                switch (n.type) {
                    case 'text':
                        return <React.Fragment key={i}>{n.text}</React.Fragment>
                    case 'code':
                        return <code key={i}>{n.text}</code>
                    case 'strong':
                        return <strong key={i}><Inlines nodes={n.children} /></strong>
                    case 'em':
                        return <em key={i}><Inlines nodes={n.children} /></em>
                    case 'link':
                        return (
                            <a key={i} href={n.href} target="_blank" rel="noopener noreferrer">
                                <Inlines nodes={n.children} />
                            </a>
                        )
                }
            })}
        </>
    )
}

function BlockView({ block }: { block: Block }) {
    switch (block.type) {
        case 'heading': {
            const Tag = `h${Math.min(block.level + 2, 6)}` as 'h3'
            return <Tag><Inlines nodes={block.children} /></Tag>
        }
        case 'paragraph':
            return <p><Inlines nodes={block.children} /></p>
        case 'quote':
            return <blockquote><Inlines nodes={block.children} /></blockquote>
        case 'rule':
            return <hr />
        case 'code':
            return <pre className="mc-code"><code>{block.text}</code></pre>
        case 'list': {
            const items = block.items.map((item, i) => <li key={i}><Inlines nodes={item} /></li>)
            return block.ordered ? <ol start={block.start}>{items}</ol> : <ul>{items}</ul>
        }
        case 'table':
            return (
                <div className="mc-table-wrap">
                    <table className="mc-table">
                        <thead>
                            <tr>{block.head.map((c, i) => <th key={i}><Inlines nodes={c} /></th>)}</tr>
                        </thead>
                        <tbody>
                            {block.rows.map((row, r) => (
                                <tr key={r}>{row.map((c, i) => <td key={i}><Inlines nodes={c} /></td>)}</tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )
    }
}

export function Markdown({ text }: { text: string }) {
    const blocks = useMemo(() => parseMarkdown(text), [text])
    return <div className="mc-md">{blocks.map((b, i) => <BlockView key={i} block={b} />)}</div>
}
