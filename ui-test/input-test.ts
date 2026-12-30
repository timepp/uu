import { createSuggestionEditControl, createTokenEditControl, type SuggestionEditControl } from '../src/uu-suggestion-edit.ts'

export function runSuggestionEditTests() {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const controls: SuggestionEditControl[] = []
    let checks = 0
    const suggest = (text: string, candidates: string[]) => candidates.filter(value => value.startsWith(text))
    function assert(condition: boolean, name: string) {
        if (!condition) throw new Error(name)
        checks++
    }
    function create(options: Parameters<typeof createSuggestionEditControl>[2] = {}) {
        const control = createSuggestionEditControl(['alpha', 'alpine', 'beta'], suggest, options)
        controls.push(control)
        host.appendChild(control.element)
        return control
    }
    function type(control: SuggestionEditControl, text: string, cursor = text.length) {
        control.input.value = text
        control.input.setSelectionRange(cursor, cursor)
        control.input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    function press(control: SuggestionEditControl, key: string, options: KeyboardEventInit = {}) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
        control.input.dispatchEvent(event)
        return event
    }
    try {
        const control = create()
        let trigger = ''
        control.input.addEventListener('suggestion-selected', event => {
            trigger = (event as CustomEvent<{ trigger: string }>).detail.trigger
        })
        type(control, 'beta;al;tail', 7)
        assert(control.element.querySelectorAll('.uu-suggestion-option').length === 2, 'Suggestions use the token at the cursor')
        press(control, 'ArrowDown')
        const activeId = control.input.getAttribute('aria-activedescendant')
        assert(activeId !== null && document.getElementById(activeId)?.textContent === 'alpine', 'Arrow keys update the active option and ARIA reference')
        assert(press(control, 'Enter').defaultPrevented, 'Accepting a suggestion consumes Enter')
        assert(control.input.value === 'beta;alpine;tail' && trigger === 'Enter', 'Selection replaces only the current token and reports its trigger')
        assert(control.input.selectionStart === 11, 'Selection leaves the cursor after the inserted value')
        assert(control.input.getAttribute('aria-expanded') === 'false', 'Selection closes the popup')

        type(control, 'alpha;al')
        assert(control.element.querySelectorAll('.uu-suggestion-option').length === 1, 'Selected tokens are excluded')
        control.input.dispatchEvent(new CompositionEvent('compositionstart'))
        type(control, 'al')
        assert(control.input.getAttribute('aria-expanded') === 'false', 'IME composition hides suggestions')
        assert(!press(control, 'Enter', { isComposing: true }).defaultPrevented, 'IME Enter remains available to the input method')
        control.input.dispatchEvent(new CompositionEvent('compositionend'))
        assert(control.input.getAttribute('aria-expanded') === 'true', 'Suggestions resume after composition')
        press(control, 'Escape')
        assert(control.input.getAttribute('aria-expanded') === 'false', 'Escape closes suggestions')

        const existing = document.createElement('input')
        existing.setAttribute('role', 'searchbox')
        existing.autocomplete = 'on'
        host.appendChild(existing)
        const reused = create({ input: existing, separator: '||', excludeSelected: false })
        type(reused, 'al')
        press(reused, 'Tab')
        assert(existing.value === 'alpha', 'A multicharacter separator preserves the start of the first token')
        type(reused, 'beta||al||tail', 8)
        press(reused, 'Enter')
        assert(existing.value === 'beta||alpha||tail', 'Multicharacter separators preserve surrounding tokens')
        reused.dispose()
        assert(existing.getAttribute('role') === 'searchbox' && existing.autocomplete === 'on', 'Disposal restores attributes on an existing input')
        assert(!reused.element.querySelector('.uu-suggestion-popup'), 'Disposal removes the popup')

        const context = create({
            excludeSelected: false,
            getContext: (text, cursor) => ({ start: 5, end: cursor, text: text.slice(5, cursor) })
        })
        type(context, 'item.al')
        press(context, 'Enter')
        assert(context.input.value === 'item.alpha', 'Custom contexts preserve the rest of the input')
        const triggered = create({
            excludeSelected: false,
            getContext: (text, cursor) => text.startsWith('item.')
                ? { start: 5, end: cursor, text: text.slice(5, cursor) } : undefined,
            renderSuggestion: suggestion => {
                const row = document.createElement('div')
                row.textContent = `${suggestion}: sample`
                return row
            },
        })
        type(triggered, 'al')
        assert(triggered.input.getAttribute('aria-expanded') === 'false', 'Undefined contexts suppress suggestions')
        type(triggered, 'item.al')
        assert(triggered.element.querySelector('.uu-suggestion-option')?.textContent === 'alpha: sample', 'Custom renderers display option content')
        press(triggered, 'Enter')
        assert(triggered.input.value === 'item.alpha', 'Custom option content preserves the insertion value')
        return { checks }
    } finally {
        controls.forEach(control => control.dispose())
        host.remove()
    }
}

export function runTokenEditTests() {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const control = createTokenEditControl(['alpha', 'beta'], (text, candidates) =>
        candidates.filter(value => value.startsWith(text)), 'Tags')
    host.appendChild(control.element)
    let checks = 0
    function assert(condition: boolean, name: string) {
        if (!condition) throw new Error(name)
        checks++
    }
    function press(key: string, options: KeyboardEventInit = {}) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
        control.input.dispatchEvent(event)
        return event
    }
    function type(text: string) {
        control.input.value = text
        control.input.setSelectionRange(text.length, text.length)
        control.input.dispatchEvent(new Event('input'))
    }
    try {
        control.setValues([' alpha ', '', 'alpha', 'beta'])
        assert(control.getValues().join(',') === 'alpha,beta', 'Values are trimmed, deduplicated and ordered')
        type('new tag')
        assert(control.getValues().join(',') === 'alpha,beta,new tag', 'Pending input is included when reading values')
        assert(press('Enter').defaultPrevented, 'Enter commits a new token')
        assert(control.element.querySelectorAll('.uu-token-edit-value').length === 3 && !control.input.value, 'Committed tokens are rendered and the input clears')
        press('Backspace')
        assert(control.getValues().length === 3 && !!control.element.querySelector('.uu-token-edit-value.active'), 'First empty Backspace selects the final token')
        press('Backspace')
        assert(control.getValues().join(',') === 'alpha,beta', 'Second empty Backspace removes the final token')
        const remove = control.element.querySelector<HTMLButtonElement>('.uu-token-edit-remove')
        if (!remove) throw new Error('Missing token remove button')
        remove.click()
        assert(control.getValues().join(',') === 'beta', 'Remove buttons delete their token')
        type('a')
        press('Enter')
        assert(control.getValues().join(',') === 'beta,alpha', 'Suggestion acceptance commits exactly one token')
        type('composing')
        assert(!press('Enter', { isComposing: true }).defaultPrevented, 'Token editing preserves IME Enter')
        assert(control.element.querySelectorAll('.uu-token-edit-value').length === 2, 'IME Enter leaves tokens unchanged')
        return { checks }
    } finally {
        control.dispose()
        host.remove()
    }
}
