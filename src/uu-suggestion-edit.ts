import { createElement, fa } from './uu-dom.ts'
import { registerDomResource, registerModule } from './uu-runtime-state.ts'

export type SuggestionFunction = (context: string, candidates: string[]) => string[]
export type SuggestionContext = { start: number, end: number, text: string }
export type SuggestionContextFunction = (text: string, cursor: number, suggestion?: string) => SuggestionContext | undefined

export type SuggestionEditOptions = {
    separator?: string
    getContext?: SuggestionContextFunction
    excludeSelected?: boolean
    input?: HTMLInputElement
    allowCreate?: boolean
    renderSuggestion?: (suggestion: string) => string | HTMLElement
}

export type SuggestionEditControl = {
    element: HTMLDivElement
    input: HTMLInputElement
    dispose: () => void
}

export type ExpressionEditSuggestions = {
    properties: readonly string[]
    flattenNestedObjects?: boolean
    itemMethods?: ReadonlyMap<string, { label: string }>
    utilities?: ReadonlyMap<string, { label: string }>
}

export function createSuggestionEditControl(
    candidates: string[],
    suggest: SuggestionFunction,
    options: SuggestionEditOptions = {}
): SuggestionEditControl {
    const element = createElement(null, 'div', ['uu-suggestion-edit', 'position-relative'])
    const input = options.input || createElement(null, 'input', ['form-control'])
    if (options.input?.parentNode) {
        options.input.parentNode.insertBefore(element, options.input)
        element.style.display = 'contents'
    }
    element.appendChild(input)
    const popup = createElement(element, 'div', ['uu-suggestion-popup', 'list-group', 'position-fixed'], '', {
        zIndex: '1200', maxHeight: '260px', overflowY: 'auto',
        boxShadow: '0 6px 18px rgba(0, 0, 0, 0.22)'
    }, { id: `uu-suggestions-${crypto.randomUUID()}`, role: 'listbox', hidden: true })
    const attributes = ['autocomplete', 'role', 'aria-autocomplete', 'aria-expanded', 'aria-controls', 'aria-activedescendant']
    const originalAttributes = attributes.map(name => [name, input.getAttribute(name)] as const)
    input.autocomplete = 'off'
    input.setAttribute('role', 'combobox')
    input.setAttribute('aria-autocomplete', 'list')
    input.setAttribute('aria-expanded', 'false')
    input.setAttribute('aria-controls', popup.id)
    const listeners = new AbortController()
    const listenerOptions = { signal: listeners.signal }
    let positionListeners: AbortController | undefined
    let blurTimer: ReturnType<typeof setTimeout> | undefined
    let suggestions: string[] = []
    let selectedIndex = 0
    let composing = false
    const separator = options.separator || ';'
    const getContext = (suggestion?: string) => {
        const cursor = input.selectionStart ?? input.value.length
        if (options.getContext) return options.getContext(input.value, cursor, suggestion)
        const previousSeparator = cursor === 0 ? -1 : input.value.lastIndexOf(separator, cursor - 1)
        const start = previousSeparator < 0 ? 0 : previousSeparator + separator.length
        const nextSeparator = input.value.indexOf(separator, cursor)
        const end = nextSeparator < 0 ? input.value.length : nextSeparator
        return { start, end, text: input.value.slice(start, end).trim() }
    }
    const close = () => {
        positionListeners?.abort()
        positionListeners = undefined
        popup.hidden = true
        input.setAttribute('aria-expanded', 'false')
        input.removeAttribute('aria-activedescendant')
    }
    const select = (suggestion: string, trigger: string) => {
        const context = getContext(suggestion)
        if (!context) return
        input.value = input.value.slice(0, context.start) + suggestion + input.value.slice(context.end)
        const cursor = context.start + suggestion.length
        input.setSelectionRange(cursor, cursor)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        close()
        input.dispatchEvent(new CustomEvent('suggestion-selected', { detail: { trigger } }))
    }
    const position = () => {
        if (popup.hidden) return
        const bounds = input.getBoundingClientRect()
        const viewport = input.ownerDocument.documentElement
        popup.style.left = `${Math.max(0, Math.min(bounds.left, viewport.clientWidth - bounds.width))}px`
        popup.style.width = `${Math.min(bounds.width, viewport.clientWidth)}px`
        const below = Math.max(0, viewport.clientHeight - bounds.bottom)
        const above = Math.max(0, bounds.top)
        const height = Math.min(260, popup.scrollHeight)
        const showAbove = below < height && above > below
        popup.style.maxHeight = `${Math.min(260, showAbove ? above : below)}px`
        popup.style.top = `${showAbove ? bounds.top - Math.min(height, above) : bounds.bottom}px`
    }
    const render = () => {
        popup.replaceChildren()
        suggestions.forEach((suggestion, index) => {
            const classes = ['uu-suggestion-option', 'list-group-item', 'list-group-item-action', 'py-1', 'px-2']
            if (index === selectedIndex) classes.push('active')
            const label = options.allowCreate && !candidates.includes(suggestion) ? `Add "${suggestion}"` : suggestion
            const option = createElement(popup, 'div', classes, options.renderSuggestion?.(suggestion) ?? label, { cursor: 'default' }, {
                id: `${popup.id}-${index}`, role: 'option', ariaSelected: `${index === selectedIndex}`
            })
            option.addEventListener('mousedown', event => {
                event.preventDefault()
                select(suggestion, 'mouse')
            })
        })
        popup.hidden = suggestions.length === 0
        if (popup.hidden) return close()
        if (!positionListeners) {
            positionListeners = new AbortController()
            input.ownerDocument.addEventListener('scroll', position, { signal: positionListeners.signal, capture: true })
            input.ownerDocument.defaultView?.addEventListener('resize', position, { signal: positionListeners.signal })
        }
        input.setAttribute('aria-expanded', `${suggestions.length > 0}`)
        input.setAttribute('aria-activedescendant', `${popup.id}-${selectedIndex}`)
        position()
        popup.querySelector('.active')?.scrollIntoView({ block: 'nearest' })
    }
    const update = () => {
        if (blurTimer !== undefined) clearTimeout(blurTimer)
        if (composing) return close()
        const context = getContext()
        if (!context?.text) {
            suggestions = []
            close()
            return
        }
        let availableCandidates = candidates
        if (options.excludeSelected !== false) {
            const selected = new Set(input.value.split(separator).map(value => value.trim()).filter(Boolean))
            selected.delete(context.text)
            availableCandidates = candidates.filter(candidate => !selected.has(candidate))
        }
        suggestions = suggest(context.text, availableCandidates)
        if (options.allowCreate && !candidates.includes(context.text)) suggestions.push(context.text)
        suggestions = [...new Set(suggestions)]
        selectedIndex = 0
        render()
    }
    input.addEventListener('input', update, listenerOptions)
    input.addEventListener('focus', update, listenerOptions)
    input.addEventListener('click', update, listenerOptions)
    input.addEventListener('blur', () => { blurTimer = setTimeout(close) }, listenerOptions)
    input.addEventListener('compositionstart', () => {
        composing = true
        close()
    }, listenerOptions)
    input.addEventListener('compositionend', () => {
        composing = false
        update()
    }, listenerOptions)
    input.addEventListener('keyup', event => {
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) update()
    }, listenerOptions)
    input.addEventListener('keydown', event => {
        if (composing || event.isComposing || event.keyCode === 229 || popup.hidden || suggestions.length === 0) return
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            event.stopPropagation()
            const offset = event.key === 'ArrowDown' ? 1 : -1
            selectedIndex = (selectedIndex + offset + suggestions.length) % suggestions.length
            render()
        } else if (event.key === 'Tab' || event.key === 'Enter') {
            event.preventDefault()
            event.stopPropagation()
            select(suggestions[selectedIndex], event.key)
        } else if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            close()
        }
    }, listenerOptions)
    return {
        element, input,
        dispose: () => {
            listeners.abort()
            close()
            if (blurTimer !== undefined) clearTimeout(blurTimer)
            popup.remove()
            for (const [name, value] of originalAttributes) {
                if (value === null) input.removeAttribute(name)
                else input.setAttribute(name, value)
            }
        }
    }
}

