
import * as tu from './tu.ts'
import { 
    createElement, 
    createHeader,
    fa, 
    createToggleBar, 
    syncExistence
} from './uu-dom.ts'
import { showJsonResult } from './uu-json.ts'
import { createFoldedString } from './uu-text.ts'
import { associateDropdownActions, type DropdownAction } from './uu-controls.ts'
import { showDialog } from './uu-dialog.ts'
import { renderDataInsights } from './uu-data-insights.ts'
import { Pager } from './uu-pager.ts'
import { prompt } from './uu-input.ts'
import { showSelection } from './uu-selection.ts'
import { PropertyFilter } from './uu-propfilter.ts'
import { bin } from './uu-bin.ts'
import { createExpressionEditControl } from './uu-suggestion-edit.ts'
import { DraggableSortedContainer } from './uu-dnd.ts'
import { withUI } from './uu-progress.ts'
import { registerDomResource } from './uu-runtime-state.ts'

export type PropRenderOption<T extends object> = {
    formatter?: (item: T, prop: string, dataIndex: number) => string | HTMLElement
    style?: Partial<CSSStyleDeclaration>
    onClick?: (item: T, prop: string, dataIndex: number) => boolean
}
export type ItemAction = (item: any, dataIndex: number) => void
export type ItemActions = Record<string, ItemAction>
export type MultiItemAction<T extends object> = (selectedItems: T[]) => tu.MaybePromise<void>
export type MultiItemActions<T extends object> = Record<string, MultiItemAction<T>>
export type WallRenderOption<T extends object> = RenderOption<T> & {
    // Required: returns the image URL for a given item
    imageUrl: (item: T, dataIndex: number) => string
    // Fixed width of each image cell, default '200px'
    imageWidth?: string
    // Vertical gap between images in each column, default '6px'
    rowGap?: string
}

export type TileRenderOption<T extends object> = RenderOption<T> & {
    // Optional: returns content before the tile properties. Defaults to createHeader('gray').
    header?: (item: T) => HTMLElement
    // Whether to hide property names in the default tile renderer. Default: false.
    hidePropName?: boolean
    // Style of the grid container. Values override the default tile layout.
    containerStyle?: Partial<CSSStyleDeclaration>
}

export type RenderOption<T extends object> = {
    props?: string[]
    propOptions?: Record<string, PropRenderOption<T>>

    propFormatter?: (item: T, prop: string, dataIndex: number) => string | HTMLElement | undefined
    propStyle?: (item: T, prop: string, dataIndex: number) => Partial<CSSStyleDeclaration> | undefined
    onPropClick?: (item: T, prop: string, dataIndex: number) => boolean|undefined
    
    // When used in table mode, this must return a tr element directly.
    itemFormatter?: (item: T, dataIndex: number, props: string[]) => HTMLElement | undefined
    onItemClick?: (item: T, dataIndex: number) => tu.MaybePromise<boolean | undefined>
    itemStyle?: (item: T, dataIndex: number) => Partial<CSSStyleDeclaration> | undefined
}
export type CustomView<T extends object> = {
    id: string
    title: string
    icon: string
    accentColor?: string
    render: (items: T[], filter: string) => HTMLElement
}

export type VisualizeConfig<T extends object> = {
    // the default render style is 'table'
    renderStyles: ('table' | 'tile' | 'wall')[]
    customViews?: CustomView<T>[]

    showPropSelector: boolean
    showSortButton: boolean
    showFilter: boolean    

    renderOption: RenderOption<T>
    tableRenderOption: RenderOption<T>
    tileRenderOption: TileRenderOption<T>
    wallRenderOption: WallRenderOption<T>
    
    itemActions: ItemActions | ((item: T, dataIndex: number) => ItemActions)

    // Adds named entries to the selection actions menu. Each callback receives all
    // selected items in selection order.
    multiItemActions: MultiItemActions<T>

    // If not empty, raw index will be shown in the first prop with the given prop name
    // note: this prop can be hide / sort as well
    // default: #
    // set it to empty string to hide raw index
    rawIndexProp: string

    // Set a non-empty name to show item actions as a property.
    actionProp: string

    noDefaultActions: boolean

    // if present, paging will be enabled
    // if not present, all rows will be shown
    pageSize: number

    // if true, nested objects will be flattened using dot notation
    // so that their properties can be shown as props
    // e.g. { a: { b: 1 } } => prop "a.b" with value 1
    flattenNestedObjects: boolean

    // whether to hide props which as the same value for all items
    // default: true
    // take effect only when `props` is not provided
    hideUniformProps: boolean

    stringFoldThreshold: number
    
    // initial sort by settings, if not present, no sorting is applied
    sortBy: {
        prop: string
        order: 'asc' | 'desc'
    }[]

    // Returns a custom sort key, or undefined to use the default property value.
    // dataIndex is the zero-based index in the original array.
    getSortingValue?: (item: T, prop: string, dataIndex: number) => string | number | undefined

    // Initial text search or JavaScript expression using explicit item or util access.
    filter: string
    onFilterChange?: (filter: string) => void
    persistPropertyFilters?: boolean

    // Keys supply function names and optional display signatures, available through util.
    filterUtils: Readonly<Record<string, (...args: never[]) => unknown>>

    // Keys supply method names and optional display signatures; the first argument is the original item.
    filterItemMethods: Readonly<Record<string, (item: T, ...args: never[]) => unknown>>

    // Recommended property filter rows for a new view; saved settings take precedence.
    // Providing nonempty defaults also initially expands the property filter panel.
    initialFilterProps: string[]

    // item filter, used to filter items given the filter string
    // the default filter will do a deep search on all properties of the item
    // It's recommended to provide a custom filter for better performance, if there are many large items
    // Custom filter is used for text searches; expressions use item and util.
    itemFilter: (item: T, filter: string) => boolean | undefined
    // If not empty, view, filter, sort, column and paging settings are saved to local storage.
    stateKey: string

    // Optional: load more data when user clicks on the total count
    loadMore: () => Promise<T[]>
    onPropertyValueClick: (prop: string, value: string) => void
}

const arrayContextMenus = new WeakMap<HTMLElement, (position: { x: number, y: number }) => HTMLElement | undefined>()
let arrayShortcutsInitialized = false

function ensureArrayShortcuts() {
    if (arrayShortcutsInitialized) return
    arrayShortcutsInitialized = true
    let pointer: { x: number, y: number } | undefined
    document.addEventListener('mousemove', event => {
        pointer = { x: event.clientX, y: event.clientY }
    })
    document.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== 'f' || !pointer) return
        const target = event.target
        if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return
        const view = document.elementFromPoint(pointer.x, pointer.y)?.closest<HTMLElement>('.uu-va-selectable, .uu-va, .uu-dropdown')
        const toggleMenu = view && arrayContextMenus.get(view)
        if (!toggleMenu) return
        event.preventDefault()
        const menu = toggleMenu(pointer)
        if (menu) arrayContextMenus.set(menu, toggleMenu)
    })
}

