/** The page's own small component kit (plain React + app.css): buttons, badges, alerts, spinner, select. */
import React from 'react'

type ButtonProps = {
    label: string
    onClick?: () => void
    variant?: 'primary' | 'secondary' | 'danger' | 'positive' | 'ghost'
    size?: 'sm' | 'md'
    disabled?: boolean
    title?: string
    type?: 'button' | 'submit'
}

export function Button({ label, onClick, variant = 'secondary', size = 'md', disabled, title, type = 'button' }: ButtonProps) {
    return (
        <button type={type} className={`mc-btn mc-btn--${variant} mc-btn--${size}`} onClick={onClick} disabled={disabled} title={title}>
            {label}
        </button>
    )
}

export type Tone = 'neutral' | 'info' | 'warning' | 'critical' | 'positive'

export function Badge({ label, tone = 'neutral', title }: { label: string; tone?: Tone; title?: string }) {
    return (
        <span className={`mc-badge mc-badge--${tone}`} title={title}>
            {label}
        </span>
    )
}

export function Alert({ tone = 'info', title, children, onDismiss }: { tone?: Tone; title?: string; children?: React.ReactNode; onDismiss?: () => void }) {
    return (
        <div className={`mc-alert mc-alert--${tone}`} role={tone === 'critical' ? 'alert' : 'status'}>
            <div className="mc-alert__body">
                {title && <strong className="mc-alert__title">{title}</strong>}
                {children}
            </div>
            {onDismiss && (
                <button type="button" className="mc-alert__close" aria-label="Dismiss" onClick={onDismiss}>
                    ×
                </button>
            )}
        </div>
    )
}

export function Spinner({ label }: { label?: string }) {
    return (
        <span className="mc-spinner" role="status">
            <span className="mc-spinner__dot" aria-hidden="true" />
            {label && <span className="mc-spinner__label">{label}</span>}
        </span>
    )
}

export interface Option {
    value: string
    label: string
}

export function Select({ label, value, options, onChange, disabled }: { label: string; value: string; options: Option[]; onChange: (v: string) => void; disabled?: boolean }) {
    const id = React.useId()
    return (
        <div className="mc-field">
            <label className="mc-field__label" htmlFor={id}>
                {label}
            </label>
            <select id={id} className="mc-select" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
                {options.map((o) => (
                    <option key={o.value} value={o.value}>
                        {o.label}
                    </option>
                ))}
            </select>
        </div>
    )
}
