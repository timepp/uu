import { compareObjects, dataProperties, stringify } from './tu.ts'
import { showDialog } from './uu-dialog.ts'
import { createElement } from './uu-dom.ts'
import { registerModule } from './uu-runtime-state.ts'

export type EditPropertyType = 'array' | 'string' | 'number' | 'boolean'

export interface EditObjectsOptions<T extends object> {
    title?: string
    propTypes?: Partial<Record<Extract<keyof T, string>, EditPropertyType>>
    propValues?: Partial<Record<Extract<keyof T, string>, readonly (string | number | boolean)[]>>
}

function sameValue(left: unknown, right: unknown): boolean {
    return Object.is(left, right) || compareObjects([
        { name: 'left', obj: { value: [left] } },
        { name: 'right', obj: { value: [right] } },
    ]).every(row => row.allSame)
}

/**
 * Edit one top-level property across objects without mutating the originals.
 * Returns shallow copies of changed objects in input order, or undefined on cancel.
 * Array input is one string per line; empty input represents an empty array.
 */
export function editObjects<T extends object>(objects: readonly T[], options: EditObjectsOptions<T> = {}): Promise<T[] | undefined> {
    if (objects.length === 0) return Promise.resolve([])
    const props = [...new Set([
        ...dataProperties([...objects]),
        ...Object.keys(options.propTypes ?? {}),
        ...Object.keys(options.propValues ?? {}),
    ])]
    const style: Partial<CSSStyleDeclaration> = { minWidth: '50vw', maxWidth: '95vw', height: 'fit-content', maxHeight: '90vh' }
    return showDialog<T[]>(options.title ?? 'Edit Objects', undefined, {
        classes: ['uu-edit'],
        style,
        actions: ['Cancel', 'OK'],
        softDismissable: false,
    }, ({ contentArea, buttons }, finish) => {
        const fields = createElement(contentArea, 'div', ['uu-edit-fields'])
        const propGroup = createElement(fields, 'div', ['input-group', 'mb-2'])
        createElement(propGroup, 'span', ['input-group-text'], 'prop name')
        const propSelect = createElement(propGroup, 'select', ['uu-edit-prop', 'form-select'])
        propSelect.setAttribute('aria-label', 'prop name')
        createElement(propSelect, 'option', [], 'Select a property', {}, { value: '', disabled: true, selected: true })
        props.forEach((prop, index) => createElement(propSelect, 'option', [], prop, {}, { value: String(index) }))
        const table = createElement(fields, 'table', ['uu-edit-table', 'table', 'table-bordered', 'align-middle', 'mb-0'], '', { tableLayout: 'fixed' })
        const tbody = createElement(table, 'tbody')
        function row(name: string) {
            const tr = createElement(tbody, 'tr')
            createElement(tr, 'th', ['align-middle', 'w-25'], name, {}, { scope: 'row' })
            return createElement(tr, 'td')
        }
        const typeCell = row('value type')
        typeCell.classList.add('uu-edit-type')
        const currentCell = row('current value(s)')
        const valueClasses = ['border', 'rounded', 'px-2', 'py-1', 'text-break', 'mw-100']
        const valuesClasses = ['d-flex', 'flex-wrap', 'align-items-start', 'gap-2']
        const currentValues = createElement(currentCell, 'div', ['uu-edit-current-values', ...valuesClasses])
        const overflow = createElement(currentValues, 'span', ['uu-edit-overflow', 'bg-light', ...valueClasses], '...', {
            cursor: 'pointer',
        }, {
            role: 'button', tabIndex: 0, title: 'Show all unique values',
        })
        overflow.setAttribute('aria-label', 'Show all unique values')
        const newInputs = createElement(row('new value'), 'div', ['d-grid', 'gap-2'])
        const operation = createElement(newInputs, 'select', ['uu-edit-operation', 'form-select'])
        operation.setAttribute('aria-label', 'Operation')
        for (const text of ['Replace', 'Add', 'Delete']) {
            createElement(operation, 'option', [], text, {}, { value: text.toLowerCase() })
        }
        const input = createElement(newInputs, 'textarea', ['uu-edit-value', 'form-control'], '', {}, { rows: 4 })
        input.setAttribute('aria-label', 'New value')
        const select = createElement(newInputs, 'select', ['uu-edit-select', 'form-select'], '', {}, { hidden: true })
        select.setAttribute('aria-label', 'New value')
        const hint = createElement(newInputs, 'div', ['uu-edit-hint', 'small', 'text-muted'])
        const error = createElement(fields, 'div', ['uu-edit-error', 'text-danger'], '', {}, { role: 'alert' })
        let prop: string | undefined
        let type: EditPropertyType | undefined
        let choices: readonly (string | number | boolean)[] | undefined
        let uniqueValues: { text: string, placeholder: boolean }[] = []
        let edited = false

        function renderValues(parent: HTMLElement, preview = false) {
            for (const { text, placeholder } of preview ? uniqueValues.slice(0, 5) : uniqueValues) {
                createElement(parent, 'span', ['uu-edit-unique-value', placeholder ? 'bg-warning-subtle' : 'bg-light', ...valueClasses],
                    preview && text.length > 80 ? `${text.slice(0, 80)}...` : text)
            }
        }
        overflow.onclick = () => {
            const list = createElement(null, 'div', ['uu-edit-all-values', ...valuesClasses])
            renderValues(list)
            void showDialog(`Current values: ${prop}`, list, {
                classes: ['uu-edit-values-dialog'],
                style,
                actions: ['Close'],
            })
        }
        overflow.onkeydown = event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                overflow.click()
            }
        }

        function resetInput() {
            input.value = ''
            select.value = ''
            edited = false
            error.textContent = ''
        }

        table.hidden = true
        overflow.hidden = true
        buttons.OK.disabled = true
        if (props.length === 0) error.textContent = 'No properties to edit.'
        propSelect.onchange = () => {
            const selectedProp = props[Number(propSelect.value)]
            prop = selectedProp
            const first = objects.find(object => selectedProp in object)
            const value: unknown = first ? Reflect.get(first, selectedProp) : undefined
            const inferred = Array.isArray(value) ? 'array' : typeof value
            type = options.propTypes?.[selectedProp as Extract<keyof T, string>]
                ?? (inferred === 'array' || inferred === 'string' || inferred === 'number' || inferred === 'boolean' ? inferred : undefined)
            choices = options.propValues?.[selectedProp as Extract<keyof T, string>] ?? (type === 'boolean' ? [true, false] : undefined)
            select.replaceChildren()
            select.multiple = type === 'array'
            if (choices) {
                if (!select.multiple) createElement(select, 'option', [], 'Select a value', {}, { value: '', disabled: true })
                choices.forEach((value, index) => createElement(select, 'option', [], value === '' ? '<empty>' : String(value), {}, { value: String(index) }))
            }
            typeCell.textContent = type ?? inferred
            const missing = Symbol('missing')
            const distinct: unknown[] = []
            for (const object of objects) {
                const value: unknown = selectedProp in object ? Reflect.get(object, selectedProp) : missing
                if (!distinct.some(previous => sameValue(previous, value))) distinct.push(value)
            }
            uniqueValues = distinct.map(value => ({
                text: value === missing ? '<missing>' : value === '' ? '<empty>' : typeof value === 'string' ? value : stringify(value) ?? String(value),
                placeholder: value === missing || value === '',
            }))
            currentValues.replaceChildren()
            renderValues(currentValues, true)
            currentValues.append(overflow)
            table.hidden = false
            overflow.hidden = uniqueValues.length <= 5 && uniqueValues.every(value => value.text.length <= 80)
            operation.value = 'replace'
            operation.hidden = type !== 'array'
            input.hidden = choices !== undefined || type === undefined
            select.hidden = choices === undefined || type === undefined
            hint.textContent = type === 'array' ? `${choices ? 'Select allowed values.' : 'One string per line. Empty input means an empty array.'} Add appends; Delete removes all matching values.` : ''
            input.inputMode = type === 'number' ? 'decimal' : 'text'
            resetInput()
            if (type === undefined) error.textContent = 'Unsupported property type. Specify array, string, number, or boolean in propTypes.'
            else if (choices?.length === 0) error.textContent = 'No allowed values for this property.'
            else if (choices?.some(value => (type !== 'array' && typeof value !== type) || (typeof value === 'number' && !Number.isFinite(value)))) {
                error.textContent = 'Allowed values must match the property type and numbers must be finite.'
            }
            buttons.OK.disabled = !!error.textContent
            select.disabled = buttons.OK.disabled
        }
        operation.onchange = resetInput
        input.oninput = select.onchange = () => {
            edited = true
            error.textContent = ''
        }
        buttons.Cancel.onclick = () => finish()
        buttons.OK.onclick = () => {
            if (prop === undefined || type === undefined) return
            if (!edited) {
                finish([])
                return
            }
            let value: string | number | boolean | (string | number | boolean)[] = input.value
            const allowed = choices
            if (allowed) {
                const selected = Array.from(select.selectedOptions).filter(option => option.value !== '')
                    .map(option => allowed[Number(option.value)])
                if (type !== 'array' && selected.length !== 1) {
                    error.textContent = 'Select an allowed value.'
                    select.focus()
                    return
                }
                value = type === 'array' ? selected : selected[0]
            } else if (type === 'number') {
                if (!input.value.trim() || !Number.isFinite(Number(input.value))) {
                    error.textContent = 'Enter a finite number.'
                    input.focus()
                    return
                }
                value = Number(input.value)
            } else if (type === 'array') {
                value = input.value === '' ? [] : input.value.replace(/\r\n?/g, '\n').split('\n')
            }
            if (Array.isArray(value) && operation.value !== 'replace' && value.length === 0) {
                finish([])
                return
            }
            const changed: T[] = []
            for (const object of objects) {
                const previous: unknown = Reflect.get(object, prop)
                let next: unknown = value
                if (Array.isArray(value) && operation.value !== 'replace') {
                    if (previous !== undefined && !Array.isArray(previous)) {
                        error.textContent = `Cannot ${operation.value} array items: "${prop}" is not an array in every object. Use Replace instead.`
                        return
                    }
                    const items: unknown[] = previous ?? []
                    if (previous === undefined && operation.value === 'delete') continue
                    next = operation.value === 'add' ? [...items, ...value] : items.filter(item => !value.some(entry => item === entry))
                } else if (Array.isArray(value)) {
                    next = [...value]
                }
                if (!(prop in object) || !sameValue(previous, next)) changed.push({ ...object, [prop]: next })
            }
            finish(changed)
        }
    })
}

registerModule('uu-edit')
