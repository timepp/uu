import * as tu from './tu.ts'
import { createElement } from './uu-dom.ts'
import { showDialog } from './uu-dialog.ts'
import { showSelection } from './uu-selection.ts'
import { readLocalStorage, registerDomResource, registerModule, writeLocalStorage } from './uu-runtime-state.ts'

export type PropertyFilterState = {
    properties: string[]
    filters: Record<string, string[]>
    valueSorts?: Record<string, PropertyValueSort>
}

export type PropertyFilterOptions<T extends object> = {
    initialProperties?: string[]
    flattenNestedObjects?: boolean
    valueGetters?: Partial<Record<keyof T | string, (item: T) => unknown | unknown[]>>
    maxInlineValues?: number
    onChange?: (filter: PropertyFilter<T>) => tu.MaybePromise<void>
}

type NormalizedProperty<T extends object> = {
    name: string
    getValues: (item: T) => string[]
}

type PropertyValueSort = 'count' | 'value-asc' | 'value-desc'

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

function normalizeValues(values: unknown | unknown[]) {
    return arraylize(values)
        .filter(value => value !== undefined && value !== null)
        .map(valueToString)
        .filter(value => value !== '')
}

function countValues<T extends object>(items: T[], property: NormalizedProperty<T>) {
    const counts: Record<string, number> = {}
    for (const item of items) {
        for (const value of property.getValues(item)) {
            counts[value] = (counts[value] || 0) + 1
        }
    }
    return counts
}

function sortedKeysByCount(counts: Record<string, number>) {
    return Object.keys(counts).sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || a.localeCompare(b))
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
    `
    registerDomResource(style, 'uu-propfilter', 'style', `#${styleId}`, 'property-filter-styles')
}

