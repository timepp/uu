import { editObjects, type EditObjectsOptions } from '../src/uu-edit.ts'
import { showDialog } from '../src/uu-dialog.ts'

export async function runEditValueTests() {
    let checks = 0
    function assert(condition: boolean, message: string) {
        if (!condition) throw new Error(message)
        checks++
    }
    function element<E extends HTMLElement>(selector: string): E {
        const found = document.querySelector<E>(`.uu-edit ${selector}`)
        if (!found) throw new Error(`Missing editor element: ${selector}`)
        return found
    }
    function open<T extends object>(items: readonly T[], prop: string, options: EditObjectsOptions<T> = {}) {
        const result = editObjects(items, options)
        const select = element<HTMLSelectElement>('.uu-edit-prop')
        const option = Array.from(select.options).find(option => !option.disabled && option.textContent === prop)
        if (!option) throw new Error(`Missing property: ${prop}`)
        select.value = option.value
        select.dispatchEvent(new Event('change'))
        return result
    }
    function choose(...values: string[]) {
        const select = element<HTMLSelectElement>('.uu-edit-select')
        if (select.multiple) {
            for (const option of select.options) option.selected = values.includes(option.textContent ?? '')
        } else {
            select.value = Array.from(select.options).find(option => values.includes(option.textContent ?? ''))?.value ?? ''
        }
        select.dispatchEvent(new Event('change'))
    }
    function click(text: string) {
        const button = Array.from(document.querySelectorAll<HTMLButtonElement>('.uu-edit .uu-dialog-action'))
            .find(button => button.textContent === text)
        if (!button) throw new Error(`Missing button: ${text}`)
        button.click()
    }
    try {
        const items: readonly { status: string, id: number }[] = [Object.freeze({ status: 'draft', id: 1 }), Object.freeze({ status: 'active', id: 2 })]
        let result = open(items, 'status', { propValues: { status: ['draft', 'active'] } })
        assert(element<HTMLTextAreaElement>('.uu-edit-value').getClientRects().length === 0 && !element<HTMLSelectElement>('.uu-edit-select').multiple, 'Constrained scalars use a single dropdown instead of free text')
        choose('forbidden')
        click('OK')
        assert(element<HTMLElement>('.uu-edit-error').textContent === 'Select an allowed value.', 'Values outside the list are rejected')
        choose('active')
        click('OK')
        const changed = await result
        assert(changed?.length === 1 && changed[0].status === 'active' && changed[0].id === 1 && items[0].status === 'draft', 'String choices update only changed copies')

        const numeric = open([{ value: 1 }], 'value', { propValues: { value: [0, 2] } })
        choose('0')
        click('OK')
        assert((await numeric)?.[0].value === 0, 'Numeric choices retain number type including zero')
        const boolean = open([{ value: true }], 'value', { propValues: { value: [false] } })
        choose('false')
        click('OK')
        assert((await boolean)?.[0].value === false, 'Boolean choices retain false rather than a string')
        const defaultBoolean = open([{ value: true }], 'value')
        choose('false')
        click('OK')
        assert((await defaultBoolean)?.[0].value === false, 'Default boolean editor still uses the shared choice control')
        const empty = open([{ value: 'old' }], 'value', { propValues: { value: [''] } })
        choose('<empty>')
        click('OK')
        assert((await empty)?.[0].value === '', 'An empty string is a valid selectable value')

        const arrays = [{ tags: ['outside', 'a', 'a'] }, { tags: ['outside'] }]
        for (const operation of ['replace', 'add', 'delete']) {
            const arrayResult = open(arrays, 'tags', { propValues: { tags: ['a', 'b'] } })
            assert(element<HTMLSelectElement>('.uu-edit-select').multiple, 'Array choices use multi-select')
            const select = element<HTMLSelectElement>('.uu-edit-operation')
            select.value = operation
            select.dispatchEvent(new Event('change'))
            choose('a', 'b')
            click('OK')
            const edited = await arrayResult
            const expected = operation === 'replace' ? [['a', 'b'], ['a', 'b']]
                : operation === 'add' ? [['outside', 'a', 'a', 'a', 'b'], ['outside', 'a', 'b']] : [['outside']]
            assert(JSON.stringify(edited?.map(item => item.tags)) === JSON.stringify(expected), `${operation} uses allowed selections and preserves outside values for Add/Delete`)
        }
        const clear = open(arrays, 'tags', { propValues: { tags: ['a'] } })
        choose()
        click('OK')
        assert((await clear)?.every(item => item.tags.length === 0) === true, 'Empty multi-selection explicitly clears arrays with Replace')
        const typedArray = open<{ values: (string | number | boolean)[] }>([{ values: [] }], 'values', { propValues: { values: [0, false, 'x'] } })
        choose('0', 'false')
        click('OK')
        assert(JSON.stringify((await typedArray)?.[0].values) === '[0,false]', 'Array choices preserve primitive element types')

        const virtual = open<{ added?: string }>([{}], 'added', { propTypes: { added: 'string' }, propValues: { added: ['x'] } })
        choose('x')
        click('OK')
        assert((await virtual)?.[0].added === 'x', 'Options can register a property missing from every object')
        for (const choices of [[], ['wrong type'], [Infinity]]) {
            const invalid = open([{ value: 1 }], 'value', { propValues: { value: choices } })
            const ok = Array.from(document.querySelectorAll<HTMLButtonElement>('.uu-edit .uu-dialog-action')).find(button => button.textContent === 'OK')
            assert(ok?.disabled === true && !!element<HTMLElement>('.uu-edit-error').textContent, 'Empty, incompatible and non-finite choice lists display an error and disable OK')
            click('Cancel')
            await invalid
        }
        result = open(items, 'status', { propValues: { status: ['active'] } })
        choose('active')
        click('Cancel')
        assert(await result === undefined, 'Cancelling choice edits discards them')
        const plain = open([{ value: 1 }], 'value')
        assert(element<HTMLSelectElement>('.uu-edit-select').hidden === true, 'Unconstrained numbers retain free input')
        const input = element<HTMLTextAreaElement>('.uu-edit-value')
        input.value = '2'
        input.dispatchEvent(new Event('input'))
        click('OK')
        assert((await plain)?.[0].value === 2, 'Unconstrained numeric editing still works')
        const switching = open([{ status: 'draft', tags: ['a'], name: 'old' }], 'status', {
            propValues: { status: ['draft', 'active'], tags: ['a', 'b'] },
        })
        choose('active')
        const property = element<HTMLSelectElement>('.uu-edit-prop')
        property.value = '1'
        property.dispatchEvent(new Event('change'))
        assert(element<HTMLSelectElement>('.uu-edit-select').multiple && element<HTMLSelectElement>('.uu-edit-select').selectedOptions.length === 0, 'Changing properties resets previous scalar choices')
        choose('a')
        const operation = element<HTMLSelectElement>('.uu-edit-operation')
        operation.value = 'add'
        operation.dispatchEvent(new Event('change'))
        assert(element<HTMLSelectElement>('.uu-edit-select').selectedOptions.length === 0, 'Changing array operations clears the prior choice selection')
        property.value = '2'
        property.dispatchEvent(new Event('change'))
        assert(element<HTMLSelectElement>('.uu-edit-select').hidden === true && !element<HTMLTextAreaElement>('.uu-edit-value').hidden, 'Switching to an unconstrained property restores free input')
        click('OK')
        assert((await switching)?.length === 0, 'Switching without entering new input does not modify objects')
        return `${checks} allowed-value checks passed`
    } finally {
        document.querySelector<HTMLButtonElement>('.uu-edit .uu-dialog-close')?.click()
    }
}
export async function runEditTests() {
    let checks = 0
    function assert(condition: boolean, name: string) {
        if (!condition) throw new Error(name)
        checks++
    }
    function element<E extends HTMLElement>(selector: string): E {
        const result = document.querySelector<E>(`.uu-edit ${selector}`)
        if (!result) throw new Error(`Missing editor element: ${selector}`)
        return result
    }
    function start<T extends object>(objects: readonly T[], prop: string, options: EditObjectsOptions<T> = {}) {
        const result = editObjects(objects, options)
        const select = element<HTMLSelectElement>('.uu-edit-prop')
        const option = Array.from(select.options).find(option => !option.disabled && option.textContent === prop)
        if (!option) throw new Error(`Missing property: ${prop}`)
        select.value = option.value
        select.dispatchEvent(new Event('change'))
        return result
    }
    function enter(value: string) {
        const input = element<HTMLTextAreaElement>('.uu-edit-value')
        input.value = value
        input.dispatchEvent(new Event('input'))
    }
    function operation(value: string) {
        const select = element<HTMLSelectElement>('.uu-edit-operation')
        select.value = value
        select.dispatchEvent(new Event('change'))
    }
    function button(text: string) {
        const result = Array.from(document.querySelectorAll<HTMLButtonElement>('.uu-edit .uu-dialog-action'))
            .find(button => button.textContent === text)
        if (!result) throw new Error(`Missing button: ${text}`)
        return result
    }
    function click(text: string) {
        button(text).click()
    }

    try {
        assert((await editObjects([]))?.length === 0, 'Empty input returns no changes without opening a dialog')
        assert(!document.querySelector('.uu-edit'), 'Empty input leaves no dialog')

        const autoDialog = showDialog('Auto height', 'short', { style: { height: 'auto', width: '400px' }, actions: ['Close'] })
        const autoElement = document.querySelector<HTMLDialogElement>('.uu-dialog')
        assert(autoElement?.style.height === 'auto' && autoElement.style.width === '400px', 'showDialog respects explicit dimensions')
        autoElement?.querySelector<HTMLButtonElement>('.uu-dialog-close')?.click()
        await autoDialog
        const fixedDialog = showDialog('Default sizing', 'short', { actions: ['Close'] })
        const fixedElement = document.querySelector<HTMLDialogElement>('.uu-dialog')
        assert(fixedElement?.style.height.endsWith('px') === true && fixedElement.style.width.endsWith('px'), 'Default dialog sizing retains existing fixed dimensions')
        fixedElement?.querySelector<HTMLButtonElement>('.uu-dialog-close')?.click()
        await fixedDialog

        const layoutResult = editObjects([{ short: 'a', long: 'line\n'.repeat(200), tags: ['a'] }])
        const layoutDialog = document.querySelector<HTMLDialogElement>('.uu-edit')
        if (!layoutDialog) throw new Error('Missing layout dialog')
        const initialHeight = layoutDialog.getBoundingClientRect().height
        const layoutProp = element<HTMLSelectElement>('.uu-edit-prop')
        assert(element<HTMLTextAreaElement>('.uu-edit-value').getClientRects().length === 0, 'Initial hidden fields do not occupy layout space')
        layoutProp.value = '0'
        layoutProp.dispatchEvent(new Event('change'))
        assert(layoutDialog.getBoundingClientRect().height > initialHeight + 100, 'Dialog grows after choosing a property')
        const layoutTable = element<HTMLTableElement>('.uu-edit-table')
        assert(!layoutTable.tHead && Array.from(layoutTable.rows).map(row => row.cells[0].textContent).join('|') === 'value type|current value(s)|new value', 'Headerless table has the three requested rows')
        assert(layoutProp.closest('.input-group')?.querySelector('.input-group-text')?.textContent === 'prop name', 'Property dropdown uses the requested input group')
        const content = element<HTMLElement>('.uu-dialog-content')
        assert(content.scrollHeight <= content.clientHeight + 1, 'Short content is not clipped or scrolled')
        assert(layoutDialog.getBoundingClientRect().width <= innerWidth * 0.95 + 1, 'Dialog fits viewport width')
        layoutProp.value = '1'
        layoutProp.dispatchEvent(new Event('change'))
        element<HTMLTextAreaElement>('.uu-edit-value').style.height = '2000px'
        assert(layoutDialog.getBoundingClientRect().height <= innerHeight * 0.9 + 1, 'Long content is capped at 90% viewport height')
        assert(content.scrollHeight > content.clientHeight, 'Long content scrolls inside the dialog')
        const footerBounds = element<HTMLElement>('.uu-dialog-footer').getBoundingClientRect()
        const dialogBounds = layoutDialog.getBoundingClientRect()
        assert(footerBounds.top >= dialogBounds.top && footerBounds.bottom <= dialogBounds.bottom, 'Action buttons stay inside the dialog for long content')
        layoutProp.value = '0'
        layoutProp.dispatchEvent(new Event('change'))
        element<HTMLTextAreaElement>('.uu-edit-value').style.height = ''
        assert(layoutDialog.getBoundingClientRect().height < dialogBounds.height && content.scrollHeight <= content.clientHeight + 1, 'Dialog shrinks back when switching to short content')
        click('Cancel')
        await layoutResult

        const uniqueResult = start([
            { value: ['a', 'b'] }, { value: ['a', 'b'] }, { value: ['b', 'a'] },
        ], 'value')
        assert(element<HTMLElement>('.uu-edit-current-values').querySelectorAll('.uu-edit-unique-value').length === 2, 'Arrays are compared as whole values, preserving element order')
        click('Cancel')
        await uniqueResult

        const missingResult = start<{ value?: string | null }>([{}, { value: undefined }, { value: null }, { value: '' }], 'value', {
            propTypes: { value: 'string' },
        })
        assert(Array.from(document.querySelectorAll('.uu-edit .uu-edit-unique-value')).map(value => value.textContent).join('|') === '<missing>|undefined|null|<empty>', 'Missing, undefined, null and empty strings remain distinct')
        click('Cancel')
        await missingResult

        const placeholderResult = start<{ value?: string }>([
            {}, { value: '' }, { value: '<empty>' }, { value: '<missing>' }, { value: ' ' }, { value: 'other' },
        ], 'value', { propTypes: { value: 'string' } })
        function assertPlaceholders(root: ParentNode) {
            const spans = Array.from(root.querySelectorAll<HTMLElement>('.uu-edit-unique-value'))
            assert(spans[0].textContent === '<missing>' && spans[1].textContent === '<empty>', 'Missing and empty placeholders are displayed')
            assert(spans.every((span, index) => span.classList.contains('bg-warning-subtle') === (index < 2)), 'Only actual missing and empty values receive pale-yellow backgrounds')
            assert(getComputedStyle(spans[0]).backgroundColor === getComputedStyle(spans[1]).backgroundColor && getComputedStyle(spans[0]).backgroundColor !== getComputedStyle(spans[2]).backgroundColor, 'Placeholder backgrounds are visibly distinct from literal marker strings')
        }
        assertPlaceholders(element<HTMLElement>('.uu-edit-current-values'))
        element<HTMLSpanElement>('.uu-edit-overflow').click()
        const placeholderDialog = document.querySelector('.uu-edit-values-dialog')
        if (!placeholderDialog) throw new Error('Missing placeholder values dialog')
        assertPlaceholders(placeholderDialog)
        placeholderDialog.querySelector<HTMLButtonElement>('.uu-dialog-close')?.click()
        click('Cancel')
        await placeholderResult

        for (const count of [5, 6]) {
            const countResult = start(Array.from({ length: count }, (_, index) => ({ value: String(index) })), 'value')
            assert(element<HTMLSpanElement>('.uu-edit-overflow').hidden === (count === 5), 'More values appear only when the preview omits values')
            click('Cancel')
            await countResult
        }
        for (const length of [80, 81]) {
            const lengthResult = start([{ value: 'x'.repeat(length) }], 'value')
            assert(element<HTMLSpanElement>('.uu-edit-overflow').hidden === (length === 80), 'More values appear only when displayed text exceeds the preview length')
            click('Cancel')
            await lengthResult
        }

        const longValues = Array.from({ length: 12 }, (_, index) => `${index}: ${'long value '.repeat(40)}`)
        const overflowResult = start(longValues.map(value => ({ value })), 'value')
        enter('keep draft')
        const preview = element<HTMLElement>('.uu-edit-current-values')
        const overflowButton = element<HTMLSpanElement>('.uu-edit-overflow')
        const previewValues = Array.from(preview.querySelectorAll('.uu-edit-unique-value'))
        assert(previewValues.length === 5 && previewValues.every(value => value.textContent?.length === 83) && !overflowButton.hidden, 'Preview limits both value count and text length')
        assert(preview.lastElementChild === overflowButton && preview.scrollHeight <= preview.clientHeight + 1, 'Overflow is the final inline item and remains inside the unclipped preview')
        overflowButton.click()
        const allValues = document.querySelector<HTMLElement>('.uu-edit-values-dialog')
        if (!allValues) throw new Error('Missing unique-values dialog')
        assert(Array.from(allValues.querySelectorAll('.uu-edit-unique-value')).map(value => value.textContent).join('|') === longValues.join('|'), 'Overflow dialog contains every full string without surrounding quotes')
        const fullContent = allValues.querySelector<HTMLElement>('.uu-dialog-content')
        assert(fullContent !== null && fullContent.scrollHeight > fullContent.clientHeight, 'All-values dialog scrolls for long content')
        allValues.querySelector<HTMLButtonElement>('.uu-dialog-close')?.click()
        assert(element<HTMLTextAreaElement>('.uu-edit-value').value === 'keep draft', 'Closing the values dialog preserves the draft')
        click('Cancel')
        await overflowResult

        const singleLongResult = start([{ value: 'x'.repeat(2000) }], 'value')
        assert(!element<HTMLSpanElement>('.uu-edit-overflow').hidden, 'A single long value also offers overflow')
        click('Cancel')
        await singleLongResult

        const paddedResult = start(Array.from({ length: 40 }, (_, index) => ({ value: `value-${index}` })), 'value')
        const more = element<HTMLSpanElement>('.uu-edit-overflow')
        const firstSpan = element<HTMLSpanElement>('.uu-edit-unique-value')
        const valueCss = getComputedStyle(firstSpan)
        const moreCss = getComputedStyle(more)
        assert(element<HTMLElement>('.uu-edit-type').textContent === 'string', 'Value type row displays the string type')
        assert(parseFloat(valueCss.paddingLeft) > 0 && parseFloat(valueCss.paddingTop) > 0, 'Value spans have horizontal and vertical padding')
        assert(more.tagName === 'SPAN' && more.getAttribute('role') === 'button' && more.tabIndex === 0 && !more.hidden, 'Overflow is a keyboard-accessible clickable span')
        assert(valueCss.padding === moreCss.padding && Math.abs(firstSpan.getBoundingClientRect().height - more.getBoundingClientRect().height) < 1, 'Overflow and single-line values have consistent padding and height')
        function assertRowSpacing(root: HTMLElement) {
            const bounds = Array.from(root.querySelectorAll<HTMLElement>('.uu-edit-unique-value, .uu-edit-overflow'))
                .filter(span => !span.hidden).map(span => span.getBoundingClientRect())
            const first = bounds[0]
            const nextRow = bounds.find(rect => rect.top > first.top + 1)
            if (nextRow) assert(nextRow.top > first.bottom, 'Wrapped value rows have vertical space')
        }
        assertRowSpacing(element<HTMLElement>('.uu-edit-current-values'))
        for (const key of ['Enter', ' ']) {
            more.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
            const full = document.querySelector('.uu-edit-values-dialog')
            assert(full !== null, `Overflow opens with ${key === ' ' ? 'Space' : key}`)
            const fullValues = full?.querySelector<HTMLElement>('.uu-edit-all-values')
            if (fullValues) assertRowSpacing(fullValues)
            full?.querySelector<HTMLButtonElement>('.uu-dialog-close')?.click()
        }
        click('Cancel')
        await paddedResult

        function chooseBoolean(value: string) {
            const select = element<HTMLSelectElement>('.uu-edit-select')
            select.value = Array.from(select.options).find(option => option.textContent === value)?.value ?? ''
            select.dispatchEvent(new Event('change'))
        }
        const booleanItems = [Object.freeze({ flag: true, id: 1 }), Object.freeze({ flag: false, id: 2 })]
        for (const flag of [true, false]) {
            const booleanResult = start(booleanItems, 'flag')
            assert(element<HTMLElement>('.uu-edit-type').textContent === 'boolean', 'Boolean type is inferred and displayed')
            assert(element<HTMLTextAreaElement>('.uu-edit-value').getClientRects().length === 0 && element<HTMLSelectElement>('.uu-edit-operation').getClientRects().length === 0, 'Booleans hide the text input and array operations')
            assert(element<HTMLSelectElement>('.uu-edit-select').getClientRects().length > 0 && element<HTMLSelectElement>('.uu-edit-select').value === '', 'Booleans show an initially unselected dropdown')
            assert(Array.from(document.querySelectorAll('.uu-edit .uu-edit-unique-value')).map(value => value.textContent).join(',') === 'true,false', 'Boolean current values are deduplicated and displayed')
            chooseBoolean('')
            click('OK')
            assert(element<HTMLElement>('.uu-edit-error').textContent === 'Select an allowed value.', 'Invalid boolean input is reported instead of defaulting to false')
            chooseBoolean(String(flag))
            click('OK')
            const changed = await booleanResult
            assert(changed?.length === 1 && changed[0].flag === flag && changed[0].id === (flag ? 2 : 1), 'True and false replace only changed objects, retaining other properties')
        }
        assert(booleanItems[0].flag && !booleanItems[1].flag, 'Boolean editing leaves originals untouched')
        const unchangedBoolean = start([{ flag: false }], 'flag')
        chooseBoolean('false')
        click('OK')
        assert((await unchangedBoolean)?.length === 0, 'Replacing false with false returns no changes')
        const noBooleanInput = start([{ flag: true }], 'flag')
        click('OK')
        assert((await noBooleanInput)?.length === 0, 'Unselected boolean input leaves objects unchanged')
        const overriddenBoolean = start<{ flag?: boolean | number }>([{ flag: 1 }, {}], 'flag', { propTypes: { flag: 'boolean' } })
        chooseBoolean('false')
        click('OK')
        assert((await overriddenBoolean)?.every(item => item.flag === false) === true, 'Explicit boolean type overrides numeric values and populates missing properties')
        const cancelledBoolean = start(booleanItems, 'flag')
        chooseBoolean('false')
        click('Cancel')
        assert(await cancelledBoolean === undefined, 'Cancelling boolean edits returns undefined')

        const nested = { retained: true }
        const items: readonly { name: string, age: number, tags: readonly string[], nested: typeof nested }[] = Object.freeze([
            Object.freeze({ name: 'same', age: 1, tags: Object.freeze(['a', 'b']), nested }),
            Object.freeze({ name: 'same', age: 2, tags: Object.freeze(['a', 'b']), nested }),
        ])
        let result = start(items, 'name')
        assert(element<HTMLTextAreaElement>('.uu-edit-value').value === '', 'New value starts empty even for common values')
        assert(element<HTMLElement>('.uu-edit-unique-value').textContent === 'same' && element<HTMLElement>('.uu-edit-current-values').querySelectorAll('.uu-edit-unique-value').length === 1, 'Current strings are unquoted and deduplicated')
        assert(element<HTMLSpanElement>('.uu-edit-overflow').hidden === true, 'Short current values need no overflow button')
        assert(element<HTMLSelectElement>('.uu-edit-operation').value === 'replace', 'Strings use Replace')
        assert(element<HTMLSelectElement>('.uu-edit-operation').getClientRects().length === 0, 'Strings hide the single-operation selector')
        click('OK')
        assert((await result)?.length === 0, 'OK without editing returns no changes')

        result = start(items, 'name')
        enter('new\nname')
        click('OK')
        let changed = await result
        assert(changed?.length === 2 && changed.every(item => item.name === 'new\nname'), 'Strings replace with exact entered text')
        assert(changed?.every((item, index) => item !== items[index] && item.nested === nested && item.age === items[index].age) === true, 'Changed objects are shallow copies retaining unrelated properties')
        assert(items.every(item => item.name === 'same'), 'Frozen original objects are untouched')

        result = start(items, 'age')
        assert(element<HTMLElement>('.uu-edit-type').textContent === 'number', 'Number type is displayed')
        assert(element<HTMLSelectElement>('.uu-edit-operation').value === 'replace', 'Numbers use Replace')
        assert(element<HTMLSelectElement>('.uu-edit-operation').getClientRects().length === 0, 'Numbers hide the single-operation selector')
        assert(element<HTMLTextAreaElement>('.uu-edit-value').value === '', 'Mixed current values are not submitted as input')
        const numberValues = Array.from(document.querySelectorAll<HTMLElement>('.uu-edit .uu-edit-unique-value'))
        assert(numberValues.map(value => value.textContent).join(',') === '1,2', 'Distinct numbers have separate current-value spans')
        assert(numberValues.every(value => value.tagName === 'SPAN') && Math.abs(numberValues[0].getBoundingClientRect().top - numberValues[1].getBoundingClientRect().top) < 1, 'Short current values share a line instead of occupying separate rows')
        for (const value of ['', 'abc', 'Infinity', '1e999']) {
            enter(value)
            click('OK')
            assert(element<HTMLElement>('.uu-edit-error').textContent === 'Enter a finite number.', `Invalid number "${value}" leaves the dialog open with an error`)
        }
        enter('2')
        click('OK')
        changed = await result
        assert(changed?.length === 1 && changed[0].age === 2 && changed[0].name === 'same', 'Only actually changed objects are returned in input order')

        result = start(items, 'tags')
        assert(element<HTMLElement>('.uu-edit-type').textContent === 'array', 'Array type is displayed')
        assert(Array.from(element<HTMLSelectElement>('.uu-edit-operation').options).map(option => option.value).join(',') === 'replace,add,delete', 'Arrays offer Replace, Add and Delete')
        const arrayOperationBounds = element<HTMLSelectElement>('.uu-edit-operation').getBoundingClientRect()
        const arrayInputBounds = element<HTMLTextAreaElement>('.uu-edit-value').getBoundingClientRect()
        assert(arrayOperationBounds.height > 0 && Math.abs(arrayOperationBounds.left - arrayInputBounds.left) < 1 && Math.abs(arrayOperationBounds.width - arrayInputBounds.width) < 1, 'Array operation selector remains visible and aligned')
        assert(element<HTMLTextAreaElement>('.uu-edit-value').value === '' && element<HTMLElement>('.uu-edit-current-values').querySelectorAll('.uu-edit-unique-value').length === 1, 'Structurally equal arrays deduplicate without prefilling new value')
        operation('add')
        assert(element<HTMLTextAreaElement>('.uu-edit-value').value === '', 'Add starts with empty input, not the common existing array')
        enter('a\n c ')
        click('OK')
        changed = await result
        assert(changed?.every(item => JSON.stringify(item.tags) === '["a","b","a"," c "]') === true, 'Add appends strings, retains duplicates and whitespace')
        assert(changed?.[0].tags !== changed?.[1].tags && changed?.[0].tags !== items[0].tags, 'Changed arrays are independent')
        assert(items.every(item => item.tags.join(',') === 'a,b'), 'Original arrays remain unchanged')

        const arrayItems = [{ tags: ['a', 'b', 'a'] }, { tags: ['c'] }]
        let arrayResult = start(arrayItems, 'tags')
        operation('delete')
        enter('a')
        click('OK')
        const deleted = await arrayResult
        assert(deleted?.length === 1 && deleted[0].tags.join(',') === 'b', 'Delete removes all matching entries and skips unchanged objects')

        arrayResult = start(arrayItems, 'tags')
        enter('')
        click('OK')
        assert((await arrayResult)?.every(item => item.tags.length === 0) === true, 'Explicit empty array replacement clears arrays')

        arrayResult = start(arrayItems, 'tags')
        operation('add')
        enter('')
        click('OK')
        assert((await arrayResult)?.length === 0, 'Adding an empty array does not change existing arrays')

        arrayResult = start(arrayItems, 'tags')
        enter('x\r\ny')
        click('OK')
        assert((await arrayResult)?.every(item => item.tags.join(',') === 'x,y') === true, 'CRLF array input is normalized')

        const sparse: { tags?: string[], score?: string | number }[] = [{}, { tags: ['a'], score: '1' }]
        let sparseResult = start(sparse, 'tags')
        assert(element<HTMLElement>('.uu-edit-current-values').querySelectorAll('.uu-edit-unique-value').length === 2 && element<HTMLElement>('.uu-edit-unique-value').textContent === '<missing>', 'Missing properties count as distinct current values')
        operation('add')
        enter('b')
        click('OK')
        const filled = await sparseResult
        assert(filled?.length === 2 && filled[0].tags?.join(',') === 'b' && filled[1].tags?.join(',') === 'a,b', 'Type inference uses the first object containing a property; missing arrays accept Add')

        sparseResult = start(sparse, 'tags')
        operation('delete')
        enter('a')
        click('OK')
        const sparseDeleted = await sparseResult
        assert(sparseDeleted?.length === 1 && sparseDeleted[0].tags?.length === 0 && !('tags' in sparse[0]), 'Delete does not materialize missing arrays')

        sparseResult = start(sparse, 'tags')
        operation('add')
        enter('')
        click('OK')
        assert((await sparseResult)?.length === 0, 'Adding no items does not materialize missing arrays')

        sparseResult = start(sparse, 'score', { propTypes: { score: 'number' } })
        enter('3.5')
        click('OK')
        assert((await sparseResult)?.every(item => item.score === 3.5) === true, 'Explicit types override runtime string values and populate missing properties')

        const undefinedFirst = [{ score: undefined }, { score: 1 }]
        let undefinedResult = start(undefinedFirst, 'score')
        assert(button('OK').disabled && element<HTMLElement>('.uu-edit-error').textContent?.includes('Unsupported') === true, 'Undefined in the first object requires an explicit type')
        assert(element<HTMLSelectElement>('.uu-edit-operation').getClientRects().length === 0 && element<HTMLTextAreaElement>('.uu-edit-value').getClientRects().length === 0, 'Unsupported types actually hide controls with Bootstrap loaded')
        click('Cancel')
        assert(await undefinedResult === undefined, 'Cancel returns undefined')
        undefinedResult = start(undefinedFirst, 'score', { propTypes: { score: 'number' } })
        enter('4')
        click('OK')
        assert((await undefinedResult)?.every(item => item.score === 4) === true, 'Explicit type permits undefined values')

        const mixedArrays = [{ tags: ['a', 1] }, { tags: null }]
        const mixedResult = start(mixedArrays, 'tags')
        operation('add')
        enter('b')
        click('OK')
        assert(element<HTMLElement>('.uu-edit-error').textContent?.includes('not an array') === true && mixedArrays[0].tags?.join(',') === 'a,1', 'Invalid array operations are reported without modifying any originals')
        operation('replace')
        enter('c')
        click('OK')
        assert((await mixedResult)?.every(item => JSON.stringify(item.tags) === '["c"]') === true, 'Replace can overwrite non-array values')

        const nonStrings = [{ tags: ['1', 1, { x: 1 }] }]
        const nonStringResult = start(nonStrings, 'tags')
        operation('delete')
        enter('1')
        click('OK')
        assert(JSON.stringify((await nonStringResult)?.[0].tags) === '[1,{"x":1}]', 'Delete matches strings without coercing other element types')

        const emptyKeyResult = start([{ '': 'old', 'a.b': 'retained' }], '')
        enter('new')
        click('OK')
        const emptyKeyChanged = await emptyKeyResult
        assert(emptyKeyChanged?.[0][''] === 'new' && emptyKeyChanged[0]['a.b'] === 'retained', 'Empty and dotted keys are literal top-level properties')

        const optionOnly: { added?: string }[] = [{}]
        const optionResult = start(optionOnly, 'added', { title: 'Custom Edit', propTypes: { added: 'string' } })
        assert(element<HTMLElement>('.uu-dialog-title').textContent === 'Custom Edit', 'Custom title is used')
        enter('')
        click('OK')
        assert((await optionResult)?.[0].added === '', 'Option-defined properties are editable even when absent from every object')

        result = start(items, 'tags')
        operation('add')
        const scalarSelect = element<HTMLSelectElement>('.uu-edit-prop')
        scalarSelect.value = '0'
        scalarSelect.dispatchEvent(new Event('change'))
        assert(element<HTMLSelectElement>('.uu-edit-operation').value === 'replace', 'Switching from an array to a string resets to Replace')
        assert(element<HTMLSelectElement>('.uu-edit-operation').getClientRects().length === 0, 'Switching to a string hides the operation selector')
        enter('scalar replacement')
        click('OK')
        assert((await result)?.every(item => typeof item.name === 'string' && item.name === 'scalar replacement') === true, 'A scalar stays a string after switching from array Add')

        result = start(items, 'name')
        enter('discard')
        click('Cancel')
        assert(await result === undefined && items[0].name === 'same', 'Cancel discards edits')
        result = start(items, 'name')
        element<HTMLButtonElement>('.uu-dialog-close').click()
        assert(await result === undefined, 'Close returns undefined')
        result = start(items, 'name')
        document.querySelector('.uu-edit')?.dispatchEvent(new Event('cancel', { cancelable: true }))
        assert(await result === undefined, 'Escape/cancel event returns undefined')

        result = start(items, 'name')
        enter('discard')
        const select = element<HTMLSelectElement>('.uu-edit-prop')
        select.value = '1'
        select.dispatchEvent(new Event('change'))
        click('OK')
        assert((await result)?.length === 0, 'Switching properties discards uncommitted input')

        const noProps = editObjects([{}])
        assert(button('OK').disabled && element<HTMLElement>('.uu-edit-error').textContent === 'No properties to edit.', 'Objects without properties display an explicit error')
        click('Cancel')
        assert(await noProps === undefined, 'An empty-property dialog can be cancelled')
        return `${checks} edit checks passed`
    } finally {
        document.querySelector<HTMLButtonElement>('.uu-edit .uu-dialog-close')?.click()
    }
}
