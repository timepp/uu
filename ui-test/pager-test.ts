import { enablePagerKeyboardNavigation, Pager } from '../src/uu-pager.ts'

export function runPagerKeyboardTests() {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const first = document.createElement('div')
    first.className = 'uu-va'
    host.appendChild(first)
    const pager = new Pager(12, 3, () => {})
    first.appendChild(pager.toolbar)
    const disable = enablePagerKeyboardNavigation(host)
    let checks = 0
    function assert(condition: boolean, name: string) {
        if (!condition) throw new Error(name)
        checks++
    }
    function press(target: EventTarget, key: string, options: KeyboardEventInit = {}) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
        target.dispatchEvent(event)
        return event
    }
    try {
        assert(press(document.body, '=').defaultPrevented && pager.currentPage === 1, 'A single pager responds without focus inside the view')
        press(document.body, '-')
        assert(pager.currentPage === 0, 'Minus returns to the previous page')
        assert(!press(document.body, '-').defaultPrevented, 'A disabled previous button leaves the key untouched')
        for (const tag of ['input', 'textarea', 'select'] as const) {
            const input = document.createElement(tag)
            first.appendChild(input)
            assert(!press(input, '=').defaultPrevented && pager.currentPage === 0, 'Editable controls retain their keys')
            input.remove()
        }
        const editable = document.createElement('span')
        editable.contentEditable = 'true'
        first.appendChild(editable)
        assert(!press(editable, '=').defaultPrevented, 'Contenteditable retains its keys')
        editable.remove()
        assert(!press(document.body, '=', { isComposing: true }).defaultPrevented, 'IME keys are ignored')
        assert(!press(document.body, '=', { ctrlKey: true }).defaultPrevented, 'Modified keys are ignored')
        const dialog = document.createElement('dialog')
        document.body.appendChild(dialog)
        dialog.showModal()
        assert(!press(document.body, '=').defaultPrevented, 'Open dialogs suspend page shortcuts')
        dialog.close()
        dialog.remove()

        const bottomPager = pager.createView()
        first.appendChild(bottomPager)
        const bottomNext = bottomPager.querySelector<HTMLButtonElement>('.uu-pager-next')!
        const bottomStatus = bottomPager.querySelector<HTMLElement>('.uu-pager-status')!
        bottomNext.click()
        assert(pager.currentPage === 1 && pager.pageText.textContent === '2 / 4' && bottomStatus.textContent === '2 / 4', 'Both pager views share the current page')
        press(document.body, '=')
        assert(pager.currentPage === 2, 'Synchronized pager views handle a shortcut once')
        pager.lastBtn.click()
        assert(bottomNext.disabled && bottomNext.classList.contains('uu-is-disabled'), 'Both pager views disable next on the last page')
        pager.setTotalItems(5)
        pager.setPageSize(2)
        pager.refreshCurrentPage()
        assert(bottomStatus.textContent === '3 / 3' && bottomPager.querySelector('.uu-pager-size')!.textContent === pager.pageSizeCtrl.textContent, 'Both pager views reflect total and page size changes')
        pager.setTotalItems(12)
        pager.setPageSize(3)
        pager.gotoPage(0)

        const second = document.createElement('div')
        second.className = 'uu-va'
        host.appendChild(second)
        const otherPager = new Pager(12, 3, () => {})
        second.appendChild(otherPager.toolbar)
        assert(!press(document.body, '=').defaultPrevented, 'Multiple visible pagers require an unambiguous view')
        press(otherPager.nextBtn, '=')
        assert(otherPager.currentPage === 1 && pager.currentPage === 0, 'A key inside a view affects only its pager')
        second.hidden = true
        press(document.body, '=')
        assert(pager.currentPage === 1 && otherPager.currentPage === 1, 'Hidden pagers are excluded')
        disable()
        assert(!press(document.body, '=').defaultPrevented && pager.currentPage === 1, 'Disposal disables shortcuts')
        return { checks }
    } finally {
        disable()
        host.remove()
    }
}