export function createExpressionEditControl(
    input: HTMLInputElement,
    getSuggestions: () => ExpressionEditSuggestions,
): SuggestionEditControl {
    let suggestions = new Map<string, { name: string, label: string }>()
    const propertyAccess = (name: string) => /^[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*$/u.test(name)
        ? `.${name}` : `[${JSON.stringify(name)}]`
    return createSuggestionEditControl([], context => {
        const { properties, flattenNestedObjects, itemMethods, utilities } = getSuggestions()
        suggestions = new Map()
        const addFunctions = (namespace: 'item' | 'util', functions?: ReadonlyMap<string, { label: string }>) => {
            for (const [name, { label }] of functions || []) {
                suggestions.set(`${namespace}${propertyAccess(name)}(`, { name, label })
            }
        }
        addFunctions('item', itemMethods)
        for (const prop of properties) {
            const segments = flattenNestedObjects ? prop.match(/\["(?:\\.|[^"\\])*"\]|[^.[\]]+/g) || [] : [prop]
            const expression = 'item' + segments.map(segment =>
                flattenNestedObjects && segment.startsWith('[') ? segment : propertyAccess(segment)).join('')
            suggestions.set(expression, { name: prop, label: prop })
        }
        addFunctions('util', utilities)
        const dot = context.indexOf('.')
        const namespace = context.slice(0, dot)
        const query = context.slice(dot + 1).toLowerCase()
        return [...suggestions].filter(([candidate, { name }]) =>
            (candidate.startsWith(`${namespace}.`) || candidate.startsWith(`${namespace}[`))
            && name.toLowerCase().includes(query)).map(([candidate]) => candidate)
    }, {
        input,
        excludeSelected: false,
        getContext: (text, cursor, suggestion) => {
            const match = /(?<![$\p{ID_Continue}.])(item|util)\.([$\p{ID_Continue}.]*)$/u.exec(text.slice(0, cursor))
            if (!match) return undefined
            const suffix = text.slice(cursor).match(/^[$\p{ID_Continue}.]*/u)![0]
            let end = cursor + suffix.length
            if (suggestion?.endsWith('(')) end += text.slice(end).match(/^\s*\(/)?.[0].length ?? 0
            return { start: match.index, end, text: match[0] }
        },
        renderSuggestion: suggestion => {
            const isMethod = suggestion.endsWith('(')
            const row = createElement(null, 'div', ['d-flex', 'align-items-center'], '', { gap: '6px' })
            const icon = fa(isMethod ? 'fa-cube' : 'fa-wrench')
            icon.classList.add(isMethod ? 'uu-va-filter-method-icon' : 'uu-va-filter-property-icon')
            icon.style.color = isMethod ? '#9b59b6' : '#3879b5'
            icon.style.width = '16px'
            icon.style.flexShrink = '0'
            icon.style.textAlign = 'center'
            icon.setAttribute('aria-hidden', 'true')
            row.appendChild(icon)
            createElement(row, 'span', [], suggestions.get(suggestion)!.label, { minWidth: '0', overflowWrap: 'anywhere' })
            return row
        },
    })
}

function ensureTokenStyles() {
    const styleId = 'uu-token-edit-styles'
    const style = document.getElementById(styleId) || createElement(document.head, 'style', [], `
        .uu-token-edit, .uu-token-edit-values {
            display: flex; flex-wrap: wrap; align-items: center; gap: 4px;
        }
        .uu-token-edit { height: auto; min-height: 38px; }
        .uu-token-edit-values:empty { display: none; }
        .uu-token-edit-value {
            display: inline-flex; align-items: center; overflow: hidden;
            border: 1px solid #adb5bd; border-radius: 4px; background: #f8f9fa; color: #495057;
        }
        .uu-token-edit-value.active { border-color: #007bff; background: #dceeff; }
        .uu-token-edit-name { padding: 0 8px; }
        .uu-token-edit-remove {
            align-self: stretch; min-width: 32px; min-height: 32px; padding: 0;
            border: 0; border-left: 1px solid #adb5bd; background: transparent;
            color: inherit; font-size: 20px; line-height: 1; cursor: pointer;
        }
        .uu-token-edit-remove:hover, .uu-token-edit-remove:focus-visible { background: #f8d7da; color: #a71d2a; }
        .uu-token-edit > .uu-suggestion-edit { flex: 1; min-width: 180px; }
        .uu-token-edit input.form-control { height: 28px; padding: 0; border: 0; }
    `, {}, { id: styleId })
    registerDomResource(style, 'uu-suggestion-edit', 'style', `#${styleId}`, 'token-edit-styles')
}

export function createTokenEditControl(candidates: string[], suggest: SuggestionFunction, label: string) {
    ensureTokenStyles()
    let values: string[] = []
    let removeLast = false
    const control = createSuggestionEditControl(candidates, (context, available) =>
        suggest(context, available.filter(value => !values.includes(value))), {
        getContext: text => ({ start: 0, end: text.length, text: text.trim() }),
        excludeSelected: false, allowCreate: true
    })
    const element = createElement(null, 'div', ['uu-token-edit', 'form-control'])
    const tokens = createElement(element, 'div', ['uu-token-edit-values'])
    element.appendChild(control.element)
    control.input.placeholder = `Search or add ${label.toLocaleLowerCase()}`
    control.input.setAttribute('aria-label', label)
    const listeners = new AbortController()
    const listenerOptions = { signal: listeners.signal }
    const notify = () => control.input.dispatchEvent(new Event('input', { bubbles: true }))
    const normalize = (next: string[]) => [...new Set(next.map(value => value.trim()).filter(Boolean))]
    const render = () => {
        tokens.replaceChildren()
        values.forEach((value, index) => {
            const token = createElement(tokens, 'span', ['uu-token-edit-value'])
            token.classList.toggle('active', removeLast && index === values.length - 1)
            createElement(token, 'span', ['uu-token-edit-name'], value)
            const button = createElement(token, 'button', ['uu-token-edit-remove'], '×', {}, {
                type: 'button', ariaLabel: `Remove ${value}`, title: `Remove ${value}`
            })
            button.onclick = () => {
                values.splice(index, 1)
                removeLast = false
                render()
                notify()
                control.input.focus()
            }
        })
    }
    const setValues = (next: string[]) => {
        values = normalize(next)
        control.input.value = ''
        removeLast = false
        render()
        notify()
    }
    const getValues = () => normalize([...values, control.input.value])
    const commit = () => setValues(getValues())
    control.input.addEventListener('suggestion-selected', commit, listenerOptions)
    control.input.addEventListener('input', () => {
        if (removeLast) {
            removeLast = false
            render()
        }
    }, listenerOptions)
    control.input.addEventListener('blur', () => {
        removeLast = false
        tokens.lastElementChild?.classList.remove('active')
    }, listenerOptions)
    control.input.addEventListener('keydown', event => {
        if (event.isComposing || event.keyCode === 229) {
            event.stopPropagation()
            return
        }
        if (event.defaultPrevented) return
        if (event.key === 'Enter') {
            event.preventDefault()
            event.stopPropagation()
            commit()
        } else if (event.key === 'Backspace' && !control.input.value && values.length > 0) {
            event.preventDefault()
            if (removeLast) values.pop()
            removeLast = !removeLast
            render()
        } else if (removeLast) {
            removeLast = false
            render()
        }
    }, listenerOptions)
    return {
        element, input: control.input, setValues, getValues,
        dispose: () => {
            listeners.abort()
            control.dispose()
        }
    }
}

registerModule('uu-suggestion-edit')
