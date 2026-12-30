import { PropertyFilter } from '../src/uu-propfilter.ts'
import { visualizeArray } from '../src/uu-visualize-array.ts'

export async function runPropertyFilterTests() {
    const stateKey = `uu-propfilter-test:${crypto.randomUUID()}`
    const items = [
        { group: 'a', kind: 'x' },
        { group: 'b', kind: 'x' },
        { group: 'c', kind: 'y' },
    ]
    const host = document.createElement('div')
    document.body.appendChild(host)
    let checks = 0
    let changes = 0

    function assert(condition: boolean, name: string) {
        if (!condition) throw new Error(name)
        checks++
    }

    function create(key = stateKey, maxInlineValues = 20, initialProperties: string[] = []) {
        host.replaceChildren()
        return new PropertyFilter(host, items, key, {
            maxInlineValues,
            initialProperties,
            onChange: () => { changes++ },
        })
    }

    function row(property: string) {
        const result = Array.from(host.querySelectorAll<HTMLElement>('.uu-pf-row'))
            .find(row => row.querySelector('.uu-pf-name')?.textContent === property)
        if (!result) throw new Error(`Missing row: ${property}`)
        return result
    }

    function click(root: ParentNode, selector: string) {
        const button = root.querySelector<HTMLElement>(selector)
        if (!button) throw new Error(`Missing button: ${selector}`)
        button.click()
    }

    function choose(root: ParentNode, value: string, ctrlKey = false) {
        const button = Array.from(root.querySelectorAll<HTMLElement>('.uu-pf-value'))
            .find(button => button.textContent?.startsWith(`${value} (`))
        if (!button) throw new Error(`Missing value: ${value}`)
        button.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey }))
    }

    function selected(filter: PropertyFilter<typeof items[number]>, property = 'group') {
        return (filter.getState().filters[property] || []).join(',')
    }

    function valueOrder(root: ParentNode) {
        return Array.from(root.querySelectorAll<HTMLElement>('.uu-pf-value:not(.uu-pf-more)'))
            .slice(1).map(button => button.textContent?.split(' (')[0]).join(',')
    }

    function closeValuesDialog() {
        const dialog = document.querySelector('.uu-pf-dialog')?.closest('dialog')
        if (!dialog) throw new Error('Missing values dialog')
        click(dialog, '.uu-dialog-action')
    }

    try {
        localStorage.setItem(stateKey, JSON.stringify({ properties: ['group', 'kind'], filters: {} }))
        let filter = create()
        assert(!host.querySelector('.uu-pf-mode'), 'No mode toggle is rendered')
        assert(row('group').querySelector('.uu-pf-values')?.firstElementChild?.textContent === 'All (3)', 'All remains the first control')
        const previousChanges = changes
        choose(row('group'), 'b')
        choose(row('group'), 'a')
        assert(changes === previousChanges + 2, 'Value clicks emit onChange')
        assert(selected(filter) === 'a', 'Plain clicks replace the previous value')
        assert(filter.getFilteredItems().map(item => item.group).join(',') === 'a', 'Single selection updates filtered results')
        choose(row('group'), 'a')
        assert(selected(filter) === '', 'Clicking the selected value clears it')
        choose(row('group'), 'b', true)
        choose(row('group'), 'a', true)
        assert(selected(filter) === 'b,a', 'Ctrl-click accumulates selected values')
        assert(filter.getFilteredItems().length === 2, 'Multiple selection matches either value')
        filter = create()
        assert(selected(filter) === 'b,a', 'Multiple selected values are restored')
        choose(row('group'), 'b', true)
        assert(selected(filter) === 'a', 'Ctrl-click removes a selected value')
        choose(row('group'), 'c', true)
        choose(row('group'), 'a')
        assert(selected(filter) === 'a', 'Plain click on one of multiple selected values selects only that value')
        choose(row('group'), 'b', true)
        choose(row('group'), 'c')
        assert(selected(filter) === 'c', 'Plain click on an unselected value replaces multiple selections')
        choose(row('group'), 'All', true)
        assert(selected(filter) === '', 'All clears selections even with Ctrl')
        choose(row('kind'), 'x')
        choose(row('kind'), 'y', true)
        assert(selected(filter, 'kind') === 'x,y', 'Other rows support Ctrl multi-selection independently')
        choose(row('group'), 'b')
        assert(selected(filter, 'kind') === 'x,y', 'Selecting a value leaves other rows unchanged')
        filter = create()
        assert(selected(filter) === 'b', 'Single selected value is restored')
        choose(row('group'), 'All')
        assert(selected(filter) === '', 'All clears selection')
        filter.reset()
        assert(filter.getSummary().length === 0, 'Reset clears every row')
        filter = create(stateKey, 1)
        click(row('group'), '.uu-pf-more')
        const dialog = document.querySelector<HTMLElement>('.uu-pf-dialog-values')
        if (!dialog) throw new Error('Missing expanded values dialog')
        assert(!dialog.querySelector('.uu-pf-mode'), 'Dialog has no mode toggle')
        choose(dialog, 'b')
        choose(dialog, 'c')
        assert(selected(filter) === 'b,c', 'Dialog retains direct-click multi-selection')
        choose(dialog, 'b')
        assert(selected(filter) === 'c', 'Dialog plain click removes a selected value')
        choose(dialog, 'a')
        assert(selected(filter) === 'c,a', 'Dialog adds values without Ctrl')
        assert(row('group').querySelectorAll('.uu-pf-value.uu-is-selected').length === 2, 'Dialog changes update inline selections')
        choose(dialog, 'c', true)
        assert(selected(filter) === 'a', 'Dialog Ctrl-click removes a selected value')
        choose(dialog, 'All')
        assert(selected(filter) === '', 'Dialog All clears selection')
        choose(dialog, 'b', true)
        choose(dialog, 'a', true)
        filter = create()
        assert(selected(filter) === 'b,a', 'Dialog selections are persisted')
        closeValuesDialog()

        filter.reset()
        assert(Array.from(host.querySelectorAll('.uu-pf-row')).every(row =>
            row.querySelector('.uu-pf-values')?.lastElementChild?.classList.contains('uu-pf-more')),
            'Every row ends with more even when all values fit inline')
        click(row('group'), '.uu-pf-more')
        const sortDialog = document.querySelector<HTMLElement>('.uu-pf-dialog')
        if (!sortDialog) throw new Error('Missing sorting dialog')
        const sortChanges = changes
        click(sortDialog, '.uu-pf-sort-desc')
        assert(valueOrder(sortDialog) === 'c,b,a' && valueOrder(row('group')) === 'c,b,a',
            'Descending sort updates dialog and inline values immediately')
        assert(valueOrder(row('kind')) === 'x,y', 'Sorting one property preserves other property ordering')
        assert(changes === sortChanges, 'Sorting leaves filter results unchanged without emitting onChange')
        closeValuesDialog()
        click(row('group'), '.uu-pf-more')
        assert(document.querySelector('.uu-pf-sort-desc')?.classList.contains('active') === true,
            'Reopening the dialog restores its active sort')
        closeValuesDialog()
        filter = create(stateKey, 1)
        assert(valueOrder(row('group')) === 'c', 'Recreated filters restore sorting before applying the inline limit')
        click(row('group'), '.uu-pf-more')
        const limitedDialog = document.querySelector<HTMLElement>('.uu-pf-dialog')
        if (!limitedDialog) throw new Error('Missing limited sorting dialog')
        assert(valueOrder(limitedDialog) === 'c,b,a', 'Persisted sorting also restores in the dialog')
        choose(limitedDialog, 'c')
        click(limitedDialog, '.uu-pf-sort-asc')
        assert(valueOrder(row('group')) === 'a,c', 'Selected overflow values follow the chosen sort')
        choose(limitedDialog, 'All')
        filter.setItems([{ group: 'c', kind: 'x' }, ...items])
        click(limitedDialog, '.uu-pf-sort-count')
        assert(valueOrder(row('group')) === 'c', 'Count sorting uses current counts inline')
        assert(valueOrder(limitedDialog) === 'c,a,b', 'Count sorting uses current counts in the dialog')
        closeValuesDialog()

        localStorage.setItem(stateKey, JSON.stringify({ properties: ['group'], filters: {}, singleSelect: { removed: true } }))
        filter = create()
        assert(!('singleSelect' in filter.getState()), 'Obsolete mode state is ignored')
        choose(row('group'), 'a')
        assert(!('singleSelect' in JSON.parse(localStorage.getItem(stateKey) || '{}')), 'Saving drops obsolete mode state')
        filter = create('')
        filter.getState().properties.push('group')
        filter.render()
        choose(row('group'), 'b')
        choose(row('group'), 'a', true)
        assert(selected(filter) === 'b,a', 'Unkeyed filters support Ctrl multi-selection')
        filter = create('')
        assert(selected(filter) === '', 'Unkeyed filters do not restore selections')

        const initialProperties = ['group', 'unknown']
        filter = create('', 20, initialProperties)
        assert(filter.getState().properties.join(',') === 'group', 'Unkeyed filters use known initial properties')
        assert(initialProperties.join(',') === 'group,unknown', 'Cleaning initial properties does not mutate caller defaults')
        assert(filter.getFilteredItems().length === items.length, 'Initial properties do not preselect values')
        localStorage.removeItem(stateKey)
        filter = create(stateKey, 20, ['group'])
        assert(row('group').textContent?.includes('All (3)') === true, 'First keyed use displays recommended filter properties')
        localStorage.setItem(stateKey, JSON.stringify({ properties: [], filters: {} }))
        filter = create(stateKey, 20, ['group'])
        assert(filter.getState().properties.length === 0, 'Saved empty properties override initial recommendations')
        localStorage.setItem(stateKey, JSON.stringify({ properties: ['kind'], filters: { kind: ['y'] } }))
        filter = create(stateKey, 20, ['group'])
        assert(filter.getState().properties.join(',') === 'kind' && filter.getFilteredItems().length === 1, 'Saved properties and values override initial recommendations')

        host.replaceChildren()
        localStorage.removeItem(stateKey)
        const sortableItems = [
            { zebra: 'z', beta: 'b', alpha: 'a', alpine: 'a' },
            { zebra: 'y', beta: 'b', alpha: 'b', alpine: 'a' },
            { zebra: 'x', beta: 'b', alpha: 'a', alpine: 'a' },
        ]
        let sortableFilter = new PropertyFilter(host, sortableItems, stateKey, { initialProperties: ['beta', 'zebra'] })
        click(row('beta'), '.uu-pf-name')
        function manager() {
            const dialog = document.querySelector<HTMLElement>('.uu-pf-manager')?.closest('dialog')
            if (!dialog) throw new Error('Missing filter manager')
            return dialog
        }
        function managerRow(index: number) {
            const result = manager().querySelectorAll<HTMLElement>('.uu-pf-manager-row')[index]
            if (!result) throw new Error(`Missing manager row ${index}`)
            return result
        }
        function edit(index: number, selector: string, value: string) {
            const input = managerRow(index).querySelector<HTMLInputElement | HTMLSelectElement>(selector)
            if (!input) throw new Error(`Missing field: ${selector}`)
            input.value = value
            input.dispatchEvent(new Event('input'))
            input.dispatchEvent(new Event('change'))
        }
        async function managerAction(name: string) {
            const button = Array.from(manager().querySelectorAll<HTMLElement>('.uu-dialog-action'))
                .find(element => element.textContent === name)
            if (!button) throw new Error(`Missing manager action: ${name}`)
            button.click()
            await new Promise<void>(resolve => setTimeout(resolve, 0))
        }
        function propertyPicker() {
            const dialog = document.querySelector('.uu-selection')?.closest('dialog')
            if (!dialog) throw new Error('Missing property picker')
            return dialog
        }
        function pickProperty(value: string) {
            const option = Array.from(propertyPicker().querySelectorAll<HTMLElement>('.uu-selection-item'))
                .find(option => option.querySelector('.uu-selection-value')?.textContent === value)
            if (!option) throw new Error(`Missing property: ${value}`)
            option.click()
        }
        async function pickerAction(name: string) {
            const button = Array.from(propertyPicker().querySelectorAll<HTMLElement>('.uu-dialog-action'))
                .find(element => element.textContent === name)
            if (!button) throw new Error(`Missing picker action: ${name}`)
            button.click()
            await new Promise<void>(resolve => setTimeout(resolve, 0))
        }
        assert(managerRow(0).querySelector('.uu-pf-source-value')?.tagName === 'SPAN',
            'Property sources display a clickable span')
        click(managerRow(0), '.uu-pf-property')
        assert(propertyPicker().querySelectorAll('.uu-selection-sort-option').length === 3,
            'Single property picker retains count and name sorting')
        pickProperty('alpha')
        pickProperty('zebra')
        assert(propertyPicker().querySelectorAll('.uu-selection-item.uu-is-selected').length === 1,
            'Selecting a property replaces the previous selection')
        await pickerAction('Cancel')
        assert(managerRow(0).querySelector('.uu-pf-property')?.textContent === 'beta',
            'Cancelling the picker preserves the draft property')
        click(managerRow(0), '.uu-pf-property')
        pickProperty('alpha')
        await pickerAction('OK')
        assert(managerRow(0).querySelector('.uu-pf-property')?.textContent === 'alpha',
            'Confirming the picker updates the displayed property')
        assert(managerRow(0).querySelector<HTMLInputElement>('.uu-pf-filter-name')?.value === 'alpha',
            'An untouched name follows the selected property')
        assert(sortableFilter.getState().definitions.beta.value === 'beta',
            'Picking a property leaves committed filters unchanged')
        await managerAction('Cancel')
        click(row('beta'), '.uu-pf-name')
        edit(0, '.uu-pf-filter-name', 'Kind')
        edit(1, '.uu-pf-inline-limit', '1')
        edit(1, '.uu-pf-sort', 'value-desc')
        click(managerRow(0), '.uu-pf-down')
        assert(row('beta').textContent?.includes('b (3)') === true, 'Draft edits leave live filters unchanged')
        await managerAction('Save')
        assert(sortableFilter.getState().properties.join(',') === 'zebra,beta', 'Manager preserves explicit row order')
        assert(valueOrder(row('zebra')) === 'z', 'Each filter sorts before applying its own inline limit')
        assert(valueOrder(row('Kind')) === 'b', 'Renaming retains the property source')

        click(row('Kind'), '.uu-pf-name')
        click(manager(), '.uu-pf-add')
        assert(managerRow(2).querySelector<HTMLInputElement>('.uu-pf-filter-name')?.value === '',
            'New filters start with an empty name')
        edit(2, '.uu-pf-source', 'expression')
        edit(2, '.uu-pf-source-value', 'item.ALP')
        assert(managerRow(2).querySelector<HTMLInputElement>('.uu-pf-filter-name')?.value === 'item.ALP',
            'An untouched name follows expression edits')
        const expressionInput = managerRow(2).querySelector<HTMLInputElement>('.uu-pf-source-value')
        if (!expressionInput) throw new Error('Missing expression input')
        assert(Array.from(managerRow(2).querySelectorAll('.uu-suggestion-option')).map(option => option.textContent).join(',') === 'alpha,alpine',
            'Standalone expressions suggest property names case-insensitively')
        expressionInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
        assert(expressionInput.value === 'item.alpha', 'Accepting a suggestion inserts the full property access')
        assert(managerRow(2).querySelector<HTMLInputElement>('.uu-pf-filter-name')?.value === 'item.alpha',
            'Suggestion completion also updates an untouched name')
        edit(2, '.uu-pf-filter-name', 'Bucket')
        edit(2, '.uu-pf-source-value', 'item.alpha === "a" ? ["first", "shared"] : ["second", "shared"]')
        assert(managerRow(2).querySelector<HTMLInputElement>('.uu-pf-filter-name')?.value === 'Bucket',
            'Manually edited names remain independent of expressions')
        edit(2, '.uu-pf-inline-limit', '0')
        await managerAction('Save')
        assert(valueOrder(row('Bucket')) === '', 'Zero inline values collapses every unselected value')
        click(row('Bucket'), '.uu-pf-more')
        const bucketDialog = document.querySelector<HTMLElement>('.uu-pf-dialog-values')
        if (!bucketDialog) throw new Error('Missing expression values dialog')
        choose(bucketDialog, 'first')
        closeValuesDialog()
        assert(sortableFilter.getFilteredItems().length === 2, 'Expression arrays provide multiple selectable values')
        assert(valueOrder(row('Bucket')) === 'first', 'Selected values remain inline even with a zero limit')
        assert(sortableFilter.getSummary().join() === 'Bucket: first', 'Summary uses the editable filter name')

        click(row('Bucket'), '.uu-pf-name')
        click(managerRow(2), '.uu-pf-enabled')
        await managerAction('Save')
        assert(host.querySelectorAll('.uu-pf-row').length === 2
            && Array.from(host.querySelectorAll('.uu-pf-name')).every(name => name.textContent !== 'Bucket'),
            'Disabled filters are omitted from the filter area')
        assert(sortableFilter.getFilteredItems().length === 3 && sortableFilter.getSummary().length === 0,
            'Disabled filters pause filtering and active summaries')
        host.replaceChildren()
        sortableFilter = new PropertyFilter(host, sortableItems, stateKey)
        assert(host.querySelectorAll('.uu-pf-row').length === 2 && valueOrder(row('zebra')) === 'z',
            'Recreation restores names, expressions, enabled states, limits and sorting')
        click(row('Kind'), '.uu-pf-name')
        assert(managerRow(2).querySelector<HTMLInputElement>('.uu-pf-enabled')?.checked === false,
            'Disabled filters remain available in management')
        click(managerRow(2), '.uu-pf-enabled')
        edit(2, '.uu-pf-filter-name', 'Renamed')
        await managerAction('Save')
        assert(sortableFilter.getFilteredItems().length === 2 && valueOrder(row('Renamed')) === 'first',
            'Enabling and renaming preserve selected values')

        click(row('Renamed'), '.uu-pf-name')
        edit(2, '.uu-pf-source-value', '[')
        await managerAction('Save')
        assert(!!manager().querySelector('.uu-pf-manager-error')?.textContent, 'Invalid syntax is reported inline')
        assert(sortableFilter.getFilteredItems().length === 2, 'Invalid drafts preserve the committed state')
        edit(2, '.uu-pf-source-value', 'item.missing.value')
        await managerAction('Save')
        assert(!!manager().querySelector('.uu-pf-manager-error')?.textContent, 'Expression runtime failures prevent saving')
        edit(2, '.uu-pf-source-value', 'item.zebra')
        edit(2, '.uu-pf-inline-limit', '-1')
        await managerAction('Save')
        assert(manager().querySelector('.uu-pf-manager-error')?.textContent?.includes('non-negative integer') === true,
            'Invalid inline limits prevent saving')
        await managerAction('Cancel')
        assert(sortableFilter.getFilteredItems().length === 2, 'Cancel discards all draft changes')
        click(row('Renamed'), '.uu-pf-name')
        edit(2, '.uu-pf-source-value', 'item.zebra')
        edit(2, '.uu-pf-inline-limit', '1')
        await managerAction('Save')
        assert(sortableFilter.getFilteredItems().length === 3 && sortableFilter.getSummary().length === 0,
            'Changing the source clears selections belonging to the old expression')
        choose(row('Renamed'), 'x')
        click(row('Renamed'), '.uu-pf-name')
        click(managerRow(2), '.uu-pf-delete')
        await managerAction('Save')
        assert(sortableFilter.getFilteredItems().length === 3 && sortableFilter.getState().properties.length === 2,
            'Deleting a filter removes its selection and definition')
        click(row('Kind'), '.uu-pf-name')
        click(managerRow(1), '.uu-pf-delete')
        click(managerRow(0), '.uu-pf-delete')
        await managerAction('Save')
        assert(!!host.querySelector('.uu-pf-select'), 'Deleting every filter leaves an accessible manager entry')
        click(host, '.uu-pf-select')
        click(manager(), '.uu-pf-add')
        await managerAction('Save')
        assert(sortableFilter.getState().properties.length === 1, 'Filters can be added to an empty panel')
        choose(row('zebra'), 'x')
        click(row('zebra'), '.uu-pf-name')
        click(managerRow(0), '.uu-pf-enabled')
        await managerAction('Save')
        assert(host.querySelectorAll('.uu-pf-row').length === 0 && !!host.querySelector('.uu-pf-select'),
            'Disabling every filter keeps the management entry accessible')
        assert(sortableFilter.getFilteredItems().length === 3, 'All disabled filters leave every item available')
        click(host, '.uu-pf-select')
        click(managerRow(0), '.uu-pf-enabled')
        await managerAction('Save')
        assert(sortableFilter.getFilteredItems().length === 1 && valueOrder(row('zebra')) === 'x,y,z',
            'Re-enabling a hidden filter restores its selection')
        click(row('zebra'), '.uu-pf-name')
        click(managerRow(0), '.uu-pf-property')
        pickProperty('beta')
        await pickerAction('OK')
        await managerAction('Save')
        assert(valueOrder(row('beta')) === 'b' && sortableFilter.getFilteredItems().length === 3,
            'Saving a picked property applies its values and clears the previous source selection')
        click(row('beta'), '.uu-pf-name')
        edit(0, '.uu-pf-filter-name', 'beta')
        await managerAction('Save')
        host.replaceChildren()
        sortableFilter = new PropertyFilter(host, sortableItems, stateKey)
        click(row('beta'), '.uu-pf-name')
        click(managerRow(0), '.uu-pf-property')
        pickProperty('alpha')
        await pickerAction('OK')
        assert(managerRow(0).querySelector<HTMLInputElement>('.uu-pf-filter-name')?.value === 'beta',
            'A manual name equal to its source stays independent after restoration')
        await managerAction('Save')
        assert(valueOrder(row('beta')) === 'a,b', 'A restored custom name survives property changes')

        const nestedItems: { id: string, user: { city: string, tags: string[], extra?: string } | null, 'user.city': string }[] = [
            { id: 'a', user: { city: 'x', tags: ['red', 'blue'] }, 'user.city': 'literal-a' },
            { id: 'b', user: { city: 'y', tags: ['blue'] }, 'user.city': 'literal-b' },
            { id: 'c', user: null, 'user.city': 'literal-c' },
        ]
        host.replaceChildren()
        let nestedFilter = new PropertyFilter(host, nestedItems, '', {
            flattenNestedObjects: true,
            initialProperties: ['user.city', 'user.tags', '["user.city"]'],
        })
        assert(row('user.city').textContent?.includes('x (1)') === true, 'Nested paths expose leaf values')
        choose(row('user.city'), 'x')
        assert(nestedFilter.getFilteredItems()[0] === nestedItems[0], 'Nested filtering returns original objects')
        assert(nestedFilter.getFilteredItems().length === 1, 'Missing nested values do not match')
        choose(row('user.city'), 'All')
        choose(row('user.tags'), 'blue')
        assert(nestedFilter.getFilteredItems().length === 2, 'Nested arrays remain multi-value properties')
        nestedFilter.reset()
        choose(row('["user.city"]'), 'literal-b')
        assert(nestedFilter.getFilteredItems()[0] === nestedItems[1], 'Literal dotted keys differ from nested paths')
        nestedFilter.setItems([])
        assert(nestedFilter.getState().filters['["user.city"]'].join(',') === 'literal-b', 'Empty subsets retain selected paths')
        nestedFilter.setItems(nestedItems)
        assert(nestedFilter.getFilteredItems()[0] === nestedItems[1], 'Selections survive text-filter subset changes')
        nestedFilter.setItems([{ id: 'd', user: { city: 'z', tags: [] }, 'user.city': 'literal-d' }])
        nestedFilter.reset()
        assert(row('user.city').textContent?.includes('z (1)') === true, 'Updated items discover nested values')
        nestedFilter.setItems([{ id: 'e', user: { city: 'z', tags: [], extra: 'new' }, 'user.city': 'literal-e' }])
        nestedFilter.getState().properties.push('user.extra')
        nestedFilter.render()
        assert(row('user.extra').textContent?.includes('new (1)') === true, 'Updated items discover new nested paths')

        host.replaceChildren()
        nestedFilter = new PropertyFilter(host, nestedItems, '', {
            flattenNestedObjects: true,
            initialProperties: ['user.city', 'virtual'],
            valueGetters: {
                'user.city': item => item.id,
                virtual: item => item.user?.tags,
            },
        })
        choose(row('user.city'), 'b')
        assert(nestedFilter.getFilteredItems()[0] === nestedItems[1], 'Custom getters override nested lookup')
        choose(row('user.city'), 'All')
        choose(row('virtual'), 'red')
        assert(nestedFilter.getFilteredItems()[0] === nestedItems[0], 'Getter keys register virtual multi-value properties')

        host.replaceChildren()
        const topLevelFilter = new PropertyFilter(host, nestedItems, '', { initialProperties: ['user.city'] })
        choose(row('user.city'), 'literal-a')
        assert(topLevelFilter.getFilteredItems()[0] === nestedItems[0], 'Default filters still treat dotted keys literally')
        host.replaceChildren()
        const virtualFilter = new PropertyFilter(host, nestedItems, '', {
            initialProperties: ['virtual'],
            valueGetters: { virtual: item => item.id },
        })
        choose(row('virtual'), 'c')
        assert(virtualFilter.getFilteredItems()[0] === nestedItems[2], 'Virtual properties also work without flattening')

        host.replaceChildren()
        localStorage.removeItem(stateKey)
        const prices = [4, 5, 14, 15, '14'].map(price => ({ price }))
        let priceFilter = new PropertyFilter(host, prices, stateKey, { initialProperties: ['price'] })
        click(row('price'), '.uu-pf-name')
        const binColumn = Array.from(manager().querySelectorAll('th')).findIndex(header => header.textContent === 'Bin')
        const binField = managerRow(0).children[binColumn].querySelector<HTMLInputElement>('.uu-pf-bin')
        assert(!!binField, 'The initial property row places the bin input under Bin')
        edit(0, '.uu-pf-bin', '10')
        edit(0, '.uu-pf-source', 'expression')
        edit(0, '.uu-pf-source', 'property')
        assert(managerRow(0).querySelectorAll('.uu-pf-bin').length === 1 && binField?.value === '10'
            && managerRow(0).children[binColumn].contains(binField),
            'Switching sources preserves a single bin input in the same column')
        edit(0, '.uu-pf-bin', '5,0')
        await managerAction('Save')
        assert(manager().querySelector('.uu-pf-manager-error')?.textContent?.includes('Bin') === true,
            'Invalid bins leave the manager open')
        edit(0, '.uu-pf-bin', '5,10')
        await managerAction('Save')
        assert(row('price').textContent?.includes('5-15 (2)') === true && row('price').textContent?.includes('14 (1)') === true,
            'Bins combine numeric values and preserve numeric strings')
        choose(row('price'), '5-15')
        assert(priceFilter.getFilteredItems().map(item => item.price).join() === '5,14',
            'Selections apply to the entire bin')
        host.replaceChildren()
        priceFilter = new PropertyFilter(host, prices, stateKey)
        assert(priceFilter.getFilteredItems().length === 2 && priceFilter.getSummary()[0] === 'price: 5-15',
            'Saved bin settings restore the selected group')
        click(row('price'), '.uu-pf-name')
        edit(0, '.uu-pf-bin', '')
        await managerAction('Save')
        assert(priceFilter.getFilteredItems().length === prices.length && row('price').textContent?.includes('14 (2)') === true,
            'Clearing a bin removes its selection and restores original grouping')
        click(row('price'), '.uu-pf-name')
        edit(0, '.uu-pf-source', 'expression')
        edit(0, '.uu-pf-source-value', '[util.bin(item.price, 5, 10), "other"]')
        edit(0, '.uu-pf-filter-name', 'Bands')
        edit(0, '.uu-pf-bin', '10')
        await managerAction('Save')
        choose(row('Bands'), '5-15')
        assert(priceFilter.getFilteredItems().length === 2 && row('Bands').textContent?.includes('other (5)') === true,
            'Bin preserves interval strings returned by util.bin in expression arrays')
        click(row('Bands'), '.uu-pf-name')
        edit(0, '.uu-pf-bin', '0, 10')
        await managerAction('Save')
        assert(priceFilter.getFilteredItems().length === 2, 'Equivalent bin formats preserve the selected group')

        function nestedView() {
            host.replaceChildren()
            const view = visualizeArray(nestedItems, {
                stateKey,
                flattenNestedObjects: true,
                initialFilterProps: ['user.city'],
                renderStyles: ['table'],
                renderOption: { props: ['id'] },
            })
            host.appendChild(view)
            return view
        }
        localStorage.removeItem(stateKey)
        localStorage.removeItem(`${stateKey}:property-filter`)
        let view = nestedView()
        choose(row('user.city'), 'y')
        assert(view.querySelectorAll('.uu-va-table-row').length === 1, 'Array views wire nested property filters')
        assert(view.querySelector('.uu-va-table-cell')?.textContent === 'b', 'Hidden nested columns can still filter')
        view = nestedView()
        assert(view.querySelectorAll('.uu-va-table-row').length === 1, 'Nested filters restore in recreated array views')
        assert(view.querySelector('.uu-va-table-cell')?.textContent === 'b', 'Restored nested selections retain their values')

        host.replaceChildren()
        const expressionView = visualizeArray(items, {
            initialFilterProps: ['group'],
            renderStyles: ['table'],
            renderOption: { props: ['group'] },
            filterUtils: { label: (value: string) => value.toUpperCase() },
            filterItemMethods: { bucket: item => item.kind },
        })
        host.appendChild(expressionView)
        click(row('group'), '.uu-pf-name')
        edit(0, '.uu-pf-source', 'expression')
        edit(0, '.uu-pf-source-value', 'item.')
        assert(Array.from(managerRow(0).querySelectorAll('.uu-suggestion-option')).map(option => option.textContent).join(',') === 'bucket,group,kind',
            'Expression management shares item method and property suggestions with array filtering')
        edit(0, '.uu-pf-source-value', 'util.LA')
        const utilityInput = managerRow(0).querySelector<HTMLInputElement>('.uu-pf-source-value')
        if (!utilityInput) throw new Error('Missing utility expression input')
        assert(managerRow(0).querySelector('.uu-suggestion-option')?.textContent === 'label',
            'Expression management suggests registered utility functions')
        utilityInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
        assert(utilityInput.value === 'util.label(', 'Utility completion inserts a function call')
        edit(0, '.uu-pf-source', 'property')
        assert(!utilityInput.hasAttribute('aria-controls') && managerRow(0).querySelector('.uu-pf-source-value')?.tagName === 'SPAN',
            'Switching to a property disposes the expression editor')
        edit(0, '.uu-pf-source', 'expression')
        edit(0, '.uu-pf-source-value', 'util.label(item.bucket())')
        edit(0, '.uu-pf-filter-name', 'Computed')
        await managerAction('Save')
        choose(row('Computed'), 'X')
        assert(expressionView.querySelectorAll('.uu-va-table-row').length === 2,
            'Array expression filters share util functions and item methods with text expressions')
        return { passed: checks }
    } finally {
        host.remove()
        localStorage.removeItem(stateKey)
        localStorage.removeItem(`${stateKey}:property-filter`)
        const dialog = document.querySelector('.uu-pf-dialog')
        const closeButton = dialog?.closest('.uu-dialog')?.querySelector<HTMLElement>('.uu-dialog-action')
        closeButton?.click()
    }
}
