import { parseDate } from './tu-datetime.ts'
import { bin } from './uu-bin.ts'

function ext(path: string) {
    if (typeof path !== 'string') return ''
    const dot = path.lastIndexOf('.')
    return dot > Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) ? path.slice(dot + 1) : ''
}

function localDate(value: string | number | Date) {
    if (value instanceof Date) return value
    if (typeof value === 'number') return new Date(value)
    if (typeof value !== 'string') return
    const text = value.trim()
    if (!text) return
    if (/^\d{4}$/.test(text)) return parseDate(`${text}-01-01`)
    if (/^\d{4}-\d{2}$/.test(text)) return parseDate(`${text}-01`)
    const day = /^\d{4}-\d{2}-\d{2}(?=$|[Tt ])/.exec(text)?.[0]
    if (!day) return new Date(text)
    // Date normalizes overflowing days such as February 30 into the next month.
    const dayOfMonth = Number(day.slice(8))
    if (dayOfMonth > 28 && new Date(day).getUTCDate() !== dayOfMonth) return
    return parseDate(text.replace(' ', 'T'))
}

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function dateStr(value: string | number | Date, fmt: string) {
    const date = localDate(value)
    if (!date || !Number.isFinite(date.getTime())) return ''
    const pad = (n: number, width = 2) => String(n).padStart(width, '0')
    const year = date.getFullYear()
    const month = date.getMonth()
    const day = date.getDate()
    const weekday = date.getDay()
    const hour = date.getHours()
    const offset = -date.getTimezoneOffset()
    return fmt.replace(/%./g, token => {
        switch (token) {
            case '%%': return '%'
            case '%Y': return pad(year, 4)
            case '%y': return pad(year % 100)
            case '%m': return pad(month + 1)
            case '%d': return pad(day)
            case '%e': return String(day).padStart(2)
            case '%F': return `${pad(year, 4)}-${pad(month + 1)}-${pad(day)}`
            case '%H': return pad(hour)
            case '%I': return pad(hour % 12 || 12)
            case '%p': return hour < 12 ? 'AM' : 'PM'
            case '%M': return pad(date.getMinutes())
            case '%S': return pad(date.getSeconds())
            case '%L': return pad(date.getMilliseconds(), 3)
            case '%f': return pad(date.getMilliseconds(), 3) + '000'
            case '%R': return `${pad(hour)}:${pad(date.getMinutes())}`
            case '%T': return `${pad(hour)}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
            case '%a': return weekdays[weekday].slice(0, 3)
            case '%A': return weekdays[weekday]
            case '%b': return months[month].slice(0, 3)
            case '%B': return months[month]
            case '%w': return String(weekday)
            case '%u': return String(weekday || 7)
            case '%j': return pad(1 + (Date.UTC(year, month, day) - Date.UTC(year, 0, 1)) / 86400000, 3)
            case '%s': return String(Math.floor(date.getTime() / 1000))
            case '%z': return (offset < 0 ? '-' : '+') + pad(Math.floor(Math.abs(offset) / 60)) + pad(Math.abs(offset) % 60)
            default: throw new RangeError(`Unsupported date format: ${token}`)
        }
    })
}

export function parseFilterFunctions<F extends (...args: never[]) => unknown>(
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

export const builtInUtilities = parseFilterFunctions({
    'bin(value, size) or bin(value, start, size)': bin,
    'ext(path)': ext,
    'dateStr(date, fmt)': dateStr,
}, 'utility')

export const builtInFunctions = Object.fromEntries([...builtInUtilities].map(([name, { fn }]) => [name, fn]))
