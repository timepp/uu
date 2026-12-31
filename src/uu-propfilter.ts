import * as tu from './tu.ts'
import { binValue, compareFilterValues, parseBin, sameBin, type Bin } from './uu-bin.ts'
import { builtInFunctions } from './uu-filter-utils.ts'
import { createElement } from './uu-dom.ts'
import { showDialog } from './uu-dialog.ts'
import { showSelection } from './uu-selection.ts'
import { createExpressionEditControl, type ExpressionEditSuggestions, type SuggestionEditControl } from './uu-suggestion-edit.ts'
import { readLocalStorage, registerDomResource, registerModule, writeLocalStorage } from './uu-runtime-state.ts'

export type PropertyValueSort = 'count' | 'value-asc' | 'value-desc'

export type PropertyFilterDefinition = {
    name: string
    nameEdited?: boolean
    source: 'property' | 'expression'
    value: string
    bin?: string
    enabled: boolean
    maxInlineValues?: number
    sort: PropertyValueSort
}

export type PropertyFilterState = {
    properties: string[]
    filters: Record<string, string[]>
    definitions: Record<string, PropertyFilterDefinition>
}

export type PropertyFilterOptions<T extends object> = {
    initialProperties?: string[]
    flattenNestedObjects?: boolean
    valueGetters?: Partial<Record<keyof T | string, (item: T) => unknown | unknown[]>>
    maxInlineValues?: number
    expressionUtils?: Readonly<Record<string, (...args: never[]) => unknown>>
    getExpressionItem?: (item: T) => T
    expressionSuggestions?: () => ExpressionEditSuggestions
    onChange?: (filter: PropertyFilter<T>) => tu.MaybePromise<void>
}

type NormalizedProperty<T extends object> = {
    id: string
    name: string
    getValues: (item: T) => string[]
}

function arraylize<T>(value: T | T[]) {
    return value instanceof Array ? value : [value]
}

function valueToString(value: unknown) {
    if (typeof value === 'string') return value
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint' || typeof value === 'symbol') {
        return String(value)
    }
    if (typeof value === 'function') return value.name ? `[Function ${value.name}]` : '[Function]'
    try {
        return tu.stringify(value)
    } catch {
        return '[Unprintable value]'
    }
}

function normalizeValues(values: unknown, grouping?: Bin) {
    return arraylize(values)
        .filter(value => value !== undefined && value !== null)
        .map(value => valueToString(grouping ? binValue(value, grouping) : value))
        .filter(value => value !== '')
}

function countValues<T extends object>(items: T[], property: NormalizedProperty<T>) {
    const counts: Record<string, number> = Object.create(null)
    for (const item of items) {
        for (const value of property.getValues(item)) {
            counts[value] = (counts[value] || 0) + 1
        }
    }
    return counts
}

function injectPropertyFilterStyles() {
    const styleId = 'uu-pf-styles'
    const existing = document.getElementById(styleId)
    if (existing) {
        registerDomResource(existing, 'uu-propfilter', 'style', `#${styleId}`, 'property-filter-styles')
        return
    }
    const style = createElement(document.head, 'style', [], '', {}, { id: styleId })
    style.textContent = `
        .uu-pf {
            margin-top: 5px;
            padding: 5px;
            border: 1px solid #CCCCCC;
        }
        .uu-pf-row {
            gap: 4px;
        }
        .uu-pf-name {
            min-width: 110px;
            font-weight: 600;
            color: #555;
            padding-top: 5px;
            cursor: pointer;
            align-self: stretch;
        }
        .uu-pf-value {
            border: 1px solid #CCCCCC;
            border-top-left-radius: 4px;
            border-bottom-right-radius: 4px;
            padding: 4px 8px;
            cursor: pointer;
            display: inline-block;
            background-color: #fff;
        }
        .uu-pf-value:hover {
            background-color: lightyellow;
        }
        .uu-pf-value.uu-is-selected {
            background-color: #CCFFCC;
        }
        .uu-pf-dialog {
            max-width: 80vw;
            max-height: 65vh;
            overflow: auto;
        }
        .uu-pf-row.uu-has-error .uu-pf-name {
            color: #b02a37;
        }
        .uu-pf-manager {
            max-width: 100%;
        }
        .uu-pf-manager table {
            min-width: 850px;
            border-collapse: collapse;
        }
        .uu-pf-manager th, .uu-pf-manager td {
            border: 1px solid #CCCCCC;
            padding: 4px;
            vertical-align: middle;
        }
        .uu-pf-manager th:not(:nth-child(4)), .uu-pf-manager td:not(:nth-child(4)) {
            width: 1%;
            white-space: nowrap;
        }
        .uu-pf-manager .uu-pf-filter-name {
            width: 8rem;
        }
        .uu-pf-manager .uu-pf-source, .uu-pf-manager .uu-pf-sort {
            width: 9rem;
        }
        .uu-pf-manager .uu-pf-inline-limit {
            width: 5rem;
        }
        .uu-pf-manager .uu-pf-bin {
            width: 7rem;
        }
        .uu-pf-manager .uu-pf-source-value {
            width: 100%;
            min-width: 240px;
            overflow-wrap: anywhere;
        }
    `
    registerDomResource(style, 'uu-propfilter', 'style', `#${styleId}`, 'property-filter-styles')
}

