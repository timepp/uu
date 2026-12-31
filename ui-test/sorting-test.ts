import { visualizeArray, type VisualizeConfig } from '../src/uu-visualize-array.ts'
import { DraggableSortedContainer } from '../src/uu-dnd.ts'
import { showSelection } from '../src/uu-selection.ts'

export async function runSortedLayoutTests() {
    const host = document.createElement('div')
    document.body.appendChild(host)
    let checks = 0
    let dialog: HTMLDialogElement | undefined
    function assert(condition: boolean, name: string) {
        if (!condition) throw new Error(name)
        checks++
    }
    function required<E extends HTMLElement>(root: ParentNode, selector: string): E {
        const element = root.querySelector<E>(selector)
        if (!element) throw new Error(`Missing ${selector}`)
        return element
    }
    function checkStatus(status: HTMLElement, selected: HTMLElement, name: string) {
        const bounds = status.getBoundingClientRect()
        const selectedBounds = selected.getBoundingClientRect()
        const padding = parseFloat(getComputedStyle(status).paddingRight)
        assert(Math.abs(selectedBounds.right - (bounds.right - padding - status.clientLeft)) <= 1, `${name}: selected items fill the remaining row width`)
        assert(selected.scrollWidth <= selected.clientWidth, `${name}: two short fields have no horizontal overflow`)
    }
    try {
        const view = visualizeArray([{ fileSize: 1, artist: 'a' }], {
            sortBy: [{ prop: 'fileSize', order: 'desc' }, { prop: 'artist', order: 'asc' }]
        })
        host.appendChild(view)
        required(view, '.uu-va-sort-btn').click()
        dialog = required(document, 'dialog:has(.uu-va-sort-dialog)')
        await new Promise(requestAnimationFrame)
        checkStatus(required(dialog, '.uu-va-sort-status'), required(dialog, '.uu-va-sort-selected'), 'Sort dialog')
        required(dialog, '.uu-dialog-close').click()
        const result = showSelection('Selected items', ['fileSize', 'artist'], { initialSelection: ['fileSize', 'artist'] })
        dialog = required(document, 'dialog:has(.uu-selection)')
        await new Promise(requestAnimationFrame)
        checkStatus(required(dialog, '.uu-selection-status'), required(dialog, '.uu-selection-selected'), 'Selection dialog')
        required(dialog, '.uu-dialog-close').click()
        await result
        dialog = undefined

        const status = document.createElement('div')
        status.className = 'd-flex'
        status.style.width = '200px'
        host.appendChild(status)
        const selected = new DraggableSortedContainer(status)
        selected.setStrings(Array.from({ length: 10 }, (_, index) => `Long selected field ${index}`))
        await new Promise(requestAnimationFrame)
        assert(selected.root.clientWidth === 200 && selected.root.scrollWidth > 200, 'Many fields scroll inside the available width')
        const chip = required(selected.root, '.uu-dnd-item')
        assert(chip.scrollWidth <= chip.clientWidth, 'Overflow preserves complete chip labels')
        return { checks }
    } finally {
        dialog?.querySelector<HTMLButtonElement>('.uu-dialog-close')?.click()
        host.remove()
    }
}

