# UU

UU aims to provide the following reusable constructs for modern development:

- script development using typescript and Deno
- web development using typescript and Vite, without any transpilation step

## Usage

### Without a package installation

`uu` can be used directly from esm.sh. The `/cdn` entry pins dependencies that
must remain singletons, such as CodeMirror, so callers do not need to provide a
long `?deps=` query.

```typescript
    const arr = [
        {age: 20, name: 'Alice'},
        {age: 22, name: 'Bob'},
        ...
    ]
  const uu = await import('https://esm.sh/jsr/@timepp/uu@1.0.22/cdn')
    document.body.appendChild(uu.visualizeArray())
```

Input areas resolve initial values in this order: defaults, the most recent
saved history, then explicitly supplied runtime parameters.

```typescript
const defaults = { query: '', limit: 20 }
const runtimeParams = { query: 'status:active' }
const input = uu.createInputArea(parent, defaults, {}, 'table', 'search', runtimeParams)
```

`createDataArea()` catches synchronous and asynchronous renderer failures, logs
the error, and displays its message as plain text in the content area. Failed
content can still be folded, and clicking the render button again retries with
the current inputs and clears the previous error state.
 
### With package installation

`npm install tpuu`

JavaScript UI dependencies are managed through npm and loaded lazily when their
features are first used. Bootstrap CSS is also loaded automatically from a
pinned CDN URL when the first UU element is created. If the application already
provides Bootstrap 5, UU reuses it instead of adding another stylesheet.

Font Awesome and UU's shared dialog styles are initialized automatically when
`fa()` and `showDialog()` are first used. Applications can load custom Bootstrap
and Font Awesome stylesheet URLs ahead of time:

```typescript
import { enableBootstrap, enableFontAwesome } from 'tpuu'

enableBootstrap('https://example.com/bootstrap/css/bootstrap.min.css')
enableFontAwesome('https://example.com/font-awesome/css/all.min.css')
```

To prevent UU from loading Bootstrap—for example when the host supplies
Bootstrap later or uses its own compatible styles—disable automatic loading
before creating any UU elements:

```typescript
import { setBootstrapAutoLoad } from 'tpuu'

setBootstrapAutoLoad(false)
```

Importing `uu.ts` itself has no browser side effects. `enableBootstrap()` and
`enableFontAwesome()` remain available for explicit early initialization.

Selection option comments inherit the button text color in normal, hover, and
selected states.

## Suggestion and token inputs

`createSuggestionEditControl(candidates, suggest, options)` completes the token
at the cursor. The suggestion callback receives its text and available candidates.
The default separator is `;`, and already selected values are excluded.
Use `getContext(text, cursor)` to return `{ start, end, text }` for expression
completion, `excludeSelected: false` to retain selected candidates, and
`allowCreate: true` to offer a new value. Pass `input` to enhance an existing input.
Return `undefined` from `getContext` to suppress completion outside its trigger.
When accepting a candidate, `getContext` also receives the chosen suggestion as
its third argument, allowing the replacement range to include existing call syntax.
Use `renderSuggestion(suggestion)` to customize each option's display while
preserving its insertion value.

```typescript
const suggest = (text: string, candidates: string[]) =>
    candidates.filter(value => value.toLowerCase().includes(text.toLowerCase()))
const control = uu.createSuggestionEditControl(['alpha', 'beta'], suggest)
document.body.append(control.element)
```

Arrow keys navigate suggestions; Enter or Tab accepts one, and Escape closes the
popup. IME composition retains input-method key handling. Accepting a suggestion
emits `input`, followed by `suggestion-selected` with `detail.trigger` equal to
`Enter`, `Tab`, or `mouse`. Consumers can use the trigger to distinguish selection
from submitting a form. Popup position follows scrolling and resizing.