function loadState(stateKey: string, initialProperties: string[] = []): PropertyFilterState {
    const initialState: PropertyFilterState = { properties: [...initialProperties], filters: {}, definitions: {} }
    if (!stateKey) return initialState
    try {
        const stored = readLocalStorage(stateKey, 'uu-propfilter')
        if (!stored) return initialState
        const parsed = JSON.parse(stored)
        const filters = parsed.filters || {}
        const properties = parsed.properties || Object.keys(filters).filter(property => filters[property]?.length > 0)
        const definitions: Record<string, PropertyFilterDefinition> = parsed.definitions || {}
        for (const property of properties) {
            if (!Object.hasOwn(definitions, property)) {
                definitions[property] = {
                    name: property, source: 'property', value: property, enabled: true,
                    sort: parsed.valueSorts?.[property] ?? 'count',
                }
            }
        }
        return { properties, filters, definitions }
    } catch (error) {
        console.error('Unable to load property filters', error)
        return initialState
    }
}

export class PropertyFilter<T extends object> {
    root: HTMLDivElement
    private items: T[]
    private availablePropertyNames: string[]
    private state: PropertyFilterState
    private maxInlineValues: number
    private onChange?: (filter: PropertyFilter<T>) => tu.MaybePromise<void>
    private valueGetters: Partial<Record<keyof T | string, (item: T) => unknown | unknown[]>>
    private flattenNestedObjects: boolean
    private expressionUtils: NonNullable<PropertyFilterOptions<T>['expressionUtils']>
    private getExpressionItem: (item: T) => T
    private expressionSuggestions: () => ExpressionEditSuggestions
    private propertyErrors = new Map<string, string>()
    private normalizedProperties = new Map<string, NormalizedProperty<T>>()

    constructor(parent: Element | null, items: T[], private stateKey: string, options: PropertyFilterOptions<T> = {}) {
        injectPropertyFilterStyles()
        this.items = items
        this.flattenNestedObjects = options.flattenNestedObjects ?? false
        this.valueGetters = options.valueGetters || {}
        this.expressionUtils = { ...builtInFunctions, ...options.expressionUtils }
        this.getExpressionItem = options.getExpressionItem || (item => item)
        this.expressionSuggestions = options.expressionSuggestions || (() => ({
            properties: this.availablePropertyNames,
            flattenNestedObjects: this.flattenNestedObjects,
            utilities: new Map(Object.keys(this.expressionUtils).map(name => [name, { label: name }])),
        }))
        this.availablePropertyNames = [...new Set([
            ...tu.dataProperties(items, this.flattenNestedObjects),
            ...Object.keys(this.valueGetters).filter(property => typeof this.valueGetters[property] === 'function'),
        ])]
        this.state = loadState(stateKey, options.initialProperties)
        this.maxInlineValues = options.maxInlineValues ?? 20
        this.onChange = options.onChange
        this.root = createElement(parent, 'div', ['uu-pf'])
        this.cleanupState()
        this.render()
    }

    reset() {
        this.state.filters = {}
        this.saveState()
        this.render()
    }