function loadState(stateKey: string, initialProperties: string[] = []): PropertyFilterState {
    const initialState: PropertyFilterState = { properties: [...initialProperties], filters: {} }
    if (!stateKey) return initialState
    try {
        const stored = readLocalStorage(stateKey, 'uu-propfilter')
        if (!stored) return initialState
        const parsed = JSON.parse(stored)
        const filters = parsed.filters || {}
        const properties = parsed.properties || Object.keys(filters).filter(property => filters[property]?.length > 0)
        return { properties, filters, valueSorts: parsed.valueSorts || {} }
    } catch {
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

    constructor(parent: Element | null, items: T[], private stateKey: string, options: PropertyFilterOptions<T> = {}) {
        injectPropertyFilterStyles()
        this.items = items
        this.flattenNestedObjects = options.flattenNestedObjects ?? false
        this.valueGetters = options.valueGetters || {}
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
            .map(property => [property, this.getSelectedValues(property)] as const)
            .filter(([, values]) => values.length > 0)
            .map(([property, values]) => `${property}: ${values.join('+')}`)
    }

    getState(): PropertyFilterState {
        return this.state
    }

    private normalizeProperty(property: string): NormalizedProperty<T> {
        const getValues = this.valueGetters[property]
        return {
            name: property,
            getValues: item => normalizeValues(getValues ? getValues(item) : tu.getDataProperty(item, property, this.flattenNestedObjects))
        }
    }

    private cleanupState() {
        const knownProperties = new Set(this.availablePropertyNames)
        this.state.properties = this.state.properties.filter(property => knownProperties.has(property))
        for (const property of Object.keys(this.state.filters)) {
            if (!knownProperties.has(property)) delete this.state.filters[property]
        }
        for (const property of Object.keys(this.state.valueSorts || {})) {
            if (!knownProperties.has(property)) delete this.state.valueSorts?.[property]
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
        return items.filter(item => {
            return this.state.properties.map(property => this.normalizeProperty(property)).every(property => {
                if (property.name === skippedProperty) return true
                return this.propertyMatches(item, property, this.getSelectedValues(property.name))
            })
        })
    }

    private allPropertyValues(property: NormalizedProperty<T>) {
        return sortedKeysByCount(countValues(this.items, property))
    }

    private sortPropertyValues(
        values: string[],
        counts: Record<string, number>,
        sort: PropertyValueSort = 'count',
    ) {
        return [...values].sort((a, b) => {
            if (sort === 'value-asc') return a.localeCompare(b)
            if (sort === 'value-desc') return b.localeCompare(a)
            return (counts[b] || 0) - (counts[a] || 0) || a.localeCompare(b)
        })
    }

    private async emitChange() {
        this.saveState()
        await this.onChange?.(this)
    }

    private async selectProperties() {
        const counts: Record<string, number> = {}
        const propertyOptions = this.availablePropertyNames.map(propertyName => {
            counts[propertyName] = this.allPropertyValues(this.normalizeProperty(propertyName)).length
            return { value: propertyName, comment: `${counts[propertyName]}` }
        })
        const properties = await showSelection('Select Filter Properties', propertyOptions, {
            initialSelection: this.state.properties,
            showOrder: true,
            sortOptions: [
                { label: 'Sort by Count', icon: 'fa-sort-amount-down', compare: (a, b) => counts[b] - counts[a] || a.localeCompare(b) },
                { label: 'Sort by Prop Name (Asc)', icon: 'fa-sort-alpha-down', compare: (a, b) => a.localeCompare(b) },
                { label: 'Sort by Prop Name (Desc)', icon: 'fa-sort-alpha-up', compare: (a, b) => b.localeCompare(a) },
            ],
        })
        if (properties === undefined) return

        const selected = new Set(properties)
        for (const property of Object.keys(this.state.filters)) {
            if (!selected.has(property)) delete this.state.filters[property]
        }
        this.state.properties = properties
        this.render()
        await this.emitChange()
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
        sort: PropertyValueSort = this.state.valueSorts?.[property.name] ?? 'count',
        onSelectionChange?: () => void,
        multiple = false,
    ) {
        container.replaceChildren()

        const selectedValues = this.getSelectedValues(property.name)
        const countItems = this.applyFiltersExcept(this.items, property.name)
        const counts = countValues(countItems, property)
        const sortedValues = this.sortPropertyValues(values, counts, sort)
        const availableValues = sortedValues.filter(value => (counts[value] || 0) > 0 || selectedValues.includes(value))
        const inlineValues = limit ? availableValues.slice(0, limit) : availableValues
        const visibleValues = this.sortPropertyValues([
            ...inlineValues,
            ...selectedValues.filter(value => !inlineValues.includes(value))
        ], counts, sort)

        const allButton = createElement(container, 'span', ['uu-pf-value', 'me-1', 'mb-1'], `All (${countItems.length})`)
        allButton.classList.toggle('uu-is-selected', selectedValues.length === 0)
        allButton.onclick = async () => {
            this.clearProperty(property.name)
            this.render()
            onSelectionChange?.()
            await this.emitChange()
        }

        for (const value of visibleValues) {
            const button = createElement(container, 'span', ['uu-pf-value', 'me-1', 'mb-1'], `${value} (${counts[value] || 0})`)
            button.title = multiple ? 'Click to add or remove this value' : 'Click to select one value; Ctrl+click to toggle multiple values'
            button.classList.toggle('uu-is-selected', selectedValues.includes(value))
            button.onclick = async event => {
                this.toggleValue(property.name, value, multiple || event.ctrlKey)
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
            const sort = this.state.valueSorts?.[property.name] ?? 'count'
            countButton.classList.toggle('active', sort === 'count')
            valueAscButton.classList.toggle('active', sort === 'value-asc')
            valueDescButton.classList.toggle('active', sort === 'value-desc')
            countButton.classList.toggle('uu-is-active', sort === 'count')
            valueAscButton.classList.toggle('uu-is-active', sort === 'value-asc')
            valueDescButton.classList.toggle('uu-is-active', sort === 'value-desc')
            this.renderValues(valuesArea, property, values, undefined, sort, render, true)
        }
        const setSort = (sort: PropertyValueSort) => {
            this.state.valueSorts ||= {}
            this.state.valueSorts[property.name] = sort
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
        if (this.state.properties.length === 0) {
            this.root.classList.add('uu-is-empty')
            const selectButton = createElement(this.root, 'button', ['uu-btn', 'uu-pf-select', 'btn', 'btn-outline-secondary'], 'Select Filter Properties')
            selectButton.onclick = () => this.selectProperties()
            return
        }
        this.root.classList.remove('uu-is-empty')

        for (const [index, propertyName] of this.state.properties.entries()) {
            const property = this.normalizeProperty(propertyName)
            const row = createElement(this.root, 'div', ['uu-pf-row', 'd-flex', 'align-items-start'])
            if (index < this.state.properties.length - 1) row.classList.add('mb-1')
            const propertyNameElement = createElement(row, 'div', ['uu-pf-name', 'me-2'], property.name)
            propertyNameElement.title = 'Select and reorder filter properties'
            propertyNameElement.onclick = () => this.selectProperties()
            const valuesArea = createElement(row, 'div', ['uu-pf-values', 'd-flex', 'flex-wrap'])
            this.renderValues(valuesArea, property, this.allPropertyValues(property), this.maxInlineValues)
        }
    }
}

registerModule('uu-propfilter')