`createTokenEditControl(candidates, suggest, label)` adds removable tokens and
creation of new values. `setValues(values)` trims and deduplicates values while
preserving order; `getValues()` includes pending input. Enter commits a value.
With an empty input, the first Backspace selects the last token and the second
removes it. Token styles initialize automatically and use `uu-token-edit-*` hooks.

Both controls expose `element`, `input`, and `dispose()`. Call `dispose()` before
removing a control to release listeners; suggestion controls also restore the
original accessibility and autocomplete attributes of an enhanced input.

## Updating progress

`ProgressDialog` opens on the first message and supports streaming logs or a
single changing status. Its message is plain text and scrolls independently of
the completion button.

```typescript
const progress = new uu.ProgressDialog({ style: { width: '60vw', height: '50vh' } })
progress.show('Starting...\n')
progress.show('Reading files...\n')
progress.setMessage('Finished')
progress.showCloseButton(() => console.log('Closed'))
```

Use `close()` for automatic completion, or `showCloseButton(onClose)` to leave
the result visible until dismissed. The optional callback can be asynchronous.
`dialog`, `content`, and `message` expose elements for custom content such as a
native progress bar. Closing removes the dialog and releases its runtime resource;
later messages reopen it. `withUI()` retains its task-oriented loading and error
handling.

## Pager keyboard navigation

Enable shortcuts for an explicit container:

```typescript
const disableShortcuts = uu.enablePagerKeyboardNavigation(container)
// Call disableShortcuts() when removing the container.
```

`=` advances and `-` goes back. A single visible pager in the container can be
controlled from anywhere on the page. Synchronized views of one pager count as
one pager. With multiple pagers, keys originating
inside a `uu-va` view affect that view's pager; ambiguous targets retain normal
key handling. Editable fields, IME composition, modified keys, disabled page
buttons, and open dialogs retain their own handling. Enable once per container
and dispose the listener when that container is removed.

Selected items in sorting and selection dialogs use the remaining status-row
width. Their labels retain their full width and scroll horizontally as a group
when necessary.

## Editing multiple objects

`editObjects(objects, options)` opens a dialog to edit one top-level property
across multiple objects. Properties come from all objects, `propTypes`, and `propValues`.
Types are inferred from the first object containing the property, unless
overridden in `propTypes`. Supported types are `string`, `number`, `boolean`, and `array`.

```typescript
const changed = await uu.editObjects(items, {
    title: 'Edit selected items',
    propTypes: { tags: 'array', price: 'number' },
    propValues: { status: ['draft', 'active'], tags: ['eco', 'gift'] },
})
if (changed) {
    // Persist these changed copies; the original items have not been mutated.
}
```

The editor starts with a **prop name** input group, followed by a headerless table
with three labeled rows: **value type**, **current value(s)**, and **new value**.
The current-values cell shows unique values as padded, bordered inline spans.
Strings appear as plain text, without surrounding quotes. Empty strings display
as `<empty>` and missing properties as `<missing>`, both with pale-yellow backgrounds.
Literal strings containing these labels retain ordinary value styling.
The spans wrap naturally with vertical spacing between rows, in first-seen order.
Arrays use structural equality for deduplication. Missing
properties and explicit `undefined` remain distinct. The preview shows up to five
values, each shortened to 80 characters. When values are omitted or shortened,
a `...` item follows the visible values with the same styling. Clicking it or pressing Enter/Space
while it is focused opens all unique values in a scrollable dialog.
The separate **New value** input starts empty when changing properties or operations.
Strings, finite numbers, and booleans support replacement without an operation
selector. Booleans use a true/false dropdown. Arrays show the operation selector and support Replace,
Add (append, retaining duplicates), and Delete (remove all matching strings).
Enter one string per line, with no trimming; empty input means an empty array.
Existing non-string array elements are retained by Add and Delete.
Add and Delete treat missing/undefined values as empty arrays and reject other
non-array values; Replace can overwrite any value using the selected type.