    setItems(items: T[]) {
        this.items = items
        const propertyNames = tu.dataProperties(items, this.flattenNestedObjects)
        this.availablePropertyNames = [...new Set([...this.availablePropertyNames, ...propertyNames])]
        this.render()
    }

    getFilteredItems(items = this.items): T[] {
        return this.applyFiltersExcept(items)
    }

    getSummary(): string[] {
        return this.state.properties
            .filter(property => this.state.definitions[property].enabled)
            .map(property => [property, this.getSelectedValues(property)] as const)
            .filter(([, values]) => values.length > 0)
            .map(([property, values]) => `${this.state.definitions[property].name}: ${values.join('+')}`)
    }

    getState(): PropertyFilterState {
        return this.state
    }

    private compileDefinition(definition: PropertyFilterDefinition): (item: T) => string[] {
        const grouping = parseBin(definition.bin)
        if (definition.source === 'expression') {
            const evaluate = new Function('item', 'util', `"use strict"; return (${definition.value}\n)`) as
                (item: T, util: typeof this.expressionUtils) => unknown
            return item => normalizeValues(evaluate(this.getExpressionItem(item), this.expressionUtils), grouping)
        }
        const getter = this.valueGetters[definition.value]
        return item => normalizeValues(getter ? getter(item) : tu.getDataProperty(item, definition.value, this.flattenNestedObjects), grouping)
    }

    private normalizeProperty(id: string): NormalizedProperty<T> {
        const cached = this.normalizedProperties.get(id)
        if (cached) return cached
        const definition = this.state.definitions[id]
        const reportError = (error: unknown) => {
            if (!this.propertyErrors.has(id)) console.error(`Invalid property filter "${definition.name}"`, error)
            this.propertyErrors.set(id, error instanceof Error ? error.message : String(error))
        }
        let getter: ((item: T) => string[]) | undefined
        try {
            getter = this.compileDefinition(definition)
        } catch (error) {
            reportError(error)
        }
        const property: NormalizedProperty<T> = {
            id,
            name: definition.name,
            getValues: item => {
                if (!getter) return []
                try {
                    return getter(item)
                } catch (error) {
                    reportError(error)
                    return []
                }
            },
        }
        this.normalizedProperties.set(id, property)
        return property
    }

    private cleanupState() {
        const knownProperties = new Set(this.availablePropertyNames)
        this.state.properties = [...new Set(this.state.properties)].filter(property => {
            if (Object.hasOwn(this.state.definitions, property)) return true
            if (!knownProperties.has(property)) return false
            this.state.definitions[property] = {
                name: property, source: 'property', value: property, enabled: true, sort: 'count',
            }
            return true
        })
        const configured = new Set(this.state.properties)
        for (const property of Object.keys(this.state.filters)) {
            if (!configured.has(property)) delete this.state.filters[property]
        }
        for (const property of Object.keys(this.state.definitions)) {
            if (!configured.has(property)) delete this.state.definitions[property]
        }
    }

    private saveState() {
        if (!this.stateKey) return
        writeLocalStorage(this.stateKey, JSON.stringify(this.state), 'uu-propfilter')
    }

    private getSelectedValues(propertyName: string) {
        return this.state.filters[propertyName] || []
    }

    private propertyMatches(item: T, property: NormalizedProperty<T>, selectedValues: string[]) {
        if (selectedValues.length === 0) return true
        const itemValues = property.getValues(item)
        return selectedValues.some(value => itemValues.includes(value))
    }

    private applyFiltersExcept(items: T[], skippedProperty?: string) {
        const properties = this.state.properties
            .filter(id => id !== skippedProperty && this.state.definitions[id].enabled)
            .map(id => this.normalizeProperty(id))
        return items.filter(item => {
            return properties.every(property =>
                this.propertyMatches(item, property, this.getSelectedValues(property.id)))
        })
    }

    private allPropertyValues(property: NormalizedProperty<T>) {
        return Object.keys(countValues(this.items, property))
    }

    private sortPropertyValues(
        values: string[],
        counts: Record<string, number>,
        sort: PropertyValueSort = 'count',
    ) {
        return [...values].sort((a, b) => {
            if (sort === 'count') {
                const difference = (counts[b] || 0) - (counts[a] || 0)
                if (difference) return difference
            }
            return sort === 'value-desc' ? compareFilterValues(b, a) : compareFilterValues(a, b)
        })
    }