function ensureArrayStyles() {
    const styleId = 'uu-va-styles'
    let style = document.getElementById(styleId)
    if (!style) {
        style = createElement(document.head, 'style', [], `
            .uu-va-toolbar { --uu-view-accent: #0d6efd; }
            .uu-va-view-tiles > .uu-va-toolbar { --uu-view-accent: #087f72; }
            .uu-va-view-wall > .uu-va-toolbar { --uu-view-accent: #6f42c1; }
            .uu-va-view > .uu-toggle-item.uu-is-active {
                background-color: var(--uu-view-accent);
                border-color: var(--uu-view-accent);
                color: white;
            }
            .uu-va-view-hint.input-group-text {
                color: var(--uu-view-accent);
                border-top-right-radius: 0;
                border-bottom-right-radius: 0;
            }
            .uu-va-view-controls {
                border: 1px solid var(--bs-border-color, #ced4da);
                border-left: 0;
                border-radius: 0 var(--bs-border-radius, .25rem) var(--bs-border-radius, .25rem) 0;
                min-width: 0;
            }
            .uu-va-view-controls :is(.btn, .input-group-text) {
                padding-block: calc(var(--bs-btn-padding-y, .375rem) - 1px);
            }
            .uu-va-toolbar:not(.flex-column) > .uu-va-data-toolbar:has(> .uu-va-filter-group) {
                flex-basis: 20rem;
            }
            .uu-va-selectable { position: relative; }
            .uu-va-tiles > .uu-va-selectable:hover {
                box-shadow: inset 0 0 0 9999px var(--bs-table-hover-bg, rgba(var(--bs-emphasis-color-rgb, 0, 0, 0), 0.075));
            }
            .uu-va-selection-cell { position: relative; padding-left: 3.5rem !important; }
            .uu-va-table .uu-va-selectable.uu-is-selected { outline: none; }
            .uu-va-table .uu-va-selectable.uu-is-selected::after {
                content: '';
                position: absolute;
                inset: 0;
                border: 2px solid var(--bs-primary, #0d6efd);
                box-sizing: border-box;
                pointer-events: none;
                z-index: 2;
            }
            .uu-va-select-checkbox {
                position: absolute;
                top: .5rem;
                left: .4rem;
                width: 1rem;
                height: 1rem;
                margin: 0;
                z-index: 1;
                opacity: 0;
                cursor: pointer;
            }
            .uu-va-item-menu {
                position: absolute;
                top: .25rem;
                left: 1.6rem;
                width: 1.5rem;
                height: 1.5rem;
                padding: 0;
                border: 0;
                border-radius: .2rem;
                background: transparent;
                color: inherit;
                line-height: 1;
                z-index: 1;
                opacity: 0;
                cursor: pointer;
            }
            .uu-va-item-menu:hover,
            .uu-va-item-menu:focus-visible {
                background: var(--bs-primary, #0d6efd);
                color: #fff;
                box-shadow: 0 0 0 2px rgba(var(--bs-primary-rgb, 13, 110, 253), .3);
            }
            .uu-va-selection-cell > .uu-va-select-checkbox,
            .uu-va-selection-cell > .uu-va-item-menu {
                top: 50%;
                transform: translateY(-50%);
            }
            .uu-va-selectable:hover > .uu-va-select-checkbox,
            .uu-va-selectable:hover > .uu-va-selection-cell > .uu-va-select-checkbox,
            .uu-va-selectable:hover > .uu-va-item-menu,
            .uu-va-selectable:hover > .uu-va-selection-cell > .uu-va-item-menu,
            .uu-va-item-menu:focus-visible,
            .uu-va-select-checkbox:checked,
            .uu-va-select-checkbox:focus-visible { opacity: 1; }
        `, {}, { id: styleId })
    }
    registerDomResource(style, 'uu-visualize-array', 'style', `#${styleId}`, 'array-styles')
}

function parseFilterFunctions<F extends (...args: never[]) => unknown>(
    definitions: Readonly<Record<string, F>> | undefined,
    kind: 'item method' | 'utility'
) {
    const functions = new Map<string, { label: string, fn: F }>()
    for (const [label, fn] of Object.entries<F>(definitions ?? {})) {
        const name = label.split('(', 1)[0].trim()
        if (!name) throw new TypeError(`Filter ${kind} name must not be empty`)
        if (functions.has(name)) throw new TypeError(`Duplicate filter ${kind} "${name}"`)
        functions.set(name, { label, fn })
    }
    return functions
}

type ArrayFilterOptions<T extends object> = Partial<Pick<VisualizeConfig<T>, 'itemFilter' | 'filterUtils' | 'filterItemMethods'>>