`propValues` limits a property's new values to a list of strings, finite numbers,
or booleans. Scalars use a dropdown, and arrays use a multi-select list with the
same Replace/Add/Delete operations. Scalar choices match the selected property
type; empty or incompatible choice lists display an error. Existing values stay
visible even when outside the allowed list. Array Add/Delete retain existing
elements outside the list; Replace uses only selected allowed values.
Properties absent from every object require an explicit `propTypes` entry.

OK returns shallow copies of only the objects whose selected property changed,
in input order. Other properties are retained, including nested references;
each changed array is independent. No edits or empty input objects return `[]`.
Cancel, Escape, or closing the dialog returns `undefined`.

The editor grows with its content up to 90% of the viewport height, then scrolls
the content while keeping its action buttons visible. `showDialog` respects
explicit `style.height` and `style.width`; use `height: 'fit-content'` for dynamic content.

## Recreating array views

The UI test page includes a **UU Feature Showcase** with 36 synthetic products
from [demo-data.ts](./ui-test/demo-data.ts). Run `deno task ui-test` to try nested filters, custom
sorting and formatting, charts, pagination, table/tile/wall views, selection,
comparison, JSON export, and incremental loading. The demo initially loads
24 products, provides an interaction guide, and has its own resettable saved
settings.

The page also includes **Input suggestions and tags** for cursor-based and
expression completion, input enhancement and disposal, IME handling, and token
normalization; **Updating progress** for scrollable logs, status replacement,
custom progress content, automatic closing, and reopening; **Pager keyboard
navigation** for single/multiple visible pagers and shortcut exclusions; and
**Sorting and selection layout** for narrow status rows and horizontally
scrollable selected fields.

Select products in the showcase and choose **edit** from the options menu to
try batch editing. Confirmed edits update the displayed data and survive view
recreation (including already loaded products), but reset on page reload.

`visualizeArray()` groups view switching, filters, counts, and options in the data
toolbar. The view toolbar holds fields, sorting, and paging. Choose
**Move View Toolbar Inline** or **Move View Toolbar Below** in Options to place it
beside or below the data toolbar. The default inline layout
places view controls between the filter and Options and wraps on narrow screens.
The active view button uses its view's accent color. The columns button selects
visible fields for that view. A `stateKey` saves the layout across recreations.
The funnel marks the text filter. The sliders button toggles property filters;
its arrow points up when expanded and down when collapsed.
Each view has its own visible fields; table, tile, and wall share sorting,
selection, and paging.

Built-in views show synchronized paging controls in the toolbar and below
the data, with the bottom controls aligned to the right.

Use `customViews` to add views alongside `renderStyles`. Each `render` receives
all matching items in input order after text and property filtering. Custom
views own their sorting, controls, and paging. The switcher reuses each rendered
element until filtering or loading more data changes the input. A `stateKey`
restores the active view by ID. Use unique, nonempty IDs distinct from `table`,
`tile`, and `wall`. Set `renderStyles: []` for a custom-only switcher.

```typescript
uu.visualizeArray(items, {
    customViews: [{
        id: 'summary',
        title: 'Summary',
        icon: 'fa-chart-bar',
        accentColor: '#b45309',
        render: matches => {
            const summary = document.createElement('div')
            summary.textContent = `Total: ${matches.length}`
            return summary
        }
    }]
})
```

`visualizeArray()` returns an `ArrayVisualizer`, a div with a `setFilter(text)`
method. It updates the input and applies the filter just like pressing Enter.
Use `view.setFilter('')` to clear the text while keeping property filters.
With `onFilterChange`, an explicit `filter` (including `''`) takes precedence
over saved text. The callback receives changes from Enter and `setFilter`. Custom
views receive the committed text as the second argument to `render`. Set
`persistPropertyFilters: false` to keep property selections local to the instance.
Use `filterArray(items, text, options)` for a preview with the same text and
expression rules. `isFilterExpression(text)` identifies JavaScript expressions.
Validate expressions from external sources before passing them to either API.

