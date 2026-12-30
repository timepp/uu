import * as uu from '../src/uu.ts'
import { demoItems, type DemoItem } from './demo-data.ts'

function createTestImageUrl(label: string) {
    const width = Math.floor(Math.random() * 481) + 160
    const height = Math.floor(Math.random() * 381) + 100
    const hue = Math.floor(Math.random() * 360)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="hsl(${hue} 65% 55%)"/><text x="50%" y="45%" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="sans-serif" font-size="24">${width} x ${height}</text><text x="50%" y="60%" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="sans-serif" font-size="16">${label}</text></svg>`
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function createWindowTable() {
    const str = uu.stringify(window)
    const newWindow = JSON.parse(str)
    const imageUrls = new WeakMap<object, string>()

    const arr = Object.entries(newWindow).map(([k, v]) => {
        const item = {key: k, value: v, type: typeof v}
        imageUrls.set(item, createTestImageUrl(k))
        return item
    })

    const e = uu.visualizeArray(arr, {
        stateKey: 'windowTable', 
        pageSize: 10,
        tileRenderOption: {
            header: item => {
                const img = document.createElement('img')
                img.src = imageUrls.get(item) || ''
                img.loading = 'lazy'
                img.style.width = '100%'
                img.style.height = 'auto'
                img.style.display = 'block'
                img.style.maxHeight = '200px'
                return img
            },
            hidePropName: true
        },
        wallRenderOption: {
            imageUrl: item => imageUrls.get(item) || ''
        },
        itemActions: {
            ExceptionTest: async (item, index) => {
                throw new Error(`Exception test for item at index ${index}`)
            }
        }
    })

    return e
}

function createLoadMoreTable() {
    const arr = [
        {key: 'item1', value: 'value1', type: 'string'},
        {key: 'item2', value: 'value2', type: 'string'},
        {key: 'item3', value: 'value3', type: 'string'}
    ]
    let total = 3
    const e = uu.visualizeArray(arr, {
        stateKey: 'loadMoreTable',
        pageSize: 20,
        loadMore: () => {
            return new Promise(resolve => {
                if (total >= 10) {
                    resolve([])
                    return
                }
                setTimeout(() => {
                    const newItems = [
                        {key: `item${total + 1}`, value: `value${total + 1}`, type: 'string'},
                        {key: `item${total + 2}`, value: `value${total + 2}`, type: 'string'}
                    ]
                    total += newItems.length
                    resolve(newItems)
                }, 1000)
            })
        }
    })

    return e
}

function createShowcase() {
    let data = [...demoItems]
    let loaded = 24
    const root = uu.createElement(null, 'div', ['uu-demo'])
    uu.createElement(root, 'p', ['text-muted'], '36 synthetic products; 24 initially loaded. All data is fixed, and preview images are generated locally.')
    const guide = uu.createElement(root, 'ul', ['small'])
    for (const text of [
        'Filter category, status, shipping.region, and tags. Ctrl-click adds values; All clears a row. Hidden columns can still filter.',
        'Click a filter name to manage filters: rename, pick a Property or enter an Expression with suggestions, set inline limits and sorting, reorder, or hide and pause a row. Save applies edits; Cancel discards them.',
        'Try text search "eco", or expressions: item.price > 50 && item.featured, item.shipping.region === "North", item.tags.includes("gift"). Press Enter to apply.',
        'Type item. to complete properties and isAvailable()/priceAbove(), or util. for contains(), inRange(), and hasAny(). Both match any part of a name. Try the filter examples below.',
        'Switch table / tile / wall; click sortable headers, choose columns, change page size, or open Charts for price, rating, dates, booleans, and colors.',
        'Select items with checkboxes or Ctrl-click. The options menu offers edit, comparison, selection summaries, and JSON export. Edits last until page reload. Hover and press F to open it; use Sort for random ordering.',
        'Select description to try folded text, currency to see a uniform field, and ["shipping.region"] to contrast a literal dotted key with shipping.region.',
        'Use + to load six more items at a time. Recreate the view or reload the page to restore saved settings; Reset affects only this demo.',
        'Use = and - to advance or go back a page. With multiple visible pagers, focus a button inside the desired view first. Shortcuts pause while editing inputs or while a dialog is open.',
    ]) uu.createElement(guide, 'li', [], text)

    const statusColors: Record<DemoItem['status'], string> = {
        draft: '#6c757d', active: '#198754', 'low-stock': '#b66b00', archived: '#dc3545',
    }
    root.appendChild(uu.createSizeBar(null, Object.entries(statusColors).map(([name, color]) => ({
        name, color, value: demoItems.filter(item => item.status === name).length,
    })), 'products'))
    const controls = uu.createElement(root, 'div', ['d-flex', 'gap-2', 'my-2'])
    const feedback = uu.createElement(root, 'div', ['alert', 'alert-secondary', 'small'], 'Click a product name or use a selection action to see feedback.')
    feedback.setAttribute('role', 'status')
    feedback.setAttribute('aria-live', 'polite')
    const host = uu.createElement(root, 'div', ['uu-demo-view'])
    const filterUtils = {
        'contains(text: string, keyword: string) // Case-insensitive search': (text: string, keyword: string) =>
            text.toLowerCase().includes(keyword.toLowerCase()),
        'inRange(value: number, min: number, max: number) // Inclusive bounds': (value: number, min: number, max: number) =>
            value >= min && value <= max,
        'hasAny(values: string[], ...choices: string[]) // Match any tag': (values: string[], ...choices: string[]) =>
            choices.some(choice => values.includes(choice)),
    }
    const stateKey = 'uu-feature-demo'
    const imageUrls = new Map<string, string>()
    function imageUrl(item: DemoItem) {
        let url = imageUrls.get(item.id)
        if (!url) {
            url = createTestImageUrl(item.id)
            imageUrls.set(item.id, url)
        }
        return url
    }
    function render() {
        const items = data.slice(0, loaded)
        const view = uu.visualizeArray(items, {
            stateKey,
            pageSize: 6,
            flattenNestedObjects: true,
            initialFilterProps: ['category', 'status', 'shipping.region', 'tags'],
            stringFoldThreshold: 70,
            filterUtils,
            filterItemMethods: {
                isAvailable: item => item.stock > 0 && item.status !== 'archived',
                'priceAbove(minimum: number) // Minimum price (exclusive)': (item, minimum: number) => item.price > minimum,
            },
            sortBy: [{ prop: 'status', order: 'asc' }, { prop: 'price', order: 'desc' }],
            getSortingValue: (item, prop) => prop === 'status'
                ? ['active', 'low-stock', 'draft', 'archived'].indexOf(item.status)
                : undefined,
            renderOption: {
                propOptions: {
                    name: {
                        onClick: item => {
                            feedback.textContent = `${item.id}: ${item.name}; ${item.shipping.region}; stock ${item.stock}.`
                            return true
                        },
                    },
                    price: { formatter: item => `$${item.price.toFixed(2)}`, style: { textAlign: 'right', whiteSpace: 'nowrap' } },
                    status: {
                        formatter: item => uu.createElement(null, 'span', ['badge'], item.status, { backgroundColor: statusColors[item.status] }),
                    },
                    featured: { formatter: item => item.featured ? 'Yes' : 'No' },
                    color: {
                        formatter: item => uu.createElement(null, 'span', ['badge'], item.color, { backgroundColor: item.color }),
                    },
                },
            },
            tableRenderOption: { props: ['name', 'category', 'status', 'price', 'stock', 'shipping.region', 'tags', 'featured'] },
            tileRenderOption: {
                props: ['name', 'status', 'price', 'rating', 'tags'],
                header: item => uu.createElement(null, 'img', [], undefined, {
                    width: '100%', height: '160px', objectFit: 'cover',
                }, { src: imageUrl(item), alt: item.name, loading: 'lazy' }),
            },
            wallRenderOption: {
                props: ['name', 'price', 'status'],
                imageUrl,
                imageWidth: '220px',
                rowGap: '10px',
            },
            itemActions: (item: DemoItem) => ({
                Inspect: () => { void uu.showDialog(item.name, uu.visualizeObject(item), { actions: ['Close'] }) },
            }),
            multiItemActions: {
                edit: async selected => {
                    const source = Symbol('source')
                    const changed = await uu.editObjects(selected.map(item => ({ ...item, [source]: item })), {
                        title: `Edit selected ${selected.length} products`,
                        propTypes: { tags: 'array', note: 'string' },
                        propValues: { status: Object.keys(statusColors), tags: [...new Set(data.flatMap(item => item.tags))] },
                    })
                    if (changed === undefined) return
                    const replacements = new Map(changed.map(({ [source]: original, ...item }) => [original, item]))
                    data = data.map(item => replacements.get(item) ?? item)
                    feedback.textContent = `${changed.length} products edited. Changes last until page reload.`
                    if (changed.length > 0) render()
                },
                'Selection Summary': selected => {
                    feedback.textContent = `${selected.length} selected: ${selected.map(item => item.id).join(', ')}; combined price $${selected.reduce((sum, item) => sum + item.price, 0).toFixed(2)}.`
                },
                'Export Selected JSON': selected => uu.triggerDownload(selected, 'uu-demo-selection.json'),
            },
            onPropertyValueClick: (property, value) => {
                feedback.textContent = `Chart value clicked: ${property} = ${value}.`
            },
            loadMore: async () => {
                const next = data.slice(loaded, loaded + 6)
                loaded += next.length
                feedback.textContent = next.length ? `Loaded ${loaded} / ${data.length} products.` : 'All 36 products are loaded.'
                return next
            },
        })
        host.replaceChildren(view)
    }
    uu.createButton(controls, ['btn-outline-secondary'], 'Recreate view (restore settings)', render)
    uu.createButton(controls, ['btn-outline-danger'], 'Reset demo settings', () => {
        localStorage.removeItem(stateKey)
        localStorage.removeItem(`${stateKey}:property-filter`)
        feedback.textContent = 'Demo settings reset.'
        render()
    })
    const examples = uu.createElement(null, 'div', ['d-flex', 'flex-wrap', 'gap-2', 'my-2'])
    host.before(examples)
    for (const expression of [
        'util.contains(item.name, "lamp")',
        'util.inRange(item.price, 25, 100)',
        'util.hasAny(item.tags, "eco", "gift")',
        'item.isAvailable()',
        'item.priceAbove(100)',
    ]) {
        uu.createButton(examples, ['btn-outline-secondary', 'btn-sm'], expression, () => {
            const input = host.querySelector<HTMLInputElement>('.uu-va-filter')!
            input.value = expression
            input.dispatchEvent(new Event('input', { bubbles: true }))
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
            input.focus()
        })
    }
    render()
    return root
}

function createInputControlsExample() {
    const root = uu.createElement(null, 'div')
    const candidates = ['alpha', 'alpine', 'beta', 'gamma']
    const suggest: uu.SuggestionFunction = (text, available) =>
        available.filter(value => value.toLowerCase().includes(text.toLowerCase()))
    uu.createElement(root, 'p', [], 'Type beta;al;gamma, place the cursor in al, navigate with arrow keys, and accept with Enter, Tab, or a mouse click. Only that token changes; selected values are excluded. Try IME input and Escape, then scroll or resize with the popup open.')
    const suggestions = uu.createSuggestionEditControl(candidates, suggest)
    suggestions.input.placeholder = 'Suggestions; separated; by semicolons'
    suggestions.input.setAttribute('aria-label', 'Semicolon-separated suggestions')
    root.appendChild(suggestions.element)
    const selected = uu.createElement(root, 'p', ['text-muted', 'mt-2'])
    suggestions.input.addEventListener('suggestion-selected', event => {
        selected.textContent = `Accepted with ${(event as CustomEvent<{ trigger: string }>).detail.trigger}: ${suggestions.input.value}`
    })
    uu.createElement(root, 'p', ['mt-3'], 'Complete an expression such as item.na. This enhances an existing input and replaces the property at the cursor. Disable and re-enable completion to inspect restored input attributes.')
    const expression = uu.createElement(root, 'input', ['form-control'], '', {}, {
        value: 'item.na', role: 'searchbox', autocomplete: 'on', ariaLabel: 'Expression completion',
    })
    const attributes = uu.createElement(root, 'p', ['text-muted', 'mt-2'])
    let enhanced: uu.SuggestionEditControl | undefined
    function toggleCompletion() {
        if (enhanced) {
            enhanced.dispose()
            enhanced = undefined
        } else {
            enhanced = uu.createSuggestionEditControl(['name', 'category', 'price', 'rating'], suggest, {
                input: expression,
                excludeSelected: false,
                getContext: (text, cursor) => {
                    const start = text.lastIndexOf('.', cursor - 1) + 1
                    const suffix = text.slice(cursor).match(/^\w*/)?.[0] || ''
                    return { start, end: cursor + suffix.length, text: text.slice(start, cursor) }
                },
            })
        }
        toggle.textContent = enhanced ? 'Disable completion (dispose)' : 'Enable completion'
        attributes.textContent = `role=${expression.getAttribute('role')}; autocomplete=${expression.autocomplete}`
    }
    const toggle = uu.createButton(root, ['btn', 'btn-outline-secondary'], '', toggleCompletion)
    toggleCompletion()
    uu.createElement(root, 'p', [], 'Tags support new values, remove buttons, and two-step Backspace deletion.')
    const tokens = uu.createTokenEditControl(candidates, suggest, 'Tags')
    tokens.setValues(['beta'])
    root.appendChild(tokens.element)
    const values = uu.createElement(root, 'pre', ['mt-2'], JSON.stringify(tokens.getValues()))
    tokens.input.addEventListener('input', () => { values.textContent = JSON.stringify(tokens.getValues()) })
    uu.createButton(root, ['btn', 'btn-outline-secondary'], 'Reset tags (trim and deduplicate)', () => {
        tokens.setValues([' beta ', '', 'alpha', 'beta'])
    })
    return root
}

function createProgressExample() {
    const root = uu.createElement(null, 'div')
    uu.createElement(root, 'p', [], 'Append a scrollable plain-text log, replace the status, or close automatically. The native progress bar is custom content; the completion button stays visible. Escape dismisses a running dialog.')
    const feedback = uu.createElement(root, 'p', ['text-muted'], 'Choose a progress mode.')
    let completed: uu.ProgressDialog | undefined
    for (const mode of ['Append log', 'Replace status', 'Close automatically']) {
        uu.createButton(root, ['btn', 'btn-outline-secondary', 'me-2'], mode, async () => {
            const progress = new uu.ProgressDialog({ style: { width: '60vw', height: '40vh' } })
            const meter = uu.createElement(progress.content, 'progress', [], '', { width: '100%', flexShrink: '0' }, { max: 3, value: 0 })
            progress.show('Starting...\n')
            for (let step = 1; step <= 3; step++) {
                await new Promise(resolve => setTimeout(resolve, 500))
                if (!progress.dialog.open) {
                    feedback.textContent = 'Progress dismissed before completion.'
                    return
                }
                meter.value = step
                const message = `Completed step ${step} of 3\n`
                if (mode === 'Append log') {
                    progress.show(Array.from({ length: 20 }, (_, line) =>
                        `Step ${step}, line ${line + 1}: <plain text> ${'long log entry '.repeat(12)}\n`).join('') + message)
                }
                else progress.setMessage(message)
            }
            if (mode === 'Close automatically') {
                progress.close()
                feedback.textContent = 'Completed and closed automatically.'
            } else {
                completed = progress
                progress.showCloseButton(() => { feedback.textContent = 'Completion callback ran. Reopen the result to reuse the dialog.' })
                feedback.textContent = 'Completed; close the result when ready.'
            }
        })
    }
    uu.createButton(root, ['btn', 'btn-outline-secondary'], 'Reopen completed result', () => {
        if (!completed) {
            feedback.textContent = 'Complete an append-log or replace-status run first.'
            return
        }
        completed.showCloseButton(() => { feedback.textContent = 'Reopened result closed.' })
        completed.show('\nReopened the same dialog.\n')
    })
    return root
}

function createPagerKeyboardExample() {
    const root = uu.createElement(null, 'div')
    uu.createElement(root, 'p', [], 'Use = / - to page. With one visible pager on the page, shortcuts work anywhere outside an editor. Show the second view or expand the showcase to try multiple pagers: focus a toolbar button in the desired view. Open dialogs, IME input, and Ctrl/Alt/Meta combinations suspend shortcuts; first/last page buttons enforce boundaries.')
    uu.createElement(root, 'input', ['form-control', 'mb-2'], '', {}, {
        placeholder: 'Type = and - here; pages stay unchanged', ariaLabel: 'Pager shortcut exclusion',
    })
    const views = uu.createElement(root, 'div', ['d-flex', 'flex-wrap', 'gap-2'])
    const data = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, name: `Keyboard item ${index + 1}` }))
    const first = uu.visualizeArray(data, { pageSize: 3, renderStyles: ['table'] })
    const second = uu.visualizeArray(data, { pageSize: 4, renderStyles: ['table'] })
    views.append(first, second)
    second.hidden = true
    uu.createButton(root, ['btn', 'btn-outline-secondary', 'mt-2'], 'Show / hide second pager', () => {
        second.hidden = !second.hidden
    })
    uu.createButton(root, ['btn', 'btn-outline-secondary', 'mt-2', 'ms-2'], 'Open dialog (pause shortcuts)', () => {
        void uu.showDialog('Pager shortcuts paused', 'Press = or -; close this dialog to resume.', { actions: ['Close'] })
    })
    return root
}

function createSelectedLayoutExample() {
    const root = uu.createElement(null, 'div')
    const fields = ['fileSize', 'artist', ...Array.from({ length: 8 }, (_, index) => `Long selected field ${index + 1}`)]
    const feedback = uu.createElement(root, 'p', ['text-muted'], 'Two short fields fill the status row; many long fields scroll horizontally with complete labels. Drag chips to reorder or use their remove buttons.')
    for (const count of [2, fields.length]) {
        uu.createButton(root, ['btn', 'btn-outline-secondary', 'me-2'], `Select ${count} fields`, async () => {
            const selection = await uu.showSelection('Selected field layout', fields, {
                initialSelection: fields.slice(0, count), showOrder: true,
                dlgStyle: { width: '420px' },
            })
            feedback.textContent = selection === undefined ? 'Selection cancelled.' : `Selected: ${selection.join(', ') || '(none)'}`
        })
    }
    uu.createElement(root, 'p', ['mt-2'], 'Open Sort in the narrow table below. Select more fields and scroll the status row; the Sort label stays visible.')
    const view = uu.visualizeArray([Object.fromEntries(fields.map((field, index) => [field, index]))], {
        renderStyles: ['table'],
        tableRenderOption: { props: fields.slice(0, 2) },
        sortBy: fields.map((prop, index) => ({ prop, order: index % 2 ? 'asc' : 'desc' })),
    })
    view.style.maxWidth = '420px'
    root.appendChild(view)
    return root
}

uu.enablePagerKeyboardNavigation(document.body)
uu.createFoldableArea(document.body, 'Input suggestions and tags', createInputControlsExample(), false)
uu.createFoldableArea(document.body, 'Updating progress', createProgressExample, false)
uu.createFoldableArea(document.body, 'Pager keyboard navigation', createPagerKeyboardExample)
uu.createFoldableArea(document.body, 'Sorting and selection layout', createSelectedLayoutExample, false)
uu.createFoldableArea(document.body, 'UU Feature Showcase', createShowcase, false)
uu.createFoldableArea(document.body, 'Load More Table', createLoadMoreTable())
uu.createFoldableArea(document.body, 'Window Table', createWindowTable())