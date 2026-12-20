import { createButton, createElement } from './uu-dom.ts'
import { ensureDialogStyles, type DialogOptions } from './uu-dialog.ts'
import { registerDomResource, registerModule, unregisterDomResource } from './uu-runtime-state.ts'
import type { MaybePromise } from './tu.ts'

export class ProgressDialog {
    readonly dialog: HTMLDialogElement
    readonly content: HTMLDivElement
    readonly message: HTMLDivElement
    private runtimeId?: string
    private closeButton?: HTMLButtonElement

    constructor(options: Pick<DialogOptions, 'classes' | 'style'> = {}) {
        ensureDialogStyles()
        this.dialog = createElement(null, 'dialog', ['uu-progress', ...(options.classes || [])], '', {
            boxSizing: 'border-box', width: '80vw', height: '80vh',
            maxWidth: 'calc(100vw - 24px)', maxHeight: 'calc(100vh - 24px)',
            ...(options.style || {})
        })
        this.content = createElement(this.dialog, 'div', ['uu-progress-content'], '', {
            display: 'flex', flexDirection: 'column', height: '100%', minHeight: '0'
        })
        this.message = createElement(this.content, 'div', ['uu-progress-message'], '', {
            flex: '1', minHeight: '0', minWidth: '0', overflow: 'auto',
            padding: '1em', fontFamily: 'monospace', whiteSpace: 'pre'
        })
        this.dialog.addEventListener('close', () => {
            if (!this.dialog.open) this.remove()
        })
    }

    show(message: string) {
        this.message.textContent += message
        this.open()
    }

    setMessage(message: string) {
        this.message.textContent = message
        this.open()
    }

    showCloseButton(onClose?: () => MaybePromise<void>) {
        this.dialog.classList.remove('uu-is-loading')
        if (!this.closeButton) {
            const actions = createElement(this.content, 'div', ['uu-progress-actions', 'text-center', 'mt-2'], '', { flexShrink: '0' })
            this.closeButton = createElement(actions, 'button', ['uu-progress-close', 'btn', 'btn-primary'], 'Close', {}, { type: 'button' })
        }
        this.closeButton.onclick = async () => {
            this.close()
            await onClose?.()
        }
    }

    close() {
        if (this.dialog.open) this.dialog.close()
        this.remove()
    }

    private open() {
        if (!this.dialog.isConnected) document.body.appendChild(this.dialog)
        if (!this.runtimeId) this.runtimeId = registerDomResource(this.dialog, 'uu-progress', 'progress-dialog')
        if (!this.dialog.open) {
            this.dialog.classList.toggle('uu-is-loading', !this.closeButton)
            this.dialog.showModal()
        }
    }

    private remove() {
        this.dialog.remove()
        if (this.runtimeId) unregisterDomResource(this.runtimeId)
        this.runtimeId = undefined
    }
}

export async function asyncGet<T>(fn: () => T): Promise<T> {
    await new Promise(resolve => setTimeout(resolve, 100))
    return fn()
}

export function asyncCallFunctionWithProgress(fn: () => void, hint = 'Please wait...') {
    setTimeout(() => {
        callAsyncFunctionWithProgress(() => asyncGet(fn), hint)
    }, 0)
}

export async function callAsyncFunctionWithProgress<T>(fn: () => MaybePromise<T>, hint = 'Please wait...'): Promise<T> {
    const dialog = createElement(document.body, 'dialog', ['uu-progress', 'uu-is-loading'])
    const runtimeId = registerDomResource(dialog, 'uu-progress', 'progress-dialog')
    const content = createElement(dialog, 'div', ['uu-progress-content'], '', { textAlign: 'center' })
    createElement(content, 'h4', ['uu-progress-title', 'm-2', 'text-center'], hint)
    const spinner = createElement(content, 'div', ['uu-progress-spinner', 'spinner-border', 'text-primary'])
    dialog.showModal()
    try {
        const result = await fn()
        dialog.close()
        dialog.remove()
        unregisterDomResource(runtimeId)
        return result
    } catch (error) {
        dialog.classList.remove('uu-is-loading')
        dialog.classList.add('uu-has-error')
        spinner.remove()
        createElement(content, 'div', ['uu-progress-error', 'text-danger', 'mt-2'], 'Error occurred:')
        createElement(content, 'hr')
        const message = error instanceof Error ? error.stack || error.message
            : typeof error === 'string' ? error
            : JSON.stringify(error, null, 2)
        createElement(content, 'pre', ['uu-progress-message', 'text-start', 'overflow-auto'], message)
        createElement(content, 'hr')
        const buttons = createElement(content, 'div', ['uu-progress-actions', 'text-center', 'mt-2'])
        createButton(buttons, ['uu-progress-close', 'btn', 'btn-primary'], 'Close', () => {
            dialog.close()
            dialog.remove()
            unregisterDomResource(runtimeId)
        })
        throw error
    }
}

export const withUI = callAsyncFunctionWithProgress

registerModule('uu-progress')