The default text filter accepts text searches and JavaScript expressions with explicit
property access, such as `item.price > 100` or `item.enabled`. Typing `item.`
opens property completion displaying property names. The text after `item.`
matches any position in a property name, case-insensitively. Candidates
include all data properties, including hidden columns and properties found only
in later items, and refresh when more data is loaded. With
`flattenNestedObjects: true`, completion includes nested paths. Special property
names are inserted using bracket notation. Enter or Tab accepts a completion;
Enter with the popup closed applies the filter.

Text and property filter expressions share these utilities. Custom utilities
with the same name take precedence.

- `util.ext(path)` returns the case-preserving suffix after the last dot in
  the filename, or `""` when absent. `util.ext("archive.tar.gz")` yields `"gz"`.
- `util.dateStr(date, fmt)` formats epoch milliseconds, a `Date`, or a date
  string in local time. A month like `2033-05` starts on the first day.
  Missing and invalid dates yield `""`. For example,
  `util.dateStr(item.added, "%Y-%m") === "2033-05"` selects that month.
  Supported strftime codes: `%Y %y %m %d %e %F %H %I %p %M %S %R %T %a %A %b %B %w %u %j %s %z %%`,
  plus `%L` for milliseconds and `%f` for microseconds.

Use `util.bin(value, size)` and
`util.bin(value, start, size)`. For example, `util.bin(item.price, 5, 10)`
returns the string `"5-15"` for prices from `5` up to (but excluding) `15`.
Use `util.bin(item.price, 10) === "10-20"` to match that interval.

Pass `filterUtils` to expose helper functions through `util`:

```typescript
uu.visualizeArray(items, {
    filterUtils: {
        'contains(text: string, keyword: string) // Case-insensitive search': (text: string, keyword: string) =>
            text.toLowerCase().includes(keyword.toLowerCase()),
        inRange: (value: number, min: number, max: number) =>
            value >= min && value <= max,
    },
    filter: 'util.contains(item.name, "lamp") && util.inRange(item.price, 25, 100)',
})
```

Typing `util.` completes the supplied function names, matching any position
case-insensitively. Candidates display the complete configuration key; accepting one inserts
`util.name(` and leaves the cursor ready for arguments. Property completion
remains available inside calls. Expressions are identified by explicit `item`
or `util` access using dots or brackets; other input uses text search. Utility
errors use the filter's error indication. The Feature Showcase includes
`contains`, `inRange`, and `hasAny` with clickable filter examples.

Pass `filterItemMethods` to add business methods to `item` in filter expressions:

```typescript
uu.visualizeArray(items, {
    filterItemMethods: {
        artistIsFamous: item => famousArtists.has(item.artist),
        'priceAbove(minimum: number) // Minimum price (exclusive)': (item, minimum: number) => item.price > minimum,
    },
    filter: 'item.artistIsFamous() && item.priceAbove(100)',
})
```

Both `filterUtils` and `filterItemMethods` share name parsing and validation.
Keys can be plain names or display signatures with comments. The trimmed text
before the first `(` is the callable method name; the complete key is displayed
in suggestions. Signatures describe arguments, and the supplied function handles
them. Both registries reject empty and duplicate callable names. Each item method
receives the original item followed by its expression arguments.
Expression evaluation uses a proxy to expose these methods; rendering,
sorting, and selection callbacks retain the original objects. Method names must be distinct
from own and inherited data properties, including properties in newly loaded
items. Empty names, duplicate callable names, and property conflicts raise an error.
Typing `item.` completes methods before properties, with purple method icons and
blue property icons. Matching uses callable names, and method completion inserts
`item.name(`. Special method names
use bracket notation. Method failures use the filter's error indication.
The Feature Showcase includes `isAvailable()` and `priceAbove(minimum)` examples.

`visualizeArray()` renders a data snapshot. When the data changes, create a new
view and replace the old element. Reuse the same `stateKey` to restore the
user's settings from local storage:

```typescript
const config = { stateKey: 'orders', pageSize: 20 }
let view = uu.visualizeArray(items, config)
document.body.appendChild(view)

const nextView = uu.visualizeArray(updatedItems, config)
view.replaceWith(nextView)
view = nextView
```

Saved settings include sorting, committed text and property filters, view mode,
column selection and order, page size (including disabled paging), current page,
and whether the property filter panel is expanded. Page size changes through
either the pager or the options menu are saved. Saved settings override the
configuration defaults.

The current page is restored after filtering and sorting; if there are fewer
pages, it is clamped to the last available page. Changing sorting, filters, or
page size starts at the first page. Empty input does not overwrite saved state.
Without a `stateKey`, settings are not retained between calls.

Property filters use single selection by default: clicking a value selects
only that value, or clears it if it is already the only selected value.
Hold Ctrl while clicking to add or remove individual values for multiple
selection. `All` clears the row. The expanded values dialog keeps direct-click
multiple selection without requiring Ctrl. Selected values are saved with the
property filter state.

Use `initialFilterProps: ['status', 'category']` to recommend property filter
rows for a new view. Nonempty defaults initially expand the filter panel without
selecting any values or excluding items. Saved property filter settings (including
an empty property list) and panel visibility take precedence over these defaults.

Set `flattenNestedObjects: true` to use nested property paths consistently in
display, sorting, property filters, and charts:

```typescript
const view = uu.visualizeArray(items, {
    flattenNestedObjects: true,
    initialFilterProps: ['user.city', 'user.department'],
})
```

Filter properties are independent of visible columns and `hideUniformProps`.
Flattening expands plain objects; arrays, empty objects, and non-plain objects
(such as dates) remain values. Arrays retain multi-value filtering and chart
statistics rather than exposing array indexes. Keys containing dots or brackets,
and empty keys, use JSON-quoted brackets: `["a.b"]` is a literal key, whereas
`a.b` is a nested path. Circular references through expanded objects throw a
`TypeError`. Ordinary dotted paths and the default non-flattened behavior remain
unchanged. Views and filters always retain the original item objects.

Standalone `PropertyFilter` accepts the same `flattenNestedObjects` option
(default `false`). Its `valueGetters` override default property/path lookup and
also register virtual filter properties:

```typescript
const filter = new uu.PropertyFilter(parent, items, 'orders-filter', {
    flattenNestedObjects: true,
    initialProperties: ['orderStatuses'],
    valueGetters: {
        orderStatuses: item => item.orders.map(order => order.status),
    },
})
```

Click a filter's name on the left to open **Manage Filters**. Each row supports
inline editing of its name, source, inline-value limit, sort order, and enabled
state. Add or delete filters and use Up/Down to reorder them. **Save** applies
all edits together; **Cancel** discards the draft. The empty panel also offers
the management button.

New filters start with an empty name. Until the name is manually edited, it
automatically follows the selected property or expression, including suggestion
completion. Manually edited names are preserved across source changes and saved
with the filter settings.

With **Property**, click the displayed property name to open a single-selection
dialog with search and count/name sorting, including registered virtual
properties. Choose **Expression** to derive values, for example
`item.price >= 100 ? "High" : "Low"`. Expressions use `item` and `util`, including
the array view's `filterItemMethods` and `filterUtils`. Typing `item.` or `util.`
offers the same property and function suggestions as the main filter input.
Array results provide multiple values for an item. Syntax and evaluation errors appear in the manager
and keep the draft open for correction. Saved expressions that fail against
updated data display an error beside their filter row.

**Bin** groups numeric values into `start-end` strings, including the lower
boundary and excluding the upper boundary. Leave it blank
for original values, enter a positive `size` (equivalent to `0,size`), or enter
`start,size` to anchor a boundary at `start`. Intervals extend in both directions:
with `5,10`, values `4`, `5`, `14`, and `15` group as `-5-5`, `5-15`, `5-15`, and `15-25`.
Grouping applies to finite numbers from properties, getters, and expressions,
including individual array elements. Strings such as `"14"` retain their value.
Value sorting compares interval boundaries numerically, including ranges
returned by `util.bin`. Counts and selections use the grouped values. Changing the bin clears that
filter's selection.

