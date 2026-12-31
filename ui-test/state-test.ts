import { filterArray, visualizeArray, type VisualizeConfig } from '../src/uu-visualize-array.ts'

export async function runStateTests() {
    const stateKey = `uu-state-test:${crypto.randomUUID()}`
    const items = Array.from({ length: 12 }, (_, index) => ({
        id: index + 1,
        group: index % 2 ? 'odd' : 'even',
    }))
    type Item = typeof items[number]
    const host = document.createElement('div')
    document.body.appendChild(host)
    let checks = 0

    function assert(condition: boolean, name: string) {
        if (!condition) throw new Error(name)
        checks++
    }

    function element<E extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) {
        const result = root.querySelector<E>(selector)
        if (!result) throw new Error(`Missing test element: ${selector}`)
        return result
    }

    function create(data = items, config: Partial<VisualizeConfig<Item>> = {}) {
        const view = visualizeArray(data, {
            stateKey,
            pageSize: 3,
            renderStyles: ['table'],
            renderOption: { props: ['id', 'group'] },
            ...config,
        })
        host.replaceChildren(view)
        return view
    }

    function firstId(view: HTMLElement) {
        return view.querySelector('.uu-va-table-row .uu-va-table-cell')?.textContent
    }

    const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0))

    async function chooseOption(view: HTMLElement, name: string) {
        element(view, '.uu-va-options').click()
        await tick()
        const action = Array.from(document.querySelectorAll<HTMLElement>('.uu-dropdown-item'))
            .find(item => item.textContent === name)
        if (!action) throw new Error(`Missing option: ${name}`)
        action.click()
    }

    async function setSize(view: HTMLElement, size: string, menu = false) {
        if (menu) {
            await chooseOption(view, 'Change Page Size')
        } else {
            element(view, '.uu-pager-size').click()
        }
        const input = element<HTMLInputElement>(document, '.uu-prompt-input')
        input.value = size
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        await tick()
    }

    try {
        let view = create(items, { renderStyles: ['table', 'tile'] })
        assert(getComputedStyle(element(view, '.uu-va-toolbar')).flexDirection === 'row', 'View toolbar defaults to inline')
        element(view, '.uu-pager-next').click()
        element(view, '.uu-pager-next').click()
        const row = element(view, '.uu-va-table-row')
        const checkbox = element<HTMLInputElement>(row, '.uu-va-select-checkbox')
        checkbox.click()
        await chooseOption(view, 'Move View Toolbar Below')
        await chooseOption(view, 'Move View Toolbar Inline')
        const controls = element(view, '.uu-va-view-toolbar')
        const dataToolbar = element(view, '.uu-va-data-toolbar')
        assert(controls.previousElementSibling === dataToolbar && controls.nextElementSibling === element(view, '.uu-va-options'), 'Inline view controls follow the filter and precede Options')
        view.style.width = 'max-content'
        const filterHeight = element(view, '.uu-va-filter-group').offsetHeight
        assert(controls.offsetHeight === filterHeight, 'Inline view toolbar matches the filter height')
        assert(controls.firstElementChild === element(view, '.uu-va-props'), 'Fields lead the view toolbar directly')
        view.style.removeProperty('width')
        view.querySelectorAll<HTMLElement>('.uu-va-view button').forEach(button => button.style.transition = 'none')
        const accent = () => getComputedStyle(element(view, '.uu-va-view .uu-is-active')).backgroundColor
        const tableAccent = accent()
        assert(element(view, '.uu-va-table-row') === row && checkbox.checked, 'Changing layout keeps the rendered page and selection')
        element(view, '.uu-va-view button:last-child').click()
        assert(accent() !== tableAccent, 'The active view button retains its own accent')
        element(view, '.uu-va-view button:first-child').click()
        view = create()
        assert(getComputedStyle(element(view, '.uu-va-toolbar')).flexDirection === 'row', 'Recreation restores side-by-side toolbars')
        await chooseOption(view, 'Move View Toolbar Below')
        assert(element(view, '.uu-va-data-toolbar').lastElementChild === element(view, '.uu-va-options'), 'Stacked layout keeps Options at the end of the data row')
        assert(getComputedStyle(element(view, '.uu-va-toolbar')).flexDirection === 'column', 'View toolbar moves below the data toolbar')
        assert(firstId(view) === '7', 'Recreation restores the current page')
        assert(element(view, '.uu-pager-status').textContent === '3 / 4', 'Pager matches restored rows')

        view = create(items.slice(0, 4))
        assert(getComputedStyle(element(view, '.uu-va-toolbar')).flexDirection === 'column', 'Recreation preserves the stacked layout')
        assert(firstId(view) === '4', 'Shrinking data clamps to the last page')
        view = create()
        assert(firstId(view) === '4', 'Clamped page is persisted')

        element(view, '.uu-va-filter-toggle').click()
        view = create()
        assert(element(view, '.uu-va-pf').style.display !== 'none', 'Expanded filter panel is restored')
        assert(element(view, '.uu-va-pf').classList.contains('uu-is-active'), 'Expanded panel class is restored')
        assert(element(view, '.uu-va-filter-toggle').getAttribute('aria-expanded') === 'true', 'Toggle reflects the restored expanded panel')
        element(view, '.uu-va-filter-toggle').click()
        assert(element(view, '.uu-va-filter-toggle').getAttribute('aria-expanded') === 'false', 'Toggle reflects collapse immediately')
        view = create()
        assert(element(view, '.uu-va-pf').style.display === 'none', 'Collapsed filter panel is restored')

        await setSize(view, '2')
        view = create()
        assert(view.querySelectorAll('.uu-va-table-row').length === 2, 'Pager page size is persisted')
        assert(element(view, '.uu-pager-status').textContent === '1 / 6', 'Page size change resets the page')
        await setSize(view, '0')
        view = create()
        assert(view.querySelectorAll('.uu-va-table-row').length === 12, 'Disabled paging overrides configured page size')
        assert(JSON.parse(localStorage.getItem(stateKey) || '{}').pageSize === 0, 'Disabled paging uses a serializable sentinel')

        await setSize(view, '4', true)
        view = create()
        assert(view.querySelectorAll('.uu-va-table-row').length === 4, 'Menu page size is persisted')
        await setSize(view, '-1', true)
        view = create()
        assert(view.querySelectorAll('.uu-va-table-row').length === 12, 'Menu can persist disabled paging')

        await setSize(view, '3')
        element(view, '.uu-pager-next').click()
        element(view, '.uu-va-table-head-cell').click()
        assert(element(view, '.uu-pager-status').textContent === '1 / 4', 'Header sorting resets pager state')
        view = create()
        assert(firstId(view) === '1', 'Sorting reset persists')

        element(view, '.uu-pager-next').click()
        const filter = element<HTMLInputElement>(view, '.uu-va-filter')
        filter.value = 'item.id > 6'
        filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        assert(firstId(view) === '7', 'Text filtering resets to the first result page')
        element(view, '.uu-pager-next').click()
        view = create()
        assert(firstId(view) === '10', 'Page restoration happens after text filtering')
        assert(element(view, '.uu-pager-status').textContent === '2 / 2', 'Filtered pager is restored')

        const saved = localStorage.getItem(stateKey)
        create([])
        assert(localStorage.getItem(stateKey) === saved, 'Empty input leaves saved state untouched')

        localStorage.setItem(stateKey, JSON.stringify({ pageSize: 3, currentPage: 1 }))
        localStorage.setItem(`${stateKey}:property-filter`, JSON.stringify({
            properties: ['group'],
            filters: { group: ['odd'] },
        }))
        view = create()
        assert(firstId(view) === '8', 'Page restoration happens after property filtering')
        const customViews = [{
            id: 'summary', title: 'Summary', icon: 'fa-chart-bar',
            render(matches: Item[]) {
                const summary = document.createElement('output')
                summary.textContent = matches.map(item => item.id).join(',')
                return summary
            }
        }]
        view = create(items, { customViews })
        element(view, '.uu-va-view button:last-child').click()
        const summary = element(view, 'output')
        assert(summary.textContent === '2,4,6,8,10,12', 'Custom view receives all property matches across pages')
        assert(!view.querySelector('.uu-va-view-toolbar, .uu-pager, .uu-va-footer'), 'Custom view owns its controls and paging')
        element(view, '.uu-va-view button:first-child').click()
        assert(firstId(view) === '8', 'Returning from a custom view preserves the built-in page')
        element(view, '.uu-va-view button:last-child').click()
        assert(element(view, 'output') === summary, 'Custom view keeps its own state between switches')
        view = create(items, { customViews })
        assert(element(view, 'output').textContent === summary.textContent, 'Recreation restores the custom view')
        const customFilter = element<HTMLInputElement>(view, '.uu-va-filter')
        customFilter.value = 'item.id > 4'
        customFilter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        assert(element(view, 'output').textContent === '6,8,10,12', 'Custom view combines text and property filters')
        element(view, '.uu-pf-value').click()
        assert(element(view, 'output').textContent === '5,6,7,8,9,10,11,12', 'Changing property filters refreshes the custom view')
        view = create()
        assert(firstId(view) === '5', 'A missing custom view falls back to the first available view')
        assert(element(view, '.uu-pager-status').textContent === '1 / 3', 'Filtering in a custom view resets the built-in page')

        view = create(items, {
            stateKey: '',
            sortBy: [{ prop: 'id', order: 'desc' }],
            customViews: [{
                id: 'nested', title: 'Nested', icon: 'fa-star',
                render: matches => visualizeArray(matches, {
                    renderStyles: ['table'], renderOption: { props: ['id'] }, pageSize: 5
                })
            }]
        })
        assert(firstId(view) === '12', 'Built-in view applies descending sort')
        element(view, '.uu-va-view button:last-child').click()
        assert(firstId(view) === '1' && view.querySelectorAll('.uu-va-table-row').length === 5, 'Nested view owns sorting and page size')
        element(view, '.uu-pager-next').click()
        assert(firstId(view) === '6', 'Nested pager advances independently')
        element(view, '.uu-va-view button:first-child').click()
        assert(firstId(view) === '12', 'Nested paging preserves the outer page and sort')

        localStorage.setItem(stateKey, JSON.stringify({ pageSize: 2 }))
        view = create()
        assert(view.querySelectorAll('.uu-va-table-row').length === 2, 'Legacy state restores without new fields')
        assert(firstId(view) === '1', 'Legacy state defaults to the first page')
        assert(element(view, '.uu-va-pf').style.display === 'none', 'Legacy state defaults to a collapsed panel')

        view = create(items, { stateKey: '' })
        element(view, '.uu-pager-next').click()
        element(view, '.uu-va-filter-toggle').click()
        view = create(items, { stateKey: '' })
        assert(firstId(view) === '1', 'Unkeyed views do not restore the page')
        assert(element(view, '.uu-va-pf').style.display === 'none', 'Unkeyed views do not restore panel state')

        const changes: string[] = []
        const controlled = {
            onFilterChange: (text: string) => changes.push(text),
            persistPropertyFilters: false,
        }
        localStorage.setItem(stateKey, JSON.stringify({filter: 'stale', currentPage: 2}))
        view = create(items, {...controlled, filter: ''})
        assert(firstId(view) === '1' && !changes.length, 'An explicit empty filter overrides stored text and page without notifying')
        const controlledInput = element<HTMLInputElement>(view, '.uu-va-filter')
        controlledInput.value = 'item.id === 5'
        controlledInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        assert(firstId(view) === '5' && changes.join() === 'item.id === 5', 'A committed filter notifies its owner')
        const selected = element<HTMLInputElement>(view, '.uu-va-select-checkbox')
        selected.click()
        view.setFilter('item.id >= 5')
        assert(controlledInput.value === 'item.id >= 5' && view.querySelectorAll('.uu-va-table-row').length === 3,
            'setFilter updates the existing input and rows')
        assert(element<HTMLInputElement>(view, '.uu-va-select-checkbox').checked, 'setFilter preserves selection')
        view.setFilter('item.id >= 5')
        view.setFilter('')
        assert(firstId(view) === '1' && !controlledInput.value && changes.join() === 'item.id === 5,item.id >= 5,',
            'Clearing restores the first page and only changes notify the owner')
        const empty = create([], controlled)
        empty.setFilter('test')
        empty.setFilter('test')
        assert(changes.length === 4 && changes[3] === 'test', 'Empty visualizers notify once per change')
        localStorage.removeItem(stateKey)

        const customField = {
            props: ['id', 'group', 'Inspect'],
            propOptions: { Inspect: { formatter: () => {
                const button = document.createElement('button')
                button.className = 'inspect-item'
                button.textContent = 'Inspect'
                return button
            } } },
        }
        Object.freeze(customField.props)

        async function inspectOption(view: HTMLElement) {
            element(view, '.uu-va-props-btn').click()
            await tick()
            const option = Array.from(document.querySelectorAll<HTMLElement>('.uu-selection-item'))
                .find(item => item.querySelector('.uu-selection-value')?.textContent === 'Inspect')
            if (!option) throw new Error('Missing Inspect field')
            return option
        }

        async function finishPropSelection(name: string) {
            const button = Array.from(document.querySelectorAll<HTMLElement>('.uu-dialog-action'))
                .find(item => item.textContent === name)
            if (!button) throw new Error(`Missing property selection action: ${name}`)
            button.click()
            await tick()
        }

        for (const style of ['table', 'tile', 'wall'] as const) {
            localStorage.removeItem(stateKey)
            localStorage.removeItem(`${stateKey}:property-filter`)
            const config: Partial<VisualizeConfig<Item>> = {
                renderStyles: [style],
                renderOption: customField,
                wallRenderOption: { imageUrl: () => 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' },
            }
            view = create(items, config)
            assert(!!view.querySelector('.inspect-item'), `${style}: a custom field renders its button`)
            const option = await inspectOption(view)
            assert(option.classList.contains('uu-is-selected'), `${style}: dialog reflects the custom field`)
            option.click()
            await finishPropSelection('OK')
            assert(!view.querySelector('.inspect-item'), `${style}: unchecking the field hides the button`)
            const savedProps = JSON.parse(localStorage.getItem(stateKey) || '{}')[`${style}Props`]
            assert(Array.isArray(savedProps) && !savedProps.includes('Inspect'), `${style}: hidden field is persisted`)
            const hiddenOption = await inspectOption(view)
            assert(!hiddenOption.classList.contains('uu-is-selected'), `${style}: reopening the dialog keeps the field unchecked`)
            hiddenOption.click()
            await finishPropSelection('Cancel')
            assert(!view.querySelector('.inspect-item'), `${style}: cancelling keeps the field hidden`)
            element(view, '.uu-pager-next').click()
            assert(!view.querySelector('.inspect-item'), `${style}: paging keeps the field hidden`)
            view = create(items, config)
            assert(!view.querySelector('.inspect-item'), `${style}: recreating the view keeps the field hidden`)
            const restoredOption = await inspectOption(view)
            restoredOption.click()
            await finishPropSelection('OK')
            assert(!!view.querySelector('.inspect-item'), `${style}: the custom field can be shown again`)
            await inspectOption(view)
            element(document, '.uu-selection-none').click()
            await finishPropSelection('OK')
            assert(!view.querySelector('.inspect-item'), `${style}: an empty selection hides the custom field`)
        }
        view = create(items, { stateKey: '', renderStyles: ['table', 'tile', 'wall'], renderOption: customField })
        const option = await inspectOption(view)
        option.click()
        await finishPropSelection('OK')
        const viewButtons = view.querySelectorAll<HTMLElement>('.uu-va-view .uu-toggle-item')
        viewButtons[1].click()
        assert(!!view.querySelector('.inspect-item'), 'Tile keeps its custom field visible')
        viewButtons[0].click()
        assert(!view.querySelector('.inspect-item'), 'Switching back to table keeps its custom field hidden')
        viewButtons[2].click()
        assert(!!view.querySelector('.inspect-item'), 'Wall keeps its custom field visible')

        localStorage.removeItem(stateKey)
        localStorage.removeItem(`${stateKey}:property-filter`)
        view = create(items, { initialFilterProps: ['group'] })
        assert(element(view, '.uu-va-pf').style.display !== 'none', 'Recommended filter properties initially expand the panel')
        assert(element(view, '.uu-pf-name').textContent === 'group', 'visualizeArray forwards recommended filter properties')
        assert(view.querySelectorAll('.uu-va-table-row').length === 3, 'Recommended properties do not exclude items')
        element(view, '.uu-va-filter-toggle').click()
        localStorage.setItem(`${stateKey}:property-filter`, JSON.stringify({ properties: [], filters: {} }))
        view = create(items, { initialFilterProps: ['group'] })
        assert(element(view, '.uu-va-pf').style.display === 'none', 'Saved collapsed panel overrides initial expansion')
        assert(!!view.querySelector('.uu-pf-select') && !view.querySelector('.uu-pf-name'), 'Saved empty filter properties override recommendations in visualizeArray')
        view = create(items, { stateKey: '', initialFilterProps: ['group'] })
        assert(element(view, '.uu-va-pf').style.display !== 'none' && element(view, '.uu-pf-name').textContent === 'group', 'Unkeyed views also display initial filter properties')

        const filterItems = [
            { id: 1, enabled: false, uniform: 'same', missing: undefined, item: { enabled: true } },
            { id: 2, enabled: true, uniform: 'same', missing: undefined, item: { enabled: false }, 'special key': 'sample' },
        ]
        view = visualizeArray(filterItems, { renderStyles: ['table'], renderOption: { props: ['id'] } })
        host.replaceChildren(view)
        const expressionInput = element<HTMLInputElement>(view, '.uu-va-filter')
        const typeExpression = (text: string, cursor = text.length) => {
            expressionInput.value = text
            expressionInput.setSelectionRange(cursor, cursor)
            expressionInput.dispatchEvent(new Event('input', { bubbles: true }))
        }
        const enterExpression = () => expressionInput.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', bubbles: true, cancelable: true
        }))
        typeExpression('enabled')
        assert(expressionInput.getAttribute('aria-expanded') === 'false', 'Ordinary text does not trigger property completion')
        typeExpression('item.')
        const options = Array.from(view.querySelectorAll('.uu-suggestion-option'))
        assert(options.length === 6, 'Completion includes hidden, uniform and later-item properties without synthetic columns')
        assert(options.map(option => option.textContent).join(',') === 'id,enabled,uniform,missing,item,special key', 'Options display only property names')
        typeExpression('item.ABL')
        assert(element(view, '.uu-suggestion-option').textContent === 'enabled', 'Property completion matches any position case-insensitively')
        enterExpression()
        assert(expressionInput.value === 'item.enabled', 'Substring completion inserts the full property access')
        typeExpression('item.nonexistent')
        assert(expressionInput.getAttribute('aria-expanded') === 'false', 'Unmatched property text closes suggestions')
        typeExpression('item.en > 0', 7)
        enterExpression()
        assert(expressionInput.value === 'item.enabled > 0', 'Completion replaces only the property at the cursor')
        assert(view.querySelectorAll('.uu-va-table-row').length === 2, 'Accepting completion leaves filtering uncommitted')
        enterExpression()
        assert(firstId(view) === '2', 'Explicit item access refers to the row even when it has an item property')
        typeExpression('item.en')
        enterExpression()
        enterExpression()
        assert(firstId(view) === '2', 'A bare explicit property is evaluated as an expression')
        typeExpression('item.special')
        enterExpression()
        assert(expressionInput.value === 'item["special key"]', 'Special property names use valid bracket access')
        typeExpression('enabled === true')
        enterExpression()
        assert(view.querySelectorAll('.uu-va-table-row').length === 0 && !expressionInput.classList.contains('uu-has-error'), 'Relations without explicit namespaces remain text searches')
        typeExpression('item.enabled && enabled')
        enterExpression()
        assert(view.querySelectorAll('.uu-va-table-row').length === 0, 'Bare property names have no implicit row scope')
        assert(expressionInput.classList.contains('uu-has-error'), 'Expression evaluation errors are visible')

        let utilityCalls = 0
        const utilsView = visualizeArray(filterItems, {
            renderStyles: ['table'], renderOption: { props: ['id'] },
            filterUtils: {
                'atLeast(value: number, minimum: number) // Numeric threshold': (value: number, minimum: number) => {
                    utilityCalls++
                    return value >= minimum
                },
                constant: () => true,
                'is-even': (value: number) => value % 2 === 0,
                fail: () => { throw new Error('Utility failure') },
            }
        })
        host.replaceChildren(utilsView)
        const utilsInput = element<HTMLInputElement>(utilsView, '.uu-va-filter')
        const typeUtility = (text: string, cursor = text.length) => {
            utilsInput.value = text
            utilsInput.setSelectionRange(cursor, cursor)
            utilsInput.dispatchEvent(new Event('input', { bubbles: true }))
        }
        const enterUtility = () => utilsInput.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', bubbles: true, cancelable: true
        }))
        typeUtility('util.')
        assert(Array.from(utilsView.querySelectorAll('.uu-suggestion-option')).map(option => option.textContent).join(',') === 'atLeast(value: number, minimum: number) // Numeric threshold,constant,is-even,fail,bin(value, size) or bin(value, start, size),ext(path),dateStr(date, fmt)', 'Utility completion includes custom and built-in functions')
        typeUtility('util.minimum')
        assert(utilsInput.getAttribute('aria-expanded') === 'false', 'Utility matching excludes signature parameters')
        typeUtility('util.threshold')
        assert(utilsInput.getAttribute('aria-expanded') === 'false', 'Utility matching excludes comments')
        typeUtility('util.LEA')
        enterUtility()
        assert(utilsInput.value === 'util.atLeast(' && utilsInput.selectionStart === utilsInput.value.length, 'Utility substring completion inserts an opening parenthesis and positions the cursor for arguments')
        assert(utilityCalls === 0 && utilsView.querySelectorAll('.uu-va-table-row').length === 2, 'Accepting a utility leaves filtering uncommitted')
        typeUtility('util.atLeast(item.id, 2)')
        enterUtility()
        assert(firstId(utilsView) === '2' && utilityCalls === 2, 'Utility functions receive row values and retain their closures')
        typeUtility('util.lea (item.id, 2)', 8)
        enterUtility()
        assert(utilsInput.value === 'util.atLeast(item.id, 2)', 'Completing an existing call preserves its arguments without duplicating parentheses')
        typeUtility('util.atLeast(item.ABL')
        enterUtility()
        assert(utilsInput.value === 'util.atLeast(item.enabled', 'Property completion remains available inside utility calls')
        typeUtility('util.constant()')
        enterUtility()
        assert(utilsView.querySelectorAll('.uu-va-table-row').length === 2, 'Utility-only expressions are evaluated without item access')
        typeUtility('util.even')
        enterUtility()
        assert(utilsInput.value === 'util["is-even"](', 'Special utility names use bracket access')
        typeUtility('util["is-even"](item.id)')
        enterUtility()
        assert(firstId(utilsView) === '2', 'Bracket utility calls execute correctly')
        typeUtility('util.bin(item.id, 2) === "2-4"')
        enterUtility()
        assert(firstId(utilsView) === '2' && utilsView.querySelectorAll('.uu-va-table-row').length === 1,
            'Built-in bin works alongside custom utilities')
        const paths = ['dir.v1\\archive.tar.GZ', 'dir.v1/file', 'file.', 'file'].map(path => ({path}))
        assert(filterArray(paths, 'util.ext(item.path) === "GZ"')[0] === paths[0] &&
            filterArray(paths, 'util.ext(item.path) === ""').length === 3, 'Extensions use the last dot in the filename and preserve case')
        const dates = ['2022-03-03 12:33:44.998', '2022-03-03T12:33:44.998', new Date(2022, 2, 3, 12, 33, 44, 998).getTime(),
            '2033-05', '2022-03-43T22:49', '2022-02-29', null, ''].map(date => ({date}))
        assert(filterArray(dates, 'util.dateStr(item.date, "%Y-%m-%d %H:%M:%S.%L") === "2022-03-03 12:33:44.998"').length === 3,
            'Local date strings and epoch milliseconds format identically')
        assert(filterArray(dates, 'util.dateStr(item.date, "%F") === "2033-05-01"')[0] === dates[3], 'Month-only dates start on the first local day')
        assert(filterArray(dates, 'util.dateStr(item.date, "%Y") === ""').length === 4, 'Missing and invalid dates yield empty strings')
        typeUtility('util.fail()')
        enterUtility()
        assert(utilsInput.classList.contains('uu-has-error'), 'Utility failures use the filter error indication')

        const methodItems = [
            Object.freeze({ id: 1, artist: 'unknown' }),
            Object.freeze({ id: 2, artist: 'famous' }),
        ]
        const receivedItems: typeof methodItems[number][] = []
        const methodsView = visualizeArray(methodItems, {
            renderStyles: ['table'], renderOption: { props: ['id'] },
            filterUtils: { equal: (value: number, expected: number) => value === expected },
            filterItemMethods: {
                artistIsFamous: item => item.artist === 'famous',
                'idAbove(minimum: number) // Numeric threshold': (item, minimum: number) => {
                    receivedItems.push(item)
                    return item.id > minimum
                },
                'artist-known': item => item.artist === 'famous',
                fail: () => { throw new Error('Item method failure') },
            }
        })
        host.replaceChildren(methodsView)
        const methodsInput = element<HTMLInputElement>(methodsView, '.uu-va-filter')
        const typeMethod = (text: string, cursor = text.length) => {
            methodsInput.value = text
            methodsInput.setSelectionRange(cursor, cursor)
            methodsInput.dispatchEvent(new Event('input', { bubbles: true }))
        }
        const enterMethod = () => methodsInput.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', bubbles: true, cancelable: true
        }))
        typeMethod('item.')
        const methodOptions = Array.from(methodsView.querySelectorAll('.uu-suggestion-option'))
        assert(methodOptions.map(option => option.textContent).join(',') === 'artistIsFamous,idAbove(minimum: number) // Numeric threshold,artist-known,fail,id,artist', 'Item methods precede properties and display original configuration keys')
        assert(methodOptions.slice(0, 4).every(option => !!option.querySelector('.uu-va-filter-method-icon.fa-cube')), 'Methods display method icons')
        assert(methodOptions.slice(4).every(option => !!option.querySelector('.uu-va-filter-property-icon.fa-wrench')), 'Properties display property icons')
        typeMethod('item.minimum')
        assert(methodsInput.getAttribute('aria-expanded') === 'false', 'Method matching uses names rather than signature parameters')
        typeMethod('item.threshold')
        assert(methodsInput.getAttribute('aria-expanded') === 'false', 'Method matching excludes display comments')
        typeMethod('item.FAM')
        enterMethod()
        assert(methodsInput.value === 'item.artistIsFamous(', 'Item methods use case-insensitive substring completion')
        assert(methodsView.querySelectorAll('.uu-va-table-row').length === 2, 'Accepting an item method leaves filtering uncommitted')
        typeMethod('item.artistIsFamous()')
        enterMethod()
        assert(firstId(methodsView) === '2', 'Item methods are bound to the current row')
        typeMethod('item.Above (1)', 'item.Above'.length)
        enterMethod()
        assert(methodsInput.value === 'item.idAbove(1)', 'Method completion preserves existing call arguments')
        enterMethod()
        assert(firstId(methodsView) === '2' && receivedItems[0] === methodItems[0] && receivedItems[1] === methodItems[1], 'Methods receive original frozen items followed by expression arguments')
        typeMethod('item["artist-known"]() && util.equal(item.id, 2)')
        enterMethod()
        assert(firstId(methodsView) === '2', 'Bracket methods compose with utilities and ordinary property access')
        typeMethod('item.art ("x")', 'item.art'.length)
        const artistOption = Array.from(methodsView.querySelectorAll('.uu-suggestion-option')).find(option => option.textContent === 'artist')!
        artistOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
        assert(methodsInput.value === 'item.artist ("x")', 'Property completion preserves following parentheses')
        assert(methodItems.every(item => Object.keys(item).join(',') === 'id,artist'), 'Expression methods leave original data unchanged')
        typeMethod('item.fail()')
        enterMethod()
        assert(methodsInput.classList.contains('uu-has-error'), 'Item method failures use the filter error indication')
        for (const name of ['id', 'toString']) {
            let conflict: unknown
            try {
                visualizeArray(methodItems, { filterItemMethods: { [`${name}() // Conflict`]: () => true } })
            } catch (error) {
                conflict = error
            }
            assert(conflict instanceof TypeError && conflict.message.includes(name), 'Method names conflicting with own or inherited properties are rejected')
        }
        const invalidFunctionDefinitions: Readonly<Record<string, () => boolean>>[] = [
            { '() // Empty name': () => true },
            { 'idAbove': () => true, 'idAbove(minimum: number)': () => false },
        ]
        for (const definitions of invalidFunctionDefinitions) {
            for (const config of [{ filterItemMethods: definitions }, { filterUtils: definitions }]) {
                let invalid: unknown
                try {
                    visualizeArray(methodItems, config)
                } catch (error) {
                    invalid = error
                }
                assert(invalid instanceof TypeError, 'Both registries reject empty and duplicate normalized function names')
            }
        }

        const nestedView = visualizeArray([{ nested: { 'special key': 3 } }], {
            renderStyles: ['table'], flattenNestedObjects: true
        })
        host.replaceChildren(nestedView)
        const nestedInput = element<HTMLInputElement>(nestedView, '.uu-va-filter')
        nestedInput.value = 'item.ecial'
        nestedInput.dispatchEvent(new Event('input', { bubbles: true }))
        nestedInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
        assert(nestedInput.value === 'item.nested["special key"]', 'Substring completion matches nested special path segments')
        nestedInput.value = 'util.'
        nestedInput.dispatchEvent(new Event('input', { bubbles: true }))
        assert(element(nestedView, '.uu-suggestion-option').textContent?.startsWith('bin(') === true,
            'Views without supplied utilities suggest the built-in bin')

        const loadedView = visualizeArray<{ id: number, extra?: string }>([{ id: 1 }], {
            renderStyles: ['table'], loadMore: async () => [{ id: 2, extra: 'loaded' }]
        })
        host.replaceChildren(loadedView)
        element(loadedView, '.uu-va-load-more').click()
        await tick()
        const loadedInput = element<HTMLInputElement>(loadedView, '.uu-va-filter')
        loadedInput.value = 'item.extra'
        loadedInput.dispatchEvent(new Event('input', { bubbles: true }))
        assert(element(loadedView, '.uu-suggestion-option').textContent === 'extra', 'Loading more data refreshes completion properties')
        return { passed: checks }
    } finally {
        host.remove()
        localStorage.removeItem(stateKey)
        localStorage.removeItem(`${stateKey}:property-filter`)
    }
}