    private async emitChange() {
        this.saveState()
        await this.onChange?.(this)
    }

    private async manageFilters() {
        const drafts = this.state.properties.map(id => {
            const definition = this.state.definitions[id]
            return {
                id,
                definition: { ...definition, nameEdited: definition.nameEdited ?? definition.name !== definition.value },
            }
        })
        const content = createElement(null, 'div', ['uu-pf-dialog', 'uu-pf-manager'])
        createElement(content, 'div', ['mb-2', 'small'], 'Expressions use item and util. Arrays provide multiple values. Bin: size or start,size. Inline values: 0 shows only All and selected values.')
        const table = createElement(content, 'table', ['w-100'])
        const header = createElement(createElement(table, 'thead'), 'tr')
        for (const label of ['Enabled', 'Name', 'Source', 'Property / Expression', 'Bin', 'Inline values', 'Sort', 'Actions']) {
            createElement(header, 'th', [], label)
        }
        const body = createElement(table, 'tbody')
        const errorArea = createElement(content, 'div', ['uu-pf-manager-error', 'text-danger'], '', {}, { role: 'alert' })
        const editors = new Set<SuggestionEditControl>()
        const disposeEditors = () => {
            for (const editor of editors) editor.dispose()
            editors.clear()
        }
        const renderRows = () => {
            disposeEditors()
            body.replaceChildren()
            drafts.forEach((draft, index) => {
                const definition = draft.definition
                const row = createElement(body, 'tr', ['uu-pf-manager-row'])
                const cell = () => createElement(row, 'td')
                const enabled = createElement(cell(), 'input', ['uu-pf-enabled', 'form-check-input'], '', {}, {
                    type: 'checkbox', checked: definition.enabled, ariaLabel: 'Enabled',
                })
                enabled.onchange = () => { definition.enabled = enabled.checked }
                const name = createElement(cell(), 'input', ['uu-pf-filter-name', 'form-control'], '', {}, {
                    value: definition.name, ariaLabel: 'Name',
                })
                name.oninput = () => {
                    definition.name = name.value
                    definition.nameEdited = true
                }
                const setValue = (value: string) => {
                    definition.value = value
                    if (!definition.nameEdited) {
                        definition.name = value
                        name.value = value
                    }
                }
                const source = createElement(cell(), 'select', ['uu-pf-source', 'form-select'], '', {}, { ariaLabel: 'Source' })
                for (const [value, label] of [['property', 'Property'], ['expression', 'Expression']]) {
                    createElement(source, 'option', [], label, {}, { value })
                }
                source.value = definition.source
                const valueCell = cell()
                let editor: SuggestionEditControl | undefined
                const renderSource = () => {
                    if (editor) {
                        editor.dispose()
                        editors.delete(editor)
                        editor = undefined
                    }
                    valueCell.replaceChildren()
                    if (definition.source === 'expression') {
                        const input = createElement(valueCell, 'input', ['uu-pf-source-value', 'form-control'], '', {}, {
                            value: definition.value, placeholder: 'item.status', ariaLabel: 'Expression', spellcheck: false,
                        })
                        input.oninput = () => setValue(input.value)
                        editor = createExpressionEditControl(input, this.expressionSuggestions)
                        editors.add(editor)
                        return
                    }
                    const value = createElement(valueCell, 'span', ['uu-pf-source-value', 'uu-pf-property', 'd-inline-block', 'text-primary'], definition.value || '(Choose property)', {
                        cursor: 'pointer',
                    }, { role: 'button', tabIndex: 0, title: 'Choose property', ariaHasPopup: 'dialog' })
                    value.onclick = async () => {
                        try {
                            const counts = new Map(this.availablePropertyNames.map(property => {
                                const getValues = this.compileDefinition({ ...definition, value: property, bin: undefined })
                                return [property, this.allPropertyValues({ id: property, name: property, getValues }).length]
                            }))
                            const selection = await showSelection('Select Filter Property',
                                this.availablePropertyNames.map(property => ({ value: property, comment: String(counts.get(property)) })), {
                                    singleSelect: true,
                                    initialSelection: [definition.value],
                                    sortOptions: [
                                        { label: 'Sort by Count', icon: 'fa-sort-amount-down', compare: (a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b) },
                                        { label: 'Sort by Prop Name (Asc)', icon: 'fa-sort-alpha-down', compare: (a, b) => a.localeCompare(b) },
                                        { label: 'Sort by Prop Name (Desc)', icon: 'fa-sort-alpha-up', compare: (a, b) => b.localeCompare(a) },
                                    ],
                                })
                            if (!selection?.length) return
                            setValue(selection[0])
                            value.textContent = definition.value
                        } catch (error) {
                            console.error('Unable to select filter property', error)
                            errorArea.textContent = error instanceof Error ? error.message : String(error)
                        }
                    }
                    value.onkeydown = event => {
                        if (event.key !== 'Enter' && event.key !== ' ') return
                        event.preventDefault()
                        value.click()
                    }
                }
                source.onchange = () => {
                    definition.source = source.value === 'expression' ? 'expression' : 'property'
                    renderSource()
                }
                renderSource()
                const binInput = createElement(cell(), 'input', ['uu-pf-bin', 'form-control'], '', {}, {
                    value: definition.bin ?? '', placeholder: 'size', ariaLabel: 'Bin',
                    title: 'size or start,size (positive size). Leave blank for original values.',
                })
                binInput.oninput = () => { definition.bin = binInput.value.trim() || undefined }
                const limit = createElement(cell(), 'input', ['uu-pf-inline-limit', 'form-control'], '', {}, {
                    type: 'number', min: '0', step: '1', value: String(definition.maxInlineValues ?? this.maxInlineValues),
                    ariaLabel: 'Inline values',
                })
                limit.oninput = () => { definition.maxInlineValues = limit.value === '' ? NaN : Number(limit.value) }
                const sort = createElement(cell(), 'select', ['uu-pf-sort', 'form-select'], '', {}, { ariaLabel: 'Sort' })
                for (const [value, label] of [['count', 'Count'], ['value-asc', 'Value (Asc)'], ['value-desc', 'Value (Desc)']]) {
                    createElement(sort, 'option', [], label, {}, { value })
                }
                sort.value = definition.sort
                sort.onchange = () => {
                    if (sort.value === 'count' || sort.value === 'value-asc' || sort.value === 'value-desc') definition.sort = sort.value
                }
                const actions = createElement(cell(), 'div', ['d-flex', 'gap-1'])
                const move = (offset: number) => {
                    const target = index + offset
                    ;[drafts[index], drafts[target]] = [drafts[target], drafts[index]]
                    renderRows()
                }
                const up = createElement(actions, 'button', ['uu-btn', 'uu-pf-up', 'btn', 'btn-sm', 'btn-outline-secondary'], 'Up', {}, { disabled: index === 0 })
                up.onclick = () => move(-1)
                const down = createElement(actions, 'button', ['uu-btn', 'uu-pf-down', 'btn', 'btn-sm', 'btn-outline-secondary'], 'Down', {}, { disabled: index === drafts.length - 1 })
                down.onclick = () => move(1)
                const remove = createElement(actions, 'button', ['uu-btn', 'uu-pf-delete', 'btn', 'btn-sm', 'btn-outline-danger'], 'Delete')
                remove.onclick = () => {
                    drafts.splice(index, 1)
                    renderRows()
                }
            })
        }
        const add = createElement(content, 'button', ['uu-btn', 'uu-pf-add', 'btn', 'btn-outline-secondary', 'mt-2'], 'Add filter')
        add.onclick = () => {
            const property = this.availablePropertyNames.find(property =>
                !drafts.some(draft => draft.definition.source === 'property' && draft.definition.value === property)) ?? this.availablePropertyNames[0] ?? ''
            drafts.push({
                id: crypto.randomUUID(),
                definition: { name: '', nameEdited: false, source: 'property', value: property, enabled: true, sort: 'count' },
            })
            renderRows()
            body.lastElementChild?.querySelector<HTMLInputElement>('.uu-pf-filter-name')?.focus()
        }
        renderRows()
        try {
            await showDialog('Manage Filters', content, {
                style: { width: '95vw', maxWidth: '95vw', boxSizing: 'border-box' },
                actions: {
                    Save: async () => {
                        for (const [index, { definition }] of drafts.entries()) {
                            try {
                                const name = definition.nameEdited ? definition.name : definition.value
                                if (!name.trim()) throw new Error('Name is required')
                                if (!definition.value.trim() && (definition.source === 'expression' || !this.availablePropertyNames.includes(''))) {
                                    throw new Error('Property or expression is required')
                                }
                                const limit = definition.maxInlineValues ?? this.maxInlineValues
                                if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('Inline values must be a non-negative integer')
                                const previous = this.state.definitions[drafts[index].id]
                                if (definition.source === 'property' && !this.availablePropertyNames.includes(definition.value)
                                    && !(previous?.source === 'property' && previous.value === definition.value)) {
                                    throw new Error('Unknown property')
                                }
                                const getter = this.compileDefinition(definition)
                                for (const item of this.items) getter(item)
                            } catch (error) {
                                errorArea.textContent = `Filter ${index + 1}: ${error instanceof Error ? error.message : String(error)}`
                                return false
                            }
                        }
                        const filters: Record<string, string[]> = {}
                        for (const { id, definition } of drafts) {
                            const previous = this.state.definitions[id]
                            if (previous?.source === definition.source && previous.value === definition.value
                                && Object.hasOwn(this.state.filters, id)
                                && sameBin(previous.bin, definition.bin)) filters[id] = this.state.filters[id]
                            definition.name = (definition.nameEdited ? definition.name : definition.value).trim()
                        }
                        this.state = {
                            properties: drafts.map(draft => draft.id),
                            definitions: Object.fromEntries(drafts.map(draft => [draft.id, draft.definition])),
                            filters,
                        }
                        this.render()
                        await this.emitChange()
                        return true
                    },
                    Cancel: () => true,
                },
            })
        } finally {
            disposeEditors()
        }
    }