export function runSortingTests() {
    const items = [
        { id: 'a', status: 'completed', score: 10, nested: { value: 10 } },
        { id: 'b', status: 'running', score: 2, nested: { value: 2 } },
        { id: 'c', status: 'pending', score: 0, nested: { value: 0 } },
    ]
    type Item = typeof items[number]
    const statusOrder: Record<string, number> = { pending: 0, running: 2, completed: 10 }
    let checks = 0

    function create(config: Partial<VisualizeConfig<Item>> = {}) {
        return visualizeArray(items, {
            renderStyles: ['table'],
            renderOption: { props: ['id', 'status', 'score'] },
            ...config,
        })
    }

    function assertOrder(view: HTMLElement, expected: string, name: string) {
        const actual = Array.from(view.querySelectorAll('.uu-va-table-row'))
            .map(row => row.querySelector('.uu-va-table-cell')?.textContent)
            .join(',')
        if (actual !== expected) {
            throw new Error(`${name}: expected ${expected}, got ${actual}`)
        }
        checks++
    }

    const view = create({
        sortBy: [{ prop: 'status', order: 'asc' }],
        getSortingValue: (item, prop, dataIndex) => {
            if (items[dataIndex] !== item) throw new Error('dataIndex must be the original index')
            return prop === 'status' ? statusOrder[item.status] : undefined
        },
    })
    assertOrder(view, 'c,b,a', 'custom numeric keys including zero')
    const sortButton = view.querySelector<HTMLButtonElement>('.uu-va-sort-btn')
    if (!sortButton?.querySelector('.fa-sliders') || sortButton.textContent?.trim() !== '') {
        throw new Error('Sort settings must use an icon without visible text')
    }
    checks++
    if (sortButton.getAttribute('aria-haspopup') !== 'dialog' || sortButton.getAttribute('aria-label') !== 'Sort settings') {
        throw new Error('Sort settings must identify its dialog for assistive technology')
    }
    checks++
    const statusHeader = () => {
        const header = Array.from(view.querySelectorAll<HTMLElement>('.uu-va-table-head-cell'))
            .find(cell => cell.querySelector('.uu-va-sort-label')?.textContent === 'status')
        if (!header) throw new Error('Missing status header')
        return header
    }
    statusHeader().click()
    assertOrder(view, 'a,b,c', 'header descending')
    statusHeader().click()
    assertOrder(view, 'a,b,c', 'header clearing restores original order')
    statusHeader().click()
    assertOrder(view, 'c,b,a', 'header ascending')
    if (!view.querySelector('.uu-va-table-row')?.textContent?.includes('pending')) {
        throw new Error('Custom keys must not change displayed values')
    }
    checks++

    assertOrder(create({
        sortBy: [{ prop: 'score', order: 'asc' }],
    }), 'c,b,a', 'default numeric sorting')
    assertOrder(create({
        sortBy: [{ prop: 'score', order: 'asc' }],
        getSortingValue: () => undefined,
    }), 'c,b,a', 'undefined falls back to property value')
    assertOrder(create({
        sortBy: [{ prop: 'status', order: 'asc' }],
        getSortingValue: item => item.id === 'c' ? '' : item.id,
    }), 'c,a,b', 'custom string keys including empty string')
    assertOrder(create({
        sortBy: [{ prop: 'status', order: 'asc' }, { prop: 'score', order: 'desc' }],
        getSortingValue: (_item, prop) => prop === 'status' ? 0 : undefined,
    }), 'a,b,c', 'multi-column sorting with fallback')
    assertOrder(create({
        flattenNestedObjects: true,
        sortBy: [{ prop: 'nested.value', order: 'asc' }],
        getSortingValue: () => undefined,
    }), 'c,b,a', 'nested property fallback')
    const specialItems = [
        { id: 'a', nested: { value: 2 }, 'nested.value': 1 },
        { id: 'b', nested: { value: 1 }, 'nested.value': 2 },
    ]
    function specialView(prop: string) {
        return visualizeArray(specialItems, {
            flattenNestedObjects: true,
            renderStyles: ['table'],
            renderOption: { props: ['id', 'nested.value', '["nested.value"]'] },
            sortBy: [{ prop, order: 'asc' }],
        })
    }
    const nestedView = specialView('nested.value')
    assertOrder(nestedView, 'b,a', 'nested and literal dotted keys sort independently')
    const cells = Array.from(nestedView.querySelector('.uu-va-table-row')?.querySelectorAll('.uu-va-table-cell') || [])
    if (cells.slice(0, 3).map(cell => cell.textContent).join(',') !== 'b,1,2') {
        throw new Error('Nested and literal dotted keys must display distinct values')
    }
    checks++
    assertOrder(specialView('["nested.value"]'), 'a,b', 'quoted literal paths sort by their own values')
    assertOrder(create({
        sortBy: [{ prop: '#', order: 'desc' }],
        getSortingValue: () => undefined,
    }), 'c,b,a', 'raw index fallback')
    assertOrder(create({
        filter: 'item.score > 0',
        sortBy: [{ prop: 'status', order: 'asc' }],
        getSortingValue: (item, prop, dataIndex) => {
            if (items[dataIndex] !== item) throw new Error('Filtered index must remain original')
            return prop === 'status' ? statusOrder[item.status] : undefined
        },
    }), 'b,a', 'original indexes after filtering')
    assertOrder(create({
        getSortingValue: () => { throw new Error('Unsorted views must not request sort keys') },
    }), 'a,b,c', 'no sorting')
    if (items.map(item => item.id).join(',') !== 'a,b,c') {
        throw new Error('Sorting must not reorder the original array')
    }
    checks++

    const objectItems = [
        { id: 'c', value: { toString: 'serialized function', rank: 3 } },
        { id: 'a', value: { toString: 'serialized function', rank: 1 } },
        { id: 'b', value: { toString: 'serialized function', rank: 2 } },
    ]
    const stateKey = `uu-object-sort-test:${crypto.randomUUID()}`
    function createObjectView() {
        return visualizeArray(objectItems, {
            stateKey,
            renderStyles: ['table'],
            renderOption: { props: ['id', 'value'] },
        })
    }
    function valueHeader(view: HTMLElement) {
        const header = Array.from(view.querySelectorAll<HTMLElement>('.uu-va-table-head-cell'))
            .find(cell => cell.querySelector('.uu-va-sort-label')?.textContent === 'value')
        if (!header) throw new Error('Missing value header')
        return header
    }
    function assertIndicator(view: HTMLElement, expected: string, name: string) {
        const actual = valueHeader(view).querySelector('.uu-va-sort-order')?.textContent || ''
        if (actual !== expected) throw new Error(`${name}: unexpected sort indicator ${actual}`)
        checks++
    }
    try {
        const objectView = createObjectView()
        valueHeader(objectView).click()
        assertOrder(objectView, 'a,b,c', 'Objects with non-callable toString sort by serialized contents')
        assertIndicator(objectView, '\u2b06\ufe0f', 'Object sorting updates the ascending indicator')
        const restored = createObjectView()
        assertOrder(restored, 'a,b,c', 'Saved object sorting restores without throwing')
        assertIndicator(restored, '\u2b06\ufe0f', 'Saved object sorting restores the indicator')
        valueHeader(objectView).click()
        assertOrder(objectView, 'c,b,a', 'Object sorting supports descending header clicks')
        assertIndicator(objectView, '\u2b07\ufe0f', 'Object sorting updates the descending indicator')
        valueHeader(objectView).click()
        assertOrder(objectView, 'c,a,b', 'Clearing object sorting restores original order')
        assertIndicator(objectView, '', 'Clearing object sorting removes the indicator')
        assertOrder(visualizeArray([
            { id: 'b', value: Object.setPrototypeOf({ rank: 2 }, null) },
            { id: 'a', value: Object.setPrototypeOf({ rank: 1 }, null) },
        ], {
            renderStyles: ['table'],
            renderOption: { props: ['id', 'value'] },
            sortBy: [{ prop: 'value', order: 'asc' }],
        }), 'a,b', 'Objects without a prototype sort without primitive coercion')
    } finally {
        localStorage.removeItem(stateKey)
    }
    return { passed: checks }
}