Each filter controls how many unselected values appear inline (default `20`),
with selected values always visible. Set the limit to `0` to keep just `All`,
selected values, and `...`. Standalone filters use `maxInlineValues` as the
default for individual rows. Every row ends with `...` to open its values
dialog. Sorting by count (highest first) or value (ascending/descending) applies
to both the dialog and inline values before the limit is applied. Sorting in
the values dialog updates the same per-filter setting.

Disabled filters are hidden from the filter area and pause their filtering.
Manage Filters keeps every filter available, including when all are disabled.
Re-enabling restores their rows and selected values. Renaming, reordering, and changing
display settings preserve selections; changing the property or expression
clears that filter's selections. Names, sources, display settings, enabled
states, row order, and selected values are saved with the filter state.

The visible-property picker provides text buttons for `Select all`, `Select none`,
and `Select differing props`. The latter replaces the selection with properties
whose values differ across all loaded items, using the same serialized-value
comparison as `hideUniformProps`, and includes the index column when enabled.
Filtering and paging preserve this comparison scope. Click OK to apply
the selection to the current view style.

Row selection, scroll position, focus, and unsubmitted filter text are not
restored. Random sorting restores the mode, not the previous shuffled order.

## Array selection and actions

Items are always selectable in table, tile, and wall views; `enableSelection`
has been removed. Hover over an item to reveal its checkbox and a vertical
three-dot button on its right. Clicking the three-dot button opens its context
menu without invoking item click callbacks. If the item is already selected,
the entire selection is preserved, including selection order, so the menu can
offer multi-item actions. Otherwise, the selection is replaced with that item.
The button uses a primary-color highlight on hover or keyboard focus.
Item menus put item actions first, followed by selection controls and selection
actions; they omit global features such as Charts and View Original Data.
Clicking the button again closes the menu.
Tile cards also show a subtle table-like hover highlight without changing their
background or selected outline. Clicking the item
replaces the selection with that item; clicking its checkbox adds or removes it
without changing other selections. Ctrl-click also toggles an item without
changing other selections. Selected checkboxes remain visible.
Clicking the only selected item again clears the selection.
Selection survives sorting, filtering, paging, and view changes within a view.
Existing item click callbacks still run on item clicks, but not checkbox clicks.
Interactive controls and property click handlers keep their existing behavior.
Selection does not set an item-level pointer cursor; checkboxes, item actions,
and properties with click handlers use pointer cursors.

The options menu separates global features, selection controls, and actions for
the current selection. Clicking outside the menu, choosing an action, or clicking
its trigger again closes it. `Select All` and `Invert Selection` operate on all filtered
results across pages, leaving selections outside the filter unchanged.
Hover over a view and press `F` to toggle a menu at the mouse position
(clamped to the viewport). When hovering over an item, `F` follows the same
selection rules as its three-dot button without invoking item click callbacks.
Opening a menu focuses its trigger, so switching items with `F` does not leave
the previous item's button highlighted. Outside an item, the current selection
is preserved and the full options menu, including global features, is shown.
The shortcut targets the innermost view and is ignored
while editing text, composing input, or holding Ctrl, Alt, or Meta.
`Clear Selection` clears everything, including hidden selections.
With one item selected, `raw` and the configured `itemActions` appear first
in item menus and in the final
section of the options menu. `multiItemActions`
appear whenever the selection is nonempty and receive all selected items,
including hidden ones, in selection order. With two or more selected items,
`Compare Selected Items` compares all selected items in selection order using
`compareObjects` and renders the result with `visualizeArray`. The first column
is the recursive property path, followed by the boolean `allSame` column and
the original one-based item numbers (`Item 1`, etc.). Arrays are compared as
whole values, and missing properties display as `<missing>`. All properties,
including matching ones, are shown. Within differing property rows, equal values
share a pale cell background; different `valueIndex` groups receive different
colors. Rows with `allSame: true` have no comparison background colors.
Comparison table settings are saved using the state key
`uu-comparison-result-table`. On first use, `initialFilterProps: ['allSame']`
shows the `allSame` property filter without preselecting a value.