    private clearProperty(propertyName: string) {
        this.state.filters[propertyName] = []
    }

    private toggleValue(propertyName: string, value: string, multiple: boolean) {
        const selectedValues = this.state.filters[propertyName] ||= []
        if (!multiple) {
            this.state.filters[propertyName] = selectedValues.length === 1 && selectedValues[0] === value ? [] : [value]
            return
        }
        const index = selectedValues.indexOf(value)
        if (index >= 0) {
            selectedValues.splice(index, 1)
        } else {
            selectedValues.push(value)
        }
    }

    private renderValues(
        container: HTMLElement,
        property: NormalizedProperty<T>,
        values: string[],
        limit?: number,
        sort: PropertyValueSort = this.state.definitions[property.id].sort,
        onSelectionChange?: () => void,
        multiple = false,
    ) {
        container.replaceChildren()

        const selectedValues = this.getSelectedValues(property.id)
        const countItems = this.applyFiltersExcept(this.items, property.id)
        const counts = countValues(countItems, property)
        const sortedValues = this.sortPropertyValues(values, counts, sort)
        const availableValues = sortedValues.filter(value => (counts[value] || 0) > 0 || selectedValues.includes(value))
        const inlineValues = limit === undefined ? availableValues : availableValues.slice(0, limit)
        const visibleValues = this.sortPropertyValues([
            ...inlineValues,
            ...selectedValues.filter(value => !inlineValues.includes(value))
        ], counts, sort)

        const allButton = createElement(container, 'span', ['uu-pf-value', 'me-1', 'mb-1'], `All (${countItems.length})`)
        allButton.classList.toggle('uu-is-selected', selectedValues.length === 0)
        allButton.onclick = async () => {
            this.clearProperty(property.id)
            this.render()
            onSelectionChange?.()
            await this.emitChange()
        }

        for (const value of visibleValues) {
            const button = createElement(container, 'span', ['uu-pf-value', 'me-1', 'mb-1'], `${value} (${counts[value] || 0})`)
            button.title = multiple ? 'Click to add or remove this value' : 'Click to select one value; Ctrl+click to toggle multiple values'
            button.classList.toggle('uu-is-selected', selectedValues.includes(value))
            button.onclick = async event => {
                this.toggleValue(property.id, value, multiple || event.ctrlKey)
                this.render()
                onSelectionChange?.()
                await this.emitChange()
            }
        }

        if (limit !== undefined) {
            const moreButton = createElement(container, 'span', ['uu-pf-value', 'uu-pf-more', 'me-1', 'mb-1'], '...')
            moreButton.onclick = () => this.showAllValuesDialog(property, values)
        }
    }