export async function runSortHistoryTests() {
    const stateKey = `uu-sort-history-test:${crypto.randomUUID()}`
    const items = [{ id: 'a', score: 10 }, { id: 'b', score: 2 }, { id: 'c', score: 0 }]
    let checks = 0
    const host = document.createElement('div')
    document.body.appendChild(host)
    function create(config: Partial<VisualizeConfig<typeof items[number]>> = {}) {
        const view = visualizeArray(items, {
            stateKey,
            pageSize: 2,
            renderStyles: ['table'],
            renderOption: { props: ['id', 'score'] },
            ...config,
        })
        host.appendChild(view)
        return view
    }

    function required<E extends HTMLElement>(root: ParentNode, selector: string): E {
        const element = root.querySelector<E>(selector)
        if (!element) throw new Error(`Missing ${selector}`)
        return element
    }
    function assert(condition: boolean, message: string) {
        if (!condition) throw new Error(message)
        checks++
    }
    function order(view: HTMLElement) {
        return Array.from(view.querySelectorAll('.uu-va-table-row'))
            .map(row => row.querySelector('.uu-va-table-cell')?.textContent).join(',')
    }
    function openDialog(view: HTMLElement) {
        required(view, '.uu-va-sort-btn').click()
        return required<HTMLDialogElement>(document, 'dialog:has(.uu-va-sort-dialog)')
    }
    function action(dialog: HTMLElement, label: string) {
        const button = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.uu-dialog-action'))
            .find(button => button.textContent?.trim() === label)
        if (!button) throw new Error(`Missing dialog action ${label}`)
        button.click()
    }
    const settle = () => new Promise<void>(resolve => queueMicrotask(resolve))
    try {
        const view = create()
        const hint = required<HTMLButtonElement>(view, '.uu-va-sort-hint')
        assert(hint.textContent === 'Natural order', 'Unsorted items show the natural order summary')
        assert(hint.disabled, 'Empty history must disable the summary')
        hint.click()
        assert(!document.querySelector('.uu-dropdown'), 'Empty history must not open a menu')

        let dialog = openDialog(view)
        required(dialog, '.uu-va-sort-prop:has(.uu-va-sort-prop-name)').click()
        action(dialog, 'Cancel')
        await settle()
        assert(hint.disabled && order(view) === 'a,b', 'Cancel must preserve sorting and history')

        dialog = openDialog(view)
        const scoreButton = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.uu-va-sort-prop'))
            .find(button => button.querySelector('.uu-va-sort-prop-name')?.textContent === 'score')
        if (!scoreButton) throw new Error('Missing score property')
        scoreButton.click()
        action(dialog, 'OK')
        await settle()
        assert(!hint.disabled && order(view) === 'c,b', 'Confirmed sorting must enable quick selection')

        dialog = openDialog(view)
        const descendingButton = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.uu-va-sort-prop'))
            .find(button => button.querySelector('.uu-va-sort-prop-name')?.textContent === 'score')
        if (!descendingButton) throw new Error('Missing score property')
        descendingButton.click()
        action(dialog, 'OK')
        await settle()
        assert(order(view) === 'a,b', 'Dialog must still apply descending sorting')

        hint.click()
        const labels = Array.from(document.querySelectorAll('.uu-dropdown-item')).map(item => item.textContent)
        hint.click()
        dialog = openDialog(view)
        action(dialog, 'History')
        const dialogLabels = Array.from(dialog.querySelectorAll('.uu-dropdown-item')).map(item => item.textContent)
        assert(JSON.stringify(labels) === JSON.stringify(dialogLabels) && labels.length === 2,
            'Toolbar and dialog must offer the same history in the same order')
        required(dialog, '.uu-dropdown-item:nth-child(2)').click()
        await settle()
        assert(!dialog.isConnected && order(view) === 'c,b', 'Dialog history must apply immediately')

        dialog = openDialog(view)
        action(dialog, 'Random: Off')
        action(dialog, 'OK')
        await settle()
        const nextPage = Array.from(view.querySelectorAll<HTMLButtonElement>('.uu-va-pager button'))
            .find(button => button.textContent === '>')
        if (!nextPage) throw new Error('Missing next page button')
        nextPage.click()
        hint.click()
        required(document, '.uu-dropdown-item').click()
        assert(order(view) === 'c,b' && hint.textContent !== 'Random',
            'Quick selection must turn off random sorting and return to the first page')
        assert(!document.querySelector('.uu-dropdown'), 'Selecting history must close the menu')

        const restored = create()
        const restoredHint = required<HTMLButtonElement>(restored, '.uu-va-sort-hint')
        assert(!restoredHint.disabled && order(restored) === 'c,b', 'Quick sorting and history must persist')
        restoredHint.click()
        assert(document.querySelectorAll('.uu-dropdown-item').length === 2, 'History must stay deduplicated')
        restoredHint.click()
        for (const source of ['initial', 'header']) {
            localStorage.removeItem(stateKey)
            const previousView = create(source === 'initial' ? { sortBy: [{ prop: 'score', order: 'asc' }] } : {})
            if (source === 'header') {
                const header = Array.from(previousView.querySelectorAll<HTMLElement>('.uu-va-table-head-cell'))
                    .find(cell => cell.querySelector('.uu-va-sort-label')?.textContent === 'score')
                if (!header) throw new Error('Missing score header')
                header.click()
            }
            const previousHint = required<HTMLButtonElement>(previousView, '.uu-va-sort-hint')
            const previousLabel = previousHint.textContent
            assert(previousHint.disabled, `${source} sorting starts outside history`)
            dialog = openDialog(previousView)
            const button = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.uu-va-sort-prop'))
                .find(button => button.querySelector('.uu-va-sort-prop-name')?.textContent === 'score')
            if (!button) throw new Error('Missing score property')
            button.click()
            action(dialog, 'OK')
            await settle()
            previousHint.click()
            const entries = document.querySelectorAll<HTMLElement>('.uu-dropdown-item')
            assert(entries.length === 2 && entries[1].textContent === previousLabel,
                `Changing ${source} sorting must retain its previous setting`)
            entries[1].click()
            assert(order(previousView) === 'c,b', `Previous ${source} sorting must be restorable`)
        }
        for (const mode of ['clear', 'random']) {
            localStorage.removeItem(stateKey)
            const previousView = create({ sortBy: [{ prop: 'score', order: 'asc' }] })
            const previousHint = required<HTMLButtonElement>(previousView, '.uu-va-sort-hint')
            const previousLabel = previousHint.textContent
            dialog = openDialog(previousView)
            if (mode === 'random') {
                action(dialog, 'Random: Off')
            } else {
                const button = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.uu-va-sort-prop'))
                    .find(button => button.querySelector('.uu-va-sort-prop-name')?.textContent === 'score')
                if (!button) throw new Error('Missing score property')
                button.click()
                button.click()
            }
            action(dialog, 'OK')
            await settle()
            previousHint.click()
            const entries = document.querySelectorAll<HTMLElement>('.uu-dropdown-item')
            assert(entries.length === 1 && entries[0].textContent === previousLabel,
                `${mode} sorting must retain the previous property sort`)
            entries[0].click()
            assert(order(previousView) === 'c,b', `Previous sorting must be restorable after ${mode}`)
        }
        return { passed: checks }
    } finally {
        host.remove()
        localStorage.removeItem(stateKey)
    }
}