For inline actions, add a field to `renderOption.props` and return your own
controls from its `propOptions` formatter.

`tileRenderOption.header` accepts a callback returning an `HTMLElement`.
Use `header: item => uu.createHeader(uu.stringToColor(item.name))` for a colored
header. `createHeader(color)` returns a standalone empty padded `div` with a
width of `100%` and a minimum height of `6rem`, using the supplied CSS color
as its background. It can also be composed into other UI elements independently
of `visualizeArray`. When no header callback is provided, tiles use
`createHeader('gray')`. Custom item renderers still control their entire card.

## Custom array sorting

Use `getSortingValue(item, prop, dataIndex)` to customize sort keys without
changing displayed values or filtering:

```typescript
const statusOrder: Record<string, number> = {
    pending: 0,
    running: 1,
    completed: 2,
}

const view = uu.visualizeArray(items, {
    sortBy: [{ prop: 'status', order: 'asc' }],
    getSortingValue: (item, prop, dataIndex) => {
        if (prop === 'status') return statusOrder[item.status]
        if (prop === 'createdAt') return Date.parse(item.createdAt)
        return undefined
    },
})
```

The callback returns `string | number | undefined`. Return `undefined` to use
the default property value; `0` and `''` are valid custom keys. `dataIndex` is
the zero-based index in the original array, unaffected by sorting, filtering,
or paging. Return consistent key types for each column: numbers are compared
numerically, and strings use the existing Chinese locale collator.
Default object values are compared using their `tu.stringify()` text, avoiding
implicit object-to-string conversion failures for serialized browser objects.

Custom keys apply to initial sorting, header clicks, and multi-column sorting
in all views. They are not used for random sorting. Callbacks should be pure
and inexpensive because they may run multiple times during comparisons.
The toolbar's sorting-icon button (tooltip: `Sort settings`) opens sorting settings.
Confirm with `OK` to apply the settings. Click the sorting summary to its right
to open the same `History` quick-selection menu as in the dialog. Selecting an
entry immediately applies it, turns off random sorting, and returns to the first
page. The summary shows `Natural order` for unsorted items and is disabled
while sorting history is empty.
Applying settings saves both the previous and new non-empty property sorts,
including previous sorts set through initial configuration or table headers.
History keeps the five most recent distinct entries.

## Styling and CSS hooks

`showDialog()` sizes itself to its content by default, including changes after
opening. Explicit `options.style.width` and `height` are preserved, including
viewport units. Manual resizing uses the browser's native dialog resize behavior.
Content exceeding the available viewport scrolls inside `.uu-dialog-content`.
For a view with its own scroll container, constrain the dialog height and use
a flex layout with `min-height: 0` on the content area and nested flex containers.
`showJsonResult()` already does this so scrolling stays inside CodeMirror while
the dialog header and actions remain visible.
Very short dialogs with long, wrapping titles or search panels can leave no
space for the viewer; increase the available height or shorten the title.

UU adds stable `uu-*` classes to the roots and important structural elements of
the UI it creates. Use these classes instead of depending on element nesting or
Bootstrap utility classes:

```css
.uu-dialog {
    border-radius: 12px;
}

.uu-dialog-header {
    background: var(--app-dialog-header);
}

.uu-va-table-row.uu-is-selected {
    outline: 2px solid orange;
}

.uu-input-label {
    min-width: 8rem;
}
```