    private showAllValuesDialog(property: NormalizedProperty<T>, values: string[]) {
        const content = createElement(null, 'div', ['uu-pf-dialog'])
        const toolbar = createElement(content, 'div', ['uu-pf-toolbar', 'btn-group', 'mb-2'])
        const valuesArea = createElement(content, 'div', ['uu-pf-dialog-values'])
        const countButton = createElement(toolbar, 'button', ['uu-btn', 'uu-pf-sort-count', 'btn', 'btn-sm', 'btn-outline-secondary'], 'Sort by Count')
        const valueAscButton = createElement(toolbar, 'button', ['uu-btn', 'uu-pf-sort-asc', 'btn', 'btn-sm', 'btn-outline-secondary'], 'Sort by Value (Asc)')
        const valueDescButton = createElement(toolbar, 'button', ['uu-btn', 'uu-pf-sort-desc', 'btn', 'btn-sm', 'btn-outline-secondary'], 'Sort by Value (Desc)')
        const render = (): void => {
            const sort = this.state.definitions[property.id].sort
            countButton.classList.toggle('active', sort === 'count')
            valueAscButton.classList.toggle('active', sort === 'value-asc')
            valueDescButton.classList.toggle('active', sort === 'value-desc')
            countButton.classList.toggle('uu-is-active', sort === 'count')
            valueAscButton.classList.toggle('uu-is-active', sort === 'value-asc')
            valueDescButton.classList.toggle('uu-is-active', sort === 'value-desc')
            this.renderValues(valuesArea, property, values, undefined, sort, render, true)
        }
        const setSort = (sort: PropertyValueSort) => {
            this.state.definitions[property.id].sort = sort
            this.saveState()
            this.render()
            render()
        }
        countButton.onclick = () => setSort('count')
        valueAscButton.onclick = () => setSort('value-asc')
        valueDescButton.onclick = () => setSort('value-desc')
        render()
        showDialog(`Filter ${property.name}`, content, { actions: ['Close'] })
    }

