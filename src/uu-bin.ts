export type Bin = { start: number, size: number }

const interval = /^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/

export function compareFilterValues(a: string, b: string) {
    const left = interval.exec(a)
    const right = interval.exec(b)
    if (left && right) {
        return Number(left[1]) - Number(right[1]) || Number(left[2]) - Number(right[2]) || a.localeCompare(b)
    }
    if (left || right) return left ? -1 : 1
    return a.localeCompare(b)
}

function validateBin(start: number, size: number) {
    if (!Number.isFinite(start) || !Number.isFinite(size) || size <= 0) {
        throw new RangeError('Bin requires a finite start and a positive finite size')
    }
}

export function parseBin(text?: string): Bin | undefined {
    if (!text?.trim()) return undefined
    const parts = text.split(',').map(part => part.trim())
    if (parts.length > 2 || parts.some(part => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(part))) {
        throw new TypeError('Bin must be size or start,size')
    }
    const start = parts.length === 2 ? Number(parts[0]) : 0
    const size = Number(parts[parts.length - 1])
    validateBin(start, size)
    return { start, size }
}

export function sameBin(a?: string, b?: string) {
    if (a === b) return true
    const left = parseBin(a)
    const right = parseBin(b)
    return left?.start === right?.start && left?.size === right?.size
}

function decimal(value: number) {
    const [digits, exponent] = value.toExponential().split('e')
    const fraction = digits.split('.')[1]?.length ?? 0
    return { coefficient: BigInt(digits.replace('.', '')), exponent: Number(exponent) - fraction }
}

function formatBoundary(coefficient: bigint, exponent: number) {
    if (coefficient === 0n) return '0'
    if (exponent >= 0) return String(coefficient) + '0'.repeat(exponent)
    const digits = String(coefficient < 0n ? -coefficient : coefficient).padStart(1 - exponent, '0')
    const fraction = digits.slice(exponent).replace(/0+$/, '')
    return (coefficient < 0n ? '-' : '') + digits.slice(0, exponent) + (fraction ? `.${fraction}` : '')
}

export function bin(value: unknown, ...args: [size: number] | [start: number, size: number]) {
    if (args.length !== 1 && args.length !== 2) throw new TypeError('Use bin(value, size) or bin(value, start, size)')
    const [start, size] = args.length === 1 ? [0, args[0]] : args
    validateBin(start, size)
    return binValue(value, { start, size })
}

export function binValue(value: unknown, { start, size }: Bin) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return value
    const whole = Math.floor(value)
    if (Number.isSafeInteger(whole) && Number.isSafeInteger(start) && Number.isSafeInteger(size)
        && Number.isSafeInteger(whole - start)) {
        const remainder = (whole - start) % size
        const lower = whole - (remainder < 0 ? remainder + size : remainder)
        if (Number.isSafeInteger(lower) && Number.isSafeInteger(lower + size)) return `${lower}-${lower + size}`
    }

    // Use a common decimal scale so boundaries such as 0.3 / 0.1 stay exact.
    const parts = [value, start, size].map(decimal)
    const exponent = Math.min(...parts.map(part => part.exponent))
    const [v, origin, width] = parts.map(part => part.coefficient * 10n ** BigInt(part.exponent - exponent))
    const remainder = (v - origin) % width
    const lower = v - (remainder < 0n ? remainder + width : remainder)
    return `${formatBoundary(lower, exponent)}-${formatBoundary(lower + width, exponent)}`
}