Common state classes include `uu-is-selected`, `uu-is-active`,
`uu-is-expanded`, `uu-is-folded`, `uu-is-loading`, `uu-is-disabled`,
`uu-is-empty`, `uu-has-error`, and `uu-has-filter`.

Frequently used abbreviated component prefixes are:

| Prefix | Component |
| --- | --- |
| `uu-va-*` | array visualization |
| `uu-pf-*` | property filters |
| `uu-di-*` | data insights |
| `uu-dnd-*` | draggable sorted containers |
| `uu-fold-*` | foldable areas |
| `uu-md` | Markdown content |

Bootstrap, Font Awesome, CodeMirror, and other third-party classes remain
implementation details. UU marks the host elements for third-party widgets but
does not treat their generated internal DOM as part of its CSS hook contract.
Elements returned by custom array item and property formatters receive the
appropriate `uu-va-*` class on their root without an extra wrapper.

### As a Git submodule

When UU is checked out as the `uu` submodule of another Deno project, add this
task to the host project's `deno.json`:

```json
{
  "tasks": {
    "install:uu": "deno install --config uu/deno.json --node-modules-dir=auto --no-lock"
  }
}
```

Run `deno task install:uu` from the host project root. This uses UU's Deno
configuration to install its npm dependencies into the host project's
auto-managed `node_modules` directory without modifying the host lock file.

## Diagnostics

uu exposes all its internal states, owned local storages, and injected styles in `window.timepp_uu_state`

## Development

Development commands are defined in `deno.json`. Run `deno task` to list them,
`deno task test` for tests, and `deno task build:all` for standard and bundled
outputs. Deno tasks resolve the installed development tools from `node_modules`.
The npm `prepublishOnly` hook delegates to the Deno task of the same name, so
`npm publish` still builds the package automatically.

### File structure

- `package.json`: used for publishing the package to npm registry
- `src/uu.ts`: pure public barrel containing export declarations only
- `src/tu.ts`: Non UI specific, can be used in both browser and Deno environments
- `src/uu-dom.ts`, `src/uu-dialog.ts`, `src/uu-progress.ts`: foundational browser UI APIs
- `src/uu-text.ts`, `src/uu-json.ts`, `src/uu-media.ts`: text, JSON, Markdown, and chart APIs
- `src/uu-controls.ts`, `src/uu-selection.ts`, `src/uu-input.ts`: controls and user input APIs
- `src/uu-pager.ts`, `src/uu-components.ts`: paging and composed UI components
- `src/uu-data-insights.ts`, `src/uu-object.ts`, `src/uu-visualize-array.ts`: data visualization APIs
- `src/uu-download.ts`, `src/uu-bootstrap.ts`, `src/uu-fontawesome.ts`: browser integration APIs
- `src/uu-runtime-state.ts`: browser runtime diagnostics registry
- `dist`: artifacts for npm
- `script/increase-ver.ts`: script to increase version number
- `script/test.ts`: script for cli test
- `ui-test`: directory for UI tests

To run the array sorting regression checks, start `deno task ui-test`, then run
`(await import('./sorting-test.ts')).runSortingTests()` in the browser console.
Run `await (await import('./sorting-test.ts')).runSortHistoryTests()` to check
the toolbar and dialog sorting-history menus.
For view-state persistence checks, run
`await (await import('./state-test.ts')).runStateTests()`.
For dialog sizing and CodeMirror scrolling checks, run
`await (await import('./dialog-test.ts')).runDialogTests()`.

### Publishing

First update the version:

```shell
deno task incver
```

#### Publish to npm

1. Run `deno task build:all` to build the standard and bundled outputs
1. commit local changes (and push to remote repository)
1. Run `npm publish` to publish the package to the npm registry

#### Publish to Deno

1. Run `deno publish` to publish the package to the Deno registry

## Todo

- [x] stringify support a callback function to receive the mapping between value and its position in the final string
- [x] hide column if all values are empty (null, undefined, etc) in visualizeArray