export function isFilterExpression(text: string) {
    return /\b(?:item|util)(?:\.|\[)/.test(text)
}

function createFilterContext<T extends object>(arr: T[], cfg: ArrayFilterOptions<T>) {
    const filterItemMethods = parseFilterFunctions(cfg.filterItemMethods, 'item method')
    const filterUtilityFunctions = parseFilterFunctions(cfg.filterUtils, 'utility')
    if (!filterUtilityFunctions.has('bin')) {
        filterUtilityFunctions.set('bin', { label: 'bin(value, size) or bin(value, start, size)', fn: bin })
    }
    const filterUtils = Object.fromEntries([...filterUtilityFunctions].map(([name, { fn }]) => [name, fn]))
    function validateFilterItemMethods(items: readonly T[]) {
        for (const name of filterItemMethods.keys()) {
            if (items.some(item => name in item)) {
                throw new TypeError(`Filter item method "${name}" conflicts with a data property`)
            }
        }
    }
    validateFilterItemMethods(arr)

    function getFilterItem(item: T): T {
        if (filterItemMethods.size === 0) return item
        const methods = new Map([...filterItemMethods].map(([name, { fn }]) =>
            [name, fn.bind(undefined, item)] as const))
        return new Proxy(item, {
            get: (target, property) => typeof property === 'string' && methods.has(property)
                ? methods.get(property) : Reflect.get(target, property, target)
        })
    }
    function predicate(text: string) {
        if (isFilterExpression(text)) {
            const evaluate = new Function('item', 'util', `"use strict"; return (${text})`) as (item: T, util: typeof filterUtils) => unknown
            return (item: T) => Boolean(evaluate(getFilterItem(item), filterUtils))
        }
        const terms = text.split(' ')
        return (item: T) => terms.every(term => cfg.itemFilter?.(item, term) ?? (tu.fuzzyFind(item, term, false) !== null))
    }
    return {predicate, filterUtils, filterItemMethods, filterUtilityFunctions, getFilterItem, validateFilterItemMethods}
}

export function filterArray<T extends object>(items: T[], text: string, options: ArrayFilterOptions<T> = {}) {
    const query = text.trim()
    return query ? items.filter(createFilterContext(items, options).predicate(query)) : items
}

export function visualizeArray<T extends object>(arr: T[], cfg: Partial<VisualizeConfig<T>> = {}): HTMLDivElement {
    if (arr.length === 0) {
        return createElement(null, 'div', ['uu-va', 'uu-va-empty', 'uu-is-empty', 'alert', 'alert-info', 'mb-0'], 'Data is empty.')
    }
    const {predicate, filterUtils, filterItemMethods, filterUtilityFunctions, getFilterItem, validateFilterItemMethods} = createFilterContext(arr, cfg)
    ensureArrayStyles()

    // helper functions
    const toArrow = (s: string) => s === 'asc' ? '⬆️' : '⬇️'
    const builtIns = {
        table: { title: 'Table', icon: 'fa-table' },
        tile: { title: 'Tile', icon: 'fa-grip-horizontal' },
        wall: { title: 'Wall', icon: 'fa-image' }
    }
    const renderStyles = cfg.renderStyles ?? ['table', 'tile', 'wall']
    const customViews = new Map<string, CustomView<T>>()
    for (const custom of cfg.customViews ?? []) {
        if (!custom.id.trim() || Object.hasOwn(builtIns, custom.id) || customViews.has(custom.id)) {
            throw new TypeError(`Invalid or duplicate custom view id: "${custom.id}"`)
        }
        customViews.set(custom.id, custom)
    }
    const viewIds = [...renderStyles, ...customViews.keys()]
    if (!viewIds.length) throw new TypeError('visualizeArray requires at least one view')
    const rawIndexProp = cfg.rawIndexProp ?? '#'
    const actionProp = cfg.actionProp ?? ''
    const selectedIndexes = new Set<number>()
    const selectionElements = new Map<number, HTMLElement>()
    let activeContextMenu: { menu: HTMLElement, toggle: () => HTMLElement | undefined } | undefined

    function associateContextMenu(button: HTMLElement, actions: () => DropdownAction[]) {
        const toggleDropdown = associateDropdownActions(button, actions)
        const toggleMenu = (position?: { x: number, y: number }) => {
            if (activeContextMenu?.menu.isConnected && activeContextMenu.toggle !== toggleDropdown) {
                activeContextMenu.toggle()
            }
            const menu = toggleDropdown(position)
            activeContextMenu = menu ? { menu, toggle: toggleDropdown } : undefined
            if (menu) {
                button.focus({ preventScroll: true })
                arrayContextMenus.set(menu, toggleMenu)
            }
            return menu
        }
        button.onclick = event => {
            event.stopPropagation()
            toggleMenu()
        }
        return toggleMenu
    }

    // persist state
    const state = tu.createObservableState(cfg.stateKey || null, {
        sortBy: (cfg.sortBy || []) as VisualizeConfig<T>['sortBy'],
        sortHistory: [] as VisualizeConfig<T>['sortBy'][],
        randomSort: false,
        filter: cfg.filter || '',
        pageSize: cfg.pageSize,
        currentPage: 0,
        propertyFilterExpanded: (cfg.initialFilterProps?.length ?? 0) > 0,
        stackedToolbars: false,
        renderStyle: viewIds[0],
        tableProps: undefined as string[] | undefined,
        tileProps: undefined as string[] | undefined,
        wallProps: undefined as string[] | undefined,
    }, () => { })

    if (!viewIds.includes(state.renderStyle)) state.renderStyle = viewIds[0]
    if (cfg.onFilterChange && cfg.filter !== undefined && state.filter !== cfg.filter) {
        state.filter = cfg.filter
        state.currentPage = 0
    }

    // get prop value
    function getPropValue(item: T, prop: string, index: number) {
        if (prop === rawIndexProp) {
            return index + 1
        }
        if (prop === actionProp) {
            return `action #${index + 1}`
        }
        return tu.getDataProperty(item, prop, cfg.flattenNestedObjects)
    }

    function getActiveViewRenderOption() {
        if (state.renderStyle === 'table') return cfg.tableRenderOption
        if (state.renderStyle === 'tile') return cfg.tileRenderOption
        return cfg.wallRenderOption
    }

    function getItemActions(item: T, index: number) {
        const actions = (typeof cfg.itemActions === 'function') ? cfg.itemActions(item, index) : (cfg.itemActions || {})
        const defaultActions = cfg.noDefaultActions ? {} : {
            raw: () => showJsonResult(`Raw data (index: ${index})`, item)
        }
        return {...defaultActions, ...actions}
    }

    async function runItemAction(name: string, action: () => unknown) {
        try {
            await action()
        } catch (error) {
            console.error(`item action "${name}" failed`, error)
            const message = error instanceof Error ? error.message : String(error)
            const content = createElement(null, 'pre', ['text-danger', 'overflow-auto'], message)
            showDialog(`Error executing action "${name}"`, content)
        }
    }

    function createActionArea(item: T, index: number) {
        const allActions = getItemActions(item, index)
        const container = createElement(null, 'div', ['uu-va-actions', 'd-flex', 'gap-2'])
        for (const [name, action] of Object.entries(allActions)) {
            const btn = createElement(container, 'a', ['uu-va-action', 'me-2'], name)
            btn.style.cursor = 'pointer'
            btn.onclick = async (event) => {
                event.stopPropagation()
                await runItemAction(name, () => action(item, index))
            }
        }
        return container
    }

    const generalPropFormatter = (item: T, prop: string, dataIndex: number) => {
        const value = getPropValue(item, prop, dataIndex)
        if (typeof value === 'object' && value !== null) {
            // return createJsonView(JSON.stringify(value, null, 2))
            return tu.stringify(value)
        } else if (prop === actionProp) {
            // create action buttons
            return createActionArea(item, dataIndex)
        } else {
            return `${value}`
        }
    }

    // returns an html element for the given prop of the given item
    function renderPropValue(item: T, prop: string, index: number) {
        const viewOption = getActiveViewRenderOption()
        // now render the property, try formatters until getting a non-undefined result
        const formatterFallbackChain = [
            viewOption?.propOptions?.[prop]?.formatter,
            viewOption?.propFormatter,
            cfg.renderOption?.propOptions?.[prop]?.formatter,
            cfg.renderOption?.propFormatter,
            generalPropFormatter
        ]
        let value = undefined
        for (const formatter of formatterFallbackChain) {
            if (!formatter) continue
            value = formatter(item, prop, index)
            if (value !== undefined) break
        }
        // wrap string with html element
        if (typeof value === 'string') {
            value = createFoldedString(value, cfg.stringFoldThreshold??120)
        }
        // value is HTML element now
        const element = value as HTMLElement
        element.classList.add('uu-va-value')
        if (state.renderStyle === 'table') element.classList.add('uu-va-table-value')
        else if (state.renderStyle === 'tile') element.classList.add('uu-va-tile-value')
        else element.classList.add('uu-va-wall-value')

        // get style in the same way
        const styleFallbackChain = [
            () => viewOption?.propOptions?.[prop]?.style,
            viewOption?.propStyle,
            () => cfg.renderOption?.propOptions?.[prop]?.style,
            cfg.renderOption?.propStyle
        ]
        const mergedStyle = {} as Partial<CSSStyleDeclaration>
        for (const styleGetter of styleFallbackChain) {
            if (!styleGetter) continue
            const style = styleGetter(item, prop, index)
            if (style !== undefined) {
                Object.assign(mergedStyle, style)
                break
            }
        }
        
        Object.assign(element.style, mergedStyle)

        // onclick: execute onclick chain backwards until one handler returns true
        const onClickFallbackChain = [
            viewOption?.propOptions?.[prop]?.onClick,
            viewOption?.onPropClick,
            cfg.renderOption?.propOptions?.[prop]?.onClick,
            cfg.renderOption?.onPropClick
        ].filter(v => !!v)
        if (onClickFallbackChain.length > 0) {
            element.onclick = (evt) => {
                evt.stopPropagation()
                if (window.getSelection()?.toString()) return
                for (const onClickHandler of onClickFallbackChain) {
                    if (!onClickHandler) continue
                    const handled = onClickHandler(item, prop, index)
                    if (handled !== false) break
                }
            }
            element.style.cursor = 'pointer'
        }

        return element
    }

    function hasDifferentValues(prop: string) {
        if (arr.length < 2) return false
        const firstValue = tu.stringify(getPropValue(arr[0], prop, 0))
        return arr.some((item, index) => tu.stringify(getPropValue(item, prop, index)) !== firstValue)
    }

    function calculateProps() {
        const allProps = tu.dataProperties(arr, cfg.flattenNestedObjects)
        const presentationProps = cfg.renderOption?.props ?? []
        const allPropsWithRaw = [
            rawIndexProp,
            ...presentationProps,
            ...allProps.filter(p => !presentationProps.includes(p)),
            actionProp
        ].filter(v => !!v) as string[]
        let meaningfulProps = allProps
        const hideUniformProps = cfg.hideUniformProps ?? true
        if (hideUniformProps && arr.length > 1) {
            meaningfulProps = allProps.filter(hasDifferentValues)
        }
        const meaningfulPropsWithRaw = [
            rawIndexProp,
            ...presentationProps,
            ...meaningfulProps.filter(p => !presentationProps.includes(p)),
            actionProp
        ].filter(v => !!v) as string[]

        return { allPropsWithRaw, meaningfulPropsWithRaw }
    }

    let { allPropsWithRaw, meaningfulPropsWithRaw } = calculateProps()

    // properties used to construct visible props
    // presentation props should be put before other props but after raw index prop

    function getVisibleProps() {
        const stateProps = state.renderStyle === 'table' ? state.tableProps : state.renderStyle === 'tile' ? state.tileProps : state.wallProps
        if (stateProps) return stateProps
        const viewOption = getActiveViewRenderOption()
        const props = viewOption?.props || cfg.renderOption?.props || meaningfulPropsWithRaw
        return actionProp && !props.includes(actionProp) ? [...props, actionProp] : props
    }

    function renderItem(item: T, index: number) {
        const viewOption = getActiveViewRenderOption()
        const itemFormatterFallbackChain = [
            viewOption?.itemFormatter,
            cfg.renderOption?.itemFormatter
        ].filter(v => !!v) as ((item: T, dataIndex: number, props: string[]) => HTMLElement)[]
        for (const itemFormatter of itemFormatterFallbackChain) {
            const r = itemFormatter(item, index, getVisibleProps())
            if (r) return r
        }
    }

    function getItemStyle(item: T, index: number) {
        const viewOption = getActiveViewRenderOption()
        const itemStyleFallbackChain = [
            viewOption?.itemStyle,
            cfg.renderOption?.itemStyle
        ].filter(v => !!v) as ((item: T, dataIndex: number) => Partial<CSSStyleDeclaration>)[]
        let style = undefined
        for (const itemStyleGetter of itemStyleFallbackChain) {
            style = itemStyleGetter(item, index)
            if (style) break
        }
        return style
    }

    function getSelectedItems(): T[] {
        return [...selectedIndexes]
            .map(index => arr[index])
            .filter((item): item is T => item !== undefined)
    }

    function syncItemSelection(element: HTMLElement, index: number) {
        const selected = selectedIndexes.has(index)
        element.setAttribute('aria-selected', `${selected}`)
        element.classList.toggle('uu-is-selected', selected)
        element.classList.toggle('table-primary', state.renderStyle === 'table' && selected)
        const checkbox = element.querySelector<HTMLInputElement>('.uu-va-select-checkbox')
        if (checkbox) checkbox.checked = selected
        if (state.renderStyle !== 'table') {
            if (selected) {
                if (element.dataset.uuUnselectedOutline === undefined) {
                    element.dataset.uuUnselectedOutline = element.style.outline
                    element.dataset.uuUnselectedOutlineOffset = element.style.outlineOffset
                }
                element.style.outline = '3px solid var(--bs-primary, #0d6efd)'
                element.style.outlineOffset = '-3px'
            } else if (element.dataset.uuUnselectedOutline !== undefined) {
                element.style.outline = element.dataset.uuUnselectedOutline
                element.style.outlineOffset = element.dataset.uuUnselectedOutlineOffset || ''
                delete element.dataset.uuUnselectedOutline
                delete element.dataset.uuUnselectedOutlineOffset
            }
        }
    }

    function syncSelection() {
        for (const [index, element] of selectionElements) {
            syncItemSelection(element, index)
        }
    }

    function attachItemClickHandler(item: T, index: number, element: HTMLElement) {
        const viewOption = getActiveViewRenderOption()
        const onItemClickFallbackChain = [
            viewOption?.onItemClick,
            cfg.renderOption?.onItemClick
        ].filter(v => !!v) as NonNullable<RenderOption<T>['onItemClick']>[]
        element.classList.add('uu-va-selectable')
        let checkboxHost = element
        if (element instanceof HTMLTableRowElement) {
            checkboxHost = element.cells[0] || element.insertCell()
            checkboxHost.classList.add('uu-va-selection-cell')
        }
        const checkbox = createElement(null, 'input', ['uu-va-select-checkbox'], '', {}, { type: 'checkbox' })
        checkbox.setAttribute('aria-label', `Select item ${index + 1}`)
        checkboxHost.prepend(checkbox)
        checkbox.onclick = event => event.stopPropagation()
        checkbox.onchange = () => {
            if (checkbox.checked) selectedIndexes.add(index)
            else selectedIndexes.delete(index)
            syncSelection()
        }
        const menuButton = createElement(null, 'button', ['uu-va-item-menu'], fa('fa-ellipsis-v'), {}, {
            type: 'button',
            title: 'Item actions',
        })
        menuButton.setAttribute('aria-label', `Actions for item ${index + 1}`)
        menuButton.setAttribute('aria-haspopup', 'menu')
        checkbox.after(menuButton)
        const toggleItemMenu = associateContextMenu(menuButton, () => {
            if (!selectedIndexes.has(index)) {
                selectedIndexes.clear()
                selectedIndexes.add(index)
                syncSelection()
            }
            return getContextMenuActions('item')
        })
        arrayContextMenus.set(element, toggleItemMenu)
        selectionElements.set(index, element)
        syncItemSelection(element, index)
        element.addEventListener('click', async evt => {
            evt.stopPropagation()
            const target = evt.target
            if (target instanceof Element && target.closest('a, button, input, select, textarea, label')) return
            if (globalThis.getSelection?.()?.toString()) return
            if (evt.ctrlKey) {
                if (selectedIndexes.has(index)) selectedIndexes.delete(index)
                else selectedIndexes.add(index)
            } else {
                const deselect = selectedIndexes.size === 1 && selectedIndexes.has(index)
                selectedIndexes.clear()
                if (!deselect) selectedIndexes.add(index)
            }
            syncSelection()
            for (const onItemClickHandler of onItemClickFallbackChain) {
                const handled = await onItemClickHandler(item, index)
                if (handled !== false) break
            }
        })
    }

    function compareSelectedItems() {
        const selected = [...selectedIndexes]
            .map(index => ({ item: arr[index], index }))
            .filter((entry): entry is { item: T, index: number } => entry.item !== undefined)
        if (selected.length < 2) {
            return showDialog('Compare Selected Items', 'Select at least two items first.', { actions: ['Close'] })
        }
        const objects = selected.map(({ item, index }) => ({ name: `Item ${index + 1}`, obj: item }))
        const comparisons = tu.compareObjects(objects)
        const rows = comparisons.map(comparison => Object.fromEntries<string | boolean>([
            ['prop', comparison.prop],
            ['allSame', comparison.allSame],
            ...comparison.values.map(({ name, value }): [string, string] => [name, value]),
        ]))
        const content = createElement(null, 'div', ['uu-va-compare'])
        content.appendChild(visualizeArray(rows, {
            stateKey: 'uu-comparison-result-table',
            initialFilterProps: ['allSame'],
            renderStyles: ['table'],
            rawIndexProp: '',
            hideUniformProps: false,
            renderOption: { props: ['prop', 'allSame', ...objects.map(({ name }) => name)] },
            tableRenderOption: {
                itemFormatter: (item, dataIndex, props) => {
                    const row = createElement(null, 'tr', ['uu-va-table-row', 'uu-va-compare-row'])
                    for (const prop of props) {
                        const value = comparisons[dataIndex].values.find(value => value.name === prop)
                        const cell = createElement(row, 'td', ['uu-va-table-cell', value ? 'uu-va-compare-value' : prop === 'prop' ? 'uu-va-compare-name' : 'uu-va-compare-all-same'])
                        if (value && !comparisons[dataIndex].allSame) {
                            const color = `hsl(${value.valueIndex * 137.508 % 360}, 70%, 93%)`
                            cell.style.backgroundColor = color
                            cell.style.setProperty('--bs-table-bg', color)
                        }
                        const text = createFoldedString(String(item[prop]), cfg.stringFoldThreshold ?? 120)
                        text.classList.add('uu-va-value', 'uu-va-table-value')
                        cell.appendChild(text)
                    }
                    return row
                },
            },
        }))
        return showDialog('Compare Selected Items', content, {
            actions: ['Close'],
            style: { minWidth: '70vw', maxWidth: '90vw', maxHeight: '80vh' }
        })
    }

    function tableRenderer(startIndex: number, endIndex: number) {
        const table = createElement(null, 'table', ['uu-va-table', 'table', 'table-bordered', 'table-hover', 'mb-0'])
        const tbody = createElement(table, 'tbody', ['uu-va-table-body'])
        const sortBy = state.sortBy || []

        // thead
        const thead = createElement(table, 'thead', ['uu-va-table-head', 'bg-light'])
        const tr = createElement(thead, 'tr', ['uu-va-table-head-row'])
        for (const prop of getVisibleProps()) {
            const th = createElement(tr, 'th', ['uu-va-table-head-cell'])
            createElement(th, 'span', ['uu-va-sort-label'], prop)
            const i = sortBy.findIndex(s => s.prop === prop)
            if (i >= 0) {
                const s = sortBy[i]
                createElement(th, 'span', ['uu-va-sort-order'], toArrow(s.order))
                if (sortBy.length > 1) {
                    createElement(th, 'span', ['uu-va-sort-order'], `${i + 1}`, { verticalAlign: 'super', fontSize: '0.8em' })
                }
            }

            th.style.cursor = 'pointer'
            th.style.userSelect = 'none'
            th.onclick = () => {
                const s = state.sortBy?.find(s => s.prop === prop)
                if (s) {
                    if (s.order === 'asc') {
                        state.sortBy = [{ prop, order: 'desc' }]
                    } else if (s.order === 'desc') {
                        state.sortBy = []
                    }
                } else {
                    state.sortBy = [{ prop, order: 'asc' }]
                }
                sortAndPage()
            }
        }

        for (let i = startIndex; i < endIndex; i++) {
            let tr = renderItem(data[i].item, data[i].index)
            if (!tr) {
                // create row in the default way
                tr = createElement(null, 'tr', ['uu-va-table-row'], '', getItemStyle(data[i].item, data[i].index))
                for (const [j, prop] of getVisibleProps().entries()) {
                    const td = createElement(tr, 'td', ['uu-va-table-cell'])
                    const element = renderPropValue(data[i].item, prop, data[i].index)
                    td.appendChild(element)
                }
                tr.classList.add('uu-va-table-row')
            }
            attachItemClickHandler(data[i].item, data[i].index, tr)
            tbody.appendChild(tr)
        }
        return table
    }

    function tileRenderer(startIndex: number, endIndex: number) {
        const container = createElement(null, 'div', ['uu-va-tiles'], '', {
            display: 'grid',
            gap: '10px',
            gridTemplateColumns: 'repeat(auto-fill, minmax(18rem, 1fr))',
            ...cfg.tileRenderOption?.containerStyle
        })

        for (let i = startIndex; i < endIndex; i++) {
            const item = data[i].item
            const dataIndex = data[i].index
            let card = renderItem(data[i].item, data[i].index)
            if (!card) {
                card = createElement(null, 'div', ['uu-va-tile', 'card', 'p-1'], '')

                const header = cfg.tileRenderOption?.header ? cfg.tileRenderOption.header(item) : createHeader('gray')
                if (header) {
                    header.classList.add('uu-va-tile-header')
                    card.appendChild(header)
                }

                // const cardBody = createElement(card, 'div', ['card-body', 'd-flex', 'flex-column', 'gap-2'])
                for (const [j, prop] of getVisibleProps().entries()) {
                    if (!getPropValue(item, prop, dataIndex)) continue
                    const row = createElement(card, 'div', ['uu-va-tile-row'])
                    if (!cfg.tileRenderOption?.hidePropName && prop !== actionProp) {
                        createElement(row, 'span', ['uu-va-tile-name'], `${prop}: `, { opacity: '0.35' })
                    }
                    card.classList.add('uu-va-tile')
                    createElement(row, 'span', ['uu-va-tile-value'], renderPropValue(item, prop, dataIndex))
                }
            }
            const style = getItemStyle(item, dataIndex)
            Object.assign(card.style, style || {})
            container.appendChild(card)
            attachItemClickHandler(data[i].item, data[i].index, card)
        }
        return container
    }

    function wallRenderer(startIndex: number, endIndex: number) {
        const wallOption = cfg.wallRenderOption
        const imageWidth = wallOption?.imageWidth || '200px'
        const rowGap = wallOption?.rowGap || '6px'
        const container = createElement(null, 'div', ['uu-va-wall'], '', {
            columnWidth: imageWidth,
            columnGap: rowGap
        })

        for (let i = startIndex; i < endIndex; i++) {
            const item = data[i].item
            const dataIndex = data[i].index

            const imgUrl = wallOption?.imageUrl(item, dataIndex) ?? ''

            // wrapper needs relative positioning for the overlay
            const wrapper = createElement(container, 'div', ['uu-va-wall-item'], '', {
                position: 'relative',
                overflow: 'hidden',
                lineHeight: '0',
                marginBottom: rowGap
            })
            Object.assign(wrapper.style, getItemStyle(item, dataIndex) || {})

            const img = createElement(wrapper, 'img', ['uu-va-wall-image'], '', {
                width: '100%',
                height: 'auto',
                display: 'block'
            }) as HTMLImageElement
            img.src = imgUrl
            img.loading = 'lazy'

            // semi-transparent hover overlay listing visible prop values
            const overlay = createElement(wrapper, 'div', ['uu-va-wall-overlay'], '', {
                position: 'absolute',
                bottom: '0',
                left: '0',
                right: '0',
                background: 'rgba(0,0,0,0.65)',
                color: '#fff',
                padding: '4px 6px',
                fontSize: '0.75em',
                lineHeight: '1.4',
                opacity: '0',
                transition: 'opacity 0.2s',
                overflowY: 'auto',
                maxHeight: '60%'
            })
            for (const prop of getVisibleProps()) {
                const val = getPropValue(item, prop, dataIndex)
                if (val === undefined || val === null) continue
                const row = createElement(overlay, 'div', ['uu-va-wall-row'])
                createElement(row, 'span', ['uu-va-wall-name'], `${prop}: `, { fontWeight: 'bold', opacity: '0.75' })
                createElement(row, 'span', ['uu-va-wall-value'], renderPropValue(item, prop, dataIndex))
            }

            wrapper.addEventListener('mouseenter', () => { overlay.style.opacity = '1' })
            wrapper.addEventListener('mouseleave', () => { overlay.style.opacity = '0' })

            attachItemClickHandler(item, dataIndex, wrapper)
        }
        return container
    }

    function getRenderer() {
        return state.renderStyle === 'table' ? tableRenderer : state.renderStyle === 'tile' ? tileRenderer : wallRenderer
    }

    // data flows through: allData -> text filter -> property filter -> sort/render
    const allData = arr.map((item, index) => ({item, index}))
    let textFilteredData = allData
    let filteredData = allData
    let data = allData
    let pageReady = false
    const customContent = new Map<string, HTMLElement>()
    const pager = new Pager(data.length, state.pageSize && state.pageSize > 0 ? state.pageSize : Infinity, (page, pageSize) => {
        state.currentPage = page
        // Zero survives JSON serialization and distinguishes disabled paging from an unset default.
        state.pageSize = pageSize === Infinity ? 0 : pageSize
        renderPage()
    })
    const pagerElem = pager.getElement()

    // overall dom
    const view = createElement(null, 'div', ['uu-va'])
    const toolbar = createElement(view, 'div', ['uu-va-toolbar', 'd-flex', 'flex-wrap', 'gap-1', 'mb-2'])
    const dataToolbar = createElement(toolbar, 'div', ['uu-va-data-toolbar', 'd-flex', 'flex-grow-1', 'align-items-center', 'gap-1'])
    const viewToolbar = createElement(toolbar, 'div', ['uu-va-view-toolbar', 'd-flex'])
    createElement(viewToolbar, 'span', ['uu-va-view-hint', 'input-group-text'], fa('fa-eye'), {}, { title: 'View settings' })
    const viewControls = createElement(viewToolbar, 'div', ['uu-va-view-controls', 'd-flex', 'flex-grow-1', 'flex-wrap', 'gap-1', 'px-1'])
    const views = [...renderStyles.map(style => builtIns[style]), ...customViews.values()]
    const viewToggle = createToggleBar(views.map(v => fa(v.icon)), viewIds.indexOf(state.renderStyle), index => {
        if (state.renderStyle === viewIds[index]) return
        state.renderStyle = viewIds[index]
        renderView()
    })
    viewToggle.querySelectorAll('button').forEach((button, index) => {
        button.title = button.ariaLabel = views[index].title
    })
    viewToggle.classList.add('uu-va-view', 'flex-shrink-0')
    if (views.length > 1) dataToolbar.appendChild(viewToggle)
    const filterGroup = createElement(dataToolbar, 'div', ['uu-va-filter-group', 'input-group', 'flex-grow-1'], '', { minWidth: '0' })
    createElement(filterGroup, 'span', ['uu-va-filter-hint', 'input-group-text'], fa('fa-filter'))
    const filter = createElement(filterGroup, 'input', ['uu-va-filter', 'form-control'], '', {
        flex: '1 1 auto', width: '1%', minWidth: '0',
        borderRadius: '0'
    }, { spellcheck: false, ariaLabel: 'Filter' })
    let expressionProperties = tu.dataProperties(arr, cfg.flattenNestedObjects)
    const getExpressionSuggestions = () => ({
        properties: expressionProperties,
        flattenNestedObjects: cfg.flattenNestedObjects,
        itemMethods: filterItemMethods,
        utilities: filterUtilityFunctions,
    })
    createExpressionEditControl(filter, getExpressionSuggestions)
    const filterToggle = createElement(filterGroup, 'button', ['uu-btn', 'uu-va-filter-toggle', 'input-group-text', 'gap-1'], fa('fa-sliders-h'), {}, {
        type: 'button', ariaLabel: 'Property filters'
    })
    const filterArrow = fa('fa-caret-down')
    filterToggle.appendChild(filterArrow)
    const counts = createElement(filterGroup, 'span', ['uu-va-count', 'input-group-text'])
    const loadMoreBtn = createElement(dataToolbar, 'button', ['uu-btn', 'uu-va-load-more', 'btn', 'btn-outline-secondary'], fa('fa-plus'))
    const optionBtn = createElement(null, 'button', ['uu-btn', 'uu-va-options', 'btn', 'btn-outline-secondary', 'ms-auto', 'align-self-center'], fa('fa-bars'), {}, {
        type: 'button', title: 'Options', ariaLabel: 'Options', ariaHasPopup: 'menu'
    })
    function syncToolbarLayout() {
        toolbar.classList.toggle('flex-column', state.stackedToolbars)
        const menuHost = state.stackedToolbars ? dataToolbar : toolbar
        menuHost.appendChild(optionBtn)
    }
    syncToolbarLayout()

    const igPropSelector = createElement(viewControls, 'div', ['uu-va-props', 'input-group', 'w-auto', 'flex-shrink-0'])
    const propSelectorBtn = createElement(igPropSelector, 'button', ['uu-btn', 'uu-va-props-btn', 'btn', 'btn-outline-secondary'], fa('fa-columns'))
    const igSort = createElement(viewControls, 'div', ['uu-va-sort', 'input-group', 'w-auto', 'flex-shrink-0'])
    const sortBtn = createElement(igSort, 'button', ['uu-btn', 'uu-va-sort-btn', 'btn', 'btn-outline-secondary'], fa('fa-list-ol'), {}, {
        title: 'Sort settings', ariaLabel: 'Sort settings', ariaHasPopup: 'dialog'
    })
    const sortHint = createElement(igSort, 'button', ['uu-btn', 'uu-va-sort-hint', 'input-group-text'], '', {}, {
        type: 'button', title: 'Sort history', ariaLabel: 'Sort history', ariaHasPopup: 'menu'
    })
    pagerElem.classList.add('uu-va-pager', 'ms-auto')
    viewControls.appendChild(pagerElem)
    const filterError = createElement(view, 'div', ['uu-va-filter-error', 'text-danger'], '', {}, { role: 'alert' })
    const propertyFilterArea = createElement(view, 'div', ['uu-va-pf', 'mb-1'])
    syncPropertyFilterPanel()
    const dataContainer = createElement(view, 'div', ['uu-va-data'])
    const footer = createElement(view, 'div', ['uu-va-footer', 'd-flex', 'justify-content-end', 'mt-2'])
    const bottomPagerElem = pager.createView()
    bottomPagerElem.classList.add('uu-va-pager')
    footer.appendChild(bottomPagerElem)

    const propertyKey = cfg.stateKey && cfg.persistPropertyFilters !== false ? `${cfg.stateKey}:property-filter` : ''
    const propertyFilter = new PropertyFilter<T>(propertyFilterArea, allData.map(v => v.item), propertyKey, {
        initialProperties: cfg.initialFilterProps,
        flattenNestedObjects: cfg.flattenNestedObjects,
        expressionUtils: filterUtils,
        getExpressionItem: getFilterItem,
        expressionSuggestions: getExpressionSuggestions,
        onChange: () => applyPropertyFilter()
    })

    filter.value = state.filter || ''

    function renderView() {
        const custom = customViews.get(state.renderStyle)
        view.classList.toggle('uu-va-view-table', state.renderStyle === 'table')
        view.classList.toggle('uu-va-view-tiles', state.renderStyle === 'tile')
        view.classList.toggle('uu-va-view-wall', state.renderStyle === 'wall')
        toolbar.style.setProperty('--uu-view-accent', custom?.accentColor ?? '')
        if (custom) {
            viewToolbar.remove()
            footer.remove()
            selectionElements.clear()
            let content = customContent.get(custom.id)
            if (!content) {
                content = custom.render(filteredData.map(row => row.item), state.filter)
                customContent.set(custom.id, content)
            }
            dataContainer.replaceChildren(content)
            return
        }
        if (!viewToolbar.parentNode) {
            dataToolbar.after(viewToolbar)
            view.appendChild(footer)
        }
        propSelectorBtn.title = propSelectorBtn.ariaLabel = `Select fields for ${state.renderStyle}`
        if (pageReady) renderPage()
        else sortAndPage(state.currentPage)
    }

    function renderPage() {
        const {startIndex, endIndex} = pager.getPageRange(pager.currentPage)
        selectionElements.clear()
        dataContainer.replaceChildren()
        dataContainer.appendChild(getRenderer()(startIndex, endIndex))
    }

    function applyFilters(page = 0) {
        applyTextFilter(state.filter || '')
        applyPropertyFilter(page)
    }

    function applyTextFilter(s: string) {
        let hasFilterError = false
        filterError.textContent = ''
        s = s.trim()
        if (s === '') {
            textFilteredData = allData
        } else {
            function reportError(error: unknown) {
                if (hasFilterError) return
                hasFilterError = true
                console.error('Invalid filter', error)
                filterError.textContent = `Filter error: ${error instanceof Error ? error.message : String(error)}`
            }
            try {
                const matches = predicate(s)
                textFilteredData = allData.filter(({item}) => {
                    try {
                        return matches(item)
                    } catch (error) {
                        reportError(error)
                        return false
                    }
                })
            } catch (error) {
                reportError(error)
                textFilteredData = []
            }
        }
        propertyFilter.setItems(textFilteredData.map(v => v.item))
        filter.style.backgroundColor = hasFilterError ? '#ffcccc' : (textFilteredData.length < arr.length ? '#ccffcc' : '')
        filter.classList.toggle('uu-has-error', hasFilterError)
        view.classList.toggle('uu-has-filter', s !== '')
    }

    function applyPropertyFilter(page = 0) {
        const filteredItems = new Set(propertyFilter.getFilteredItems(textFilteredData.map(v => v.item)))
        filteredData = textFilteredData.filter(v => filteredItems.has(v.item))
        counts.replaceChildren()
        createElement(counts, 'span', ['uu-va-count-value'], `${filteredData.length} / ${arr.length}`)
        filterToggle.classList.toggle('text-success', propertyFilter.getSummary().length > 0)
        customContent.clear()
        pageReady = false
        state.currentPage = page
        renderView()
    }

    const zhCollator = new Intl.Collator('zh-Hans-CN', { sensitivity: 'base' })

    function getSortingValue(item: T, prop: string, dataIndex: number) {
        const value = cfg.getSortingValue?.(item, prop, dataIndex)
        return value === undefined ? getPropValue(item, prop, dataIndex) : value
    }

    function sortAndPage(page = 0) {
        // update sort hint
        const sortBy = state.sortBy || []
        sortHint.textContent = state.randomSort ? 'Random' : `${sortBy.map(s => `${s.prop} ${toArrow(s.order)}`).join(', ')}`
        sortHint.disabled = (state.sortHistory?.length || 0) === 0

        data = state.randomSort || sortBy.length ? filteredData.slice() : filteredData
        if (state.randomSort) {
            tu.shuffleArray(data)
        } else if (sortBy.length > 0) {
            data.sort((a, b) => {
                for (const s of sortBy) {
                    const aValue = getSortingValue(a.item, s.prop, a.index)
                    const bValue = getSortingValue(b.item, s.prop, b.index)
                    if (aValue === bValue) continue
                    let ret = 0
                    if (aValue === undefined) ret = -1
                    else if (bValue === undefined) ret = 1
                    else if (aValue === null) ret = -1
                    else if (bValue === null) ret = 1
                    else if (typeof aValue === 'number' && typeof bValue === 'number') {
                        ret = aValue - bValue
                    } else {
                        const aText = typeof aValue === 'object' ? tu.stringify(aValue) : String(aValue)
                        const bText = typeof bValue === 'object' ? tu.stringify(bValue) : String(bValue)
                        ret = zhCollator.compare(aText, bText)
                    }
                    // console.log(`"${aValue}" vs "${bValue}" => ${ret}`)
                    if (ret !== 0) {
                        ret = s.order === 'asc' ? ret : -ret
                        return ret
                    }
                }
                return 0
            })
        }
        pageReady = true
        pager.setTotalItems(data.length)
        pager.gotoPage(page)
    }

    function syncRegionExistence() {
        syncExistence(filterGroup, cfg.showFilter ?? true)
        syncExistence(igPropSelector, cfg.showPropSelector ?? true)
        syncExistence(igSort, cfg.showSortButton ?? true)
    }

    async function selectProps() {
        const r = await showSelection('visible props for ' + state.renderStyle, allPropsWithRaw, {
            initialSelection: getVisibleProps(), 
            showOrder: true,
            selectionPresets: [{
                label: 'Select differing props',
                select: () => allPropsWithRaw.filter(prop => prop === rawIndexProp || prop === actionProp || hasDifferentValues(prop))
            }],
            styleModifier: (item, elem) => {
                if (item === rawIndexProp) {
                    elem.style.fontWeight = 'bold'
                    elem.style.borderBottom = '2px solid blue'
                }
            }
        })
        if (r === undefined) return

        if (state.renderStyle === 'table') {
            state.tableProps = r
        } else if (state.renderStyle === 'tile') {
            state.tileProps = r
        } else {
            state.wallProps = r
        }
        renderPage()
    }

    type SortSetting = VisualizeConfig<T>['sortBy'][number]
    type SortResult = { sortBy: SortSetting[], randomSort: boolean }
    const sortLabel = (setting: SortSetting) => `${setting.prop} ${toArrow(setting.order)}`

    function sortHistoryActions(onSelect: (result: SortResult) => void): DropdownAction[] {
        return (state.sortHistory || []).map(history => ({
            name: history.map(sortLabel).join(', '),
            action: () => onSelect({
                sortBy: history.map(setting => ({ ...setting })),
                randomSort: false
            })
        }))
    }

    function showSortDialog() {
        return showDialog<SortResult>('Sort By', undefined, {
            actions: ['History', 'Random', 'OK', 'Cancel'],
            softDismissable: true,
            style: { width: '80vw' }
        }, (elements, finish) => {
            let sortBy = (state.sortBy || []).map(setting => ({ ...setting }))
            let randomSort = state.randomSort
            const container = createElement(elements.contentArea, 'div', ['uu-va-sort-dialog', 'd-flex', 'flex-column'])
            const statusBar = createElement(container, 'div', ['uu-va-sort-status', 'form-control', 'd-flex', 'align-items-center'])
            createElement(statusBar, 'span', ['me-2', 'text-primary'], 'Sort:', { flexShrink: '0' })
            const selectedItems = new DraggableSortedContainer(statusBar, {
                emptyText: '(none)',
                showOrder: true,
                interactive: true,
                removable: false,
                onChange: labels => {
                    const previous = sortBy
                    sortBy = labels
                        .map(label => previous.find(setting => sortLabel(setting) === label))
                        .filter((setting): setting is SortSetting => setting !== undefined)
                    updateUI()
                }
            })
            selectedItems.root.classList.add('uu-va-sort-selected')
            const toolbar = createElement(container, 'div', ['uu-va-sort-toolbar', 'input-group', 'my-2'])
            const filter = createElement(toolbar, 'input', ['uu-va-sort-filter', 'form-control'], '', {}, { placeholder: 'Filter' })
            const properties = createElement(container, 'div', ['uu-va-sort-props', 'd-flex', 'overflow-auto', 'flex-wrap', 'gap-2', 'p-2'])
            const propertyButtons = new Map<string, { button: HTMLButtonElement, order: HTMLElement }>()
            const historyButton = elements.buttons['History']

            associateDropdownActions(historyButton, () => sortHistoryActions(finish))

            function updateUI() {
                selectedItems.setStrings(sortBy.map(sortLabel))
                for (const [prop, elements] of propertyButtons) {
                    const setting = sortBy.find(item => item.prop === prop)
                    elements.button.classList.toggle('btn-primary', !!setting)
                    elements.button.classList.toggle('btn-outline-secondary', !setting)
                    elements.order.textContent = setting ? toArrow(setting.order) : ''
                }
                const randomButton = elements.buttons['Random']
                randomButton.classList.toggle('btn-warning', randomSort)
                randomButton.classList.toggle('btn-outline-secondary', !randomSort)
                randomButton.replaceChildren(fa('fa-random'), document.createTextNode(` Random: ${randomSort ? 'On' : 'Off'}`))
                historyButton.disabled = (state.sortHistory?.length || 0) === 0
                historyButton.replaceChildren(fa('fa-history'), document.createTextNode(' History'))
            }

            for (const prop of allPropsWithRaw) {
                const button = createElement(properties, 'button', ['uu-btn', 'uu-va-sort-prop', 'btn', 'btn-outline-secondary', 'd-inline-flex', 'align-items-center', 'gap-1'], '', {
                    minWidth: '100px'
                }) as HTMLButtonElement
                createElement(button, 'span', ['uu-va-sort-prop-name'], prop)
                const order = createElement(button, 'span', ['uu-va-sort-prop-order'], '', { minWidth: '1.5em' })
                propertyButtons.set(prop, { button, order })
                button.onclick = () => {
                    const index = sortBy.findIndex(setting => setting.prop === prop)
                    if (index < 0) sortBy.push({ prop, order: 'asc' })
                    else if (sortBy[index].order === 'asc') sortBy[index] = { prop, order: 'desc' }
                    else sortBy.splice(index, 1)
                    updateUI()
                }
            }
            filter.oninput = () => {
                const value = filter.value.toLowerCase()
                for (const [prop, elements] of propertyButtons) {
                    elements.button.style.display = prop.toLowerCase().includes(value) ? '' : 'none'
                }
            }
            elements.buttons['Random'].onclick = () => {
                randomSort = !randomSort
                updateUI()
            }
            elements.buttons['OK'].onclick = () => finish({ sortBy, randomSort })
            elements.buttons['Cancel'].onclick = () => finish()
            updateUI()
            try { filter.focus({ preventScroll: true }) } catch { filter.focus() }
        })
    }

    function applySortResult(r: SortResult) {
        for (const sortBy of [
            state.randomSort ? [] : (state.sortBy || []),
            r.randomSort ? [] : r.sortBy
        ]) {
            if (sortBy.length === 0) continue
            const key = JSON.stringify(sortBy)
            state.sortHistory = [
                sortBy.map(setting => ({ ...setting })),
                ...(state.sortHistory || []).filter(history => JSON.stringify(history) !== key)
            ].slice(0, 5)
        }
        state.sortBy = r.sortBy
        state.randomSort = r.randomSort
        sortAndPage()
    }
    associateDropdownActions(sortHint, () => sortHistoryActions(applySortResult))
    sortBtn.onclick = async () => {
        const r = await showSortDialog()
        if (r !== undefined) applySortResult(r)
    }
    propSelectorBtn.onclick = () => selectProps()

    function syncPropertyFilterPanel() {
        const expanded = state.propertyFilterExpanded
        propertyFilterArea.style.display = expanded ? '' : 'none'
        propertyFilterArea.classList.toggle('uu-is-active', expanded)
        filterToggle.setAttribute('aria-expanded', String(expanded))
        filterToggle.title = expanded ? 'Hide property filters' : 'Show property filters'
        filterArrow.classList.toggle('fa-rotate-180', expanded)
    }
    filterToggle.onclick = () => {
        state.propertyFilterExpanded = !state.propertyFilterExpanded
        syncPropertyFilterPanel()
    }

    filter.addEventListener('keydown', (e) => {
        if (!e.defaultPrevented && !e.isComposing && e.keyCode !== 229 && e.key === 'Enter' && !e.shiftKey) {
            const changed = state.filter !== filter.value
            state.filter = filter.value
            applyFilters()
            if (changed) cfg.onFilterChange?.(state.filter)
        }
    })

    const dataActions: DropdownAction[] = [
        { name: 'Charts', action: async () => {
            const info = tu.getPropStat(arr, cfg.flattenNestedObjects)
            const content = await renderDataInsights(info, cfg.onPropertyValueClick)
            showDialog<string>('Charts', content)
        } },
        { name: 'View Original Data', action: () => showJsonResult('Original Data', arr) }
    ]
    const viewActions: DropdownAction[] = [
        { name: 'Select Props', action: selectProps },
        { name: 'Change Page Size', action: async () => {
            const v = await prompt('Page Size', 'Enter number of items per page (enter 0 or negative number to disable paging)', `${state.pageSize ?? 20}`)
            if (v) {
                const n = parseInt(v)
                if (!isNaN(n)) {
                    pager.setPageSize(n > 0 ? n : Infinity)
                    pager.gotoPage(0)
                }
            }
        } }
    ]
    function getContextMenuActions(mode: 'options' | 'item' = 'options'): DropdownAction[] {
        if (customViews.has(state.renderStyle)) return dataActions
        const selectionControls: DropdownAction[] = [
            { name: 'Select All', action: () => {
                for (const { index } of data) selectedIndexes.add(index)
                syncSelection()
            } },
            { name: 'Invert Selection', action: () => {
                for (const { index } of data) {
                    if (selectedIndexes.has(index)) selectedIndexes.delete(index)
                    else selectedIndexes.add(index)
                }
                syncSelection()
            } },
            { name: 'Clear Selection', action: () => {
                selectedIndexes.clear()
                syncSelection()
            } }
        ]
        const itemActions: DropdownAction[] = []
        const selectionActions: DropdownAction[] = []
        if (selectedIndexes.size > 0) {
            if (selectedIndexes.size === 1) {
                const index = [...selectedIndexes][0]
                const item = arr[index]
                for (const [name, action] of Object.entries(getItemActions(item, index))) {
                    itemActions.push({ name, action: () => runItemAction(name, () => action(item, index)) })
                }
            }
            for (const [name, action] of Object.entries(cfg.multiItemActions || {})) {
                selectionActions.push({ name, action: () => runItemAction(name, () => action(getSelectedItems())) })
            }
            if (selectedIndexes.size >= 2) {
                selectionActions.push({ name: 'Compare Selected Items', action: () => compareSelectedItems() })
            }
        }
        const sections = mode === 'item'
            ? [itemActions, [...selectionControls, ...selectionActions]]
            : [selectionControls, [...itemActions, ...selectionActions]]
        if (mode === 'options') {
            sections.unshift([
                ...dataActions, ...viewActions,
                { name: state.stackedToolbars ? 'Move View Toolbar Inline' : 'Move View Toolbar Below', action: () => {
                    state.stackedToolbars = !state.stackedToolbars
                    syncToolbarLayout()
                } }
            ])
        }
        const entries: DropdownAction[] = []
        for (const section of sections) {
            if (section.length === 0) continue
            if (entries.length > 0) entries.push({ separator: true })
            entries.push(...section)
        }
        return entries
    }
    const toggleContextMenu = associateContextMenu(optionBtn, getContextMenuActions)
    arrayContextMenus.set(view, toggleContextMenu)
    ensureArrayShortcuts()

    // Load More button
    if (!cfg.loadMore) {
        loadMoreBtn.style.display = 'none'
    } else {
        loadMoreBtn.onclick = async (e) => {
            e.preventDefault()
            view.classList.add('uu-is-loading')
            try {
                const moreData = await withUI(() => cfg.loadMore!(), 'Loading more data...')
                if (moreData && moreData.length > 0) {
                    validateFilterItemMethods(moreData)
                    // Update arr with new data
                    arr.push(...moreData)
                    // Recreate allData and reapply filters
                    allData.length = 0
                    arr.forEach((item, index) => allData.push({ item, index }));
                    ({ allPropsWithRaw, meaningfulPropsWithRaw } = calculateProps());
                    expressionProperties = tu.dataProperties(arr, cfg.flattenNestedObjects)
                    applyFilters()
                } else {
                    loadMoreBtn.disabled = true
                }
            } catch (error) {
                console.error('Failed to load more data:', error)
                alert('加载数据失败: ' + error)
            } finally {
                view.classList.remove('uu-is-loading')
            }
        }
    }

    // logic start here
    syncRegionExistence()
    applyFilters(state.currentPage)
    return view
}