    render() {
        this.root.replaceChildren()
        this.cleanupState()
        this.normalizedProperties.clear()
        this.propertyErrors.clear()
        const properties = this.state.properties.filter(id => this.state.definitions[id].enabled)
        if (properties.length === 0) {
            this.root.classList.add('uu-is-empty')
            const selectButton = createElement(this.root, 'button', ['uu-btn', 'uu-pf-select', 'btn', 'btn-outline-secondary'], 'Manage Filters')
            selectButton.onclick = () => this.manageFilters()
            return
        }
        this.root.classList.remove('uu-is-empty')

        for (const [index, propertyName] of properties.entries()) {
            const property = this.normalizeProperty(propertyName)
            const definition = this.state.definitions[propertyName]
            const row = createElement(this.root, 'div', ['uu-pf-row', 'd-flex', 'align-items-start'])
            if (index < properties.length - 1) row.classList.add('mb-1')
            const propertyNameElement = createElement(row, 'div', ['uu-pf-name', 'me-2'], property.name)
            propertyNameElement.title = 'Manage filters'
            propertyNameElement.onclick = () => this.manageFilters()
            const valuesArea = createElement(row, 'div', ['uu-pf-values', 'd-flex', 'flex-wrap'])
            this.renderValues(valuesArea, property, this.allPropertyValues(property), definition.maxInlineValues ?? this.maxInlineValues)
        }
        for (const [index, id] of properties.entries()) {
            const error = this.propertyErrors.get(id)
            const row = this.root.children[index]
            row.classList.toggle('uu-has-error', !!error)
            if (error) {
                const message = createElement(row, 'span', ['uu-pf-error', 'text-danger'], error, {}, { role: 'alert' })
                message.title = `Invalid filter: ${this.state.definitions[id].name}`
            }
        }
    }
}

registerModule('uu-propfilter')
