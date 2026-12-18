# OpenCode TOC

A lightweight, unobtrusive floating **Table of Contents (TOC)** prompt navigator for **OpenCode Desktop (v2 GUI Plugin)**.

During long multi-turn conversations in OpenCode Desktop, revisiting an earlier prompt usually requires endless scrolling or repeatedly triggering the built-in `Ctrl+Alt+G` modal. **OpenCode TOC** places a minimal floating prompt outline along the right side of the conversation so you can track where you are and jump to any prompt round in one click.

## Features

- **Minimalist Floating Toolbar**: Keeps the UI distraction-free with only 6 Unicode icon controls (`⤒`, `↑`, `↓`, `⤓`, `⌕`, `⚙`) plus a drag grip (`⋮⋮`), with localized tooltips and accessible labels.
- **Quick Navigation & Scroll-Spy**:
  - Jump to the **top of the conversation** (`⤒`), **previous prompt** (`↑`), **next prompt** (`↓`), or **bottom of the conversation** (`⤓`) without stealing focus.
  - Automatically synchronizes the highlighted prompt round as you scroll through long assistant responses via `Timeline.ActiveMessageChanged`.
- **Keyword Filtering**: Expand the inline filter bar (`⌕`) to filter prompts in real time with multi-keyword matching and round number search (`#3`), plus full keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`).
- **Auto-Collapse Capsule**: Collapses into a compact pill (`☰ 3/12`) when the pointer leaves (with a `200ms` grace delay to prevent flicker) and stays open automatically while dragging, filtering, pinned via shortcut, or adjusting settings.
- **Draggable with Persistent Position**: Drag the header grip (`⋮⋮`) to place the overlay anywhere in the window; the position is persisted automatically via OpenCode's `Store` service and can be reset in Settings.
- **Prompt Highlight Toggle**: Optionally enable pulse-highlighting on jumped messages (`Timeline.ScrollToMessage(..., { highlight: true })`) alongside emphasized round badges and an active border inside the TOC.
- **Multi-Language Support**: Switch between **Auto (Follow OpenCode)**, **Traditional Chinese (`繁體中文`)**, **Simplified Chinese (`简体中文`)**, and **English** directly in the settings dialog or OpenCode's **Settings › Plugins**.
- **Automatic Theme Adaptation**: Uses OpenCode's semantic color tokens (`SemanticToken`) exclusively so the overlay adapts seamlessly to Light, Dark, and custom desktop themes.
- **Zero Privileged Capabilities**: Runs strictly inside the `window.overlay` slot with Contract `1.15+` and requests no OS or network permissions.

## Controls & Keyboard Shortcuts

All shortcuts are registered in OpenCode's **Settings › Shortcuts** under the **Navigation** section and can be rebound at any time. Defaults are chosen to avoid conflicts with OpenCode Desktop built-in bindings.

| Icon | Action | Default Shortcut |
| --- | --- | --- |
| `☰` | Toggle / pin expanded TOC | `Alt+Shift+T` |
| `⤒` | Scroll to top of conversation | `Alt+Shift+Home` |
| `↑` | Jump to previous prompt | `Alt+Shift+PageUp` |
| `↓` | Jump to next prompt | `Alt+Shift+PageDown` |
| `⤓` | Scroll to bottom of conversation | `Alt+Shift+End` |
| `⌕` | Open keyword filter | `Alt+Shift+/` |
| `⚙` | Open TOC settings dialog | — |

## Installation

### Requirements

- **OpenCode Desktop v2** supporting GUI plugin Contract `1.15` or newer (e.g., OpenCode `v2.6+`).

### Load Locally in OpenCode Desktop

1. Clone this repository:

   ```bash
   git clone https://github.com/jiajiamomomo/opencode-toc.git
   ```

2. Add the local plugin path to your global OpenCode configuration (`~/.config/opencode/opencode.jsonc`):

   ```jsonc
   {
     "plugins": [
       "/absolute/path/to/opencode-toc"
     ]
   }
   ```

3. Restart OpenCode Desktop (or launch with `--plugin-hot` during development).

### Install as a Package (once published)

```jsonc
{
  "plugins": [
    "opencode-toc"
  ]
}
```

## Settings

Click `⚙` in the floating toolbar to open the popup settings dialog, or open OpenCode's **Settings › Plugins › OpenCode TOC**:

1. **Highlight active prompt**: Toggles pulse-highlighting on jumped timeline messages and emphasized round badges / active borders in the TOC list.
2. **Language**: Choose `Auto (Follow OpenCode)`, `繁體中文`, `简体中文`, or `English`.
3. **Reset TOC position**: Restores the overlay to its default top-right coordinates.
4. **Keyboard Shortcuts**: Customize, unbind, or reset any of the 6 TOC shortcuts directly inside the settings modal (with live keybind preview, format validation, and duplicate detection).

## Project Structure

```text
.
├── gui/
│   ├── plugin.toml              # OpenCode v2 GUI plugin manifest (Contract 1.15)
│   ├── init.js                  # Window half entrypoint (plugin.defineWindow)
│   ├── lib/
│   │   ├── active-tracker.js    # Sticky-header-safe active prompt tracker after TOC jumps
│   │   ├── catalogs.js          # Runtime CommonJS translation tables
│   │   ├── collapse-state.js    # Hover auto-collapse & pin/filter/drag FSM
│   │   ├── i18n.js              # Locale resolution and interpolation
│   │   ├── position.js          # Drag controller and safe bounds clamping
│   │   ├── shortcuts.js         # Shortcut parsing, normalization, and duplicate validation
│   │   ├── styles.js            # Frozen SemanticToken style presets
│   │   └── toc-model.js         # Prompt extraction, Scroll-Spy, filtering, navigation
│   ├── locales/
│   │   ├── en.json              # English catalog
│   │   ├── zh.json              # Simplified Chinese catalog
│   │   └── zht.json             # Traditional Chinese catalog
│   └── ui/
│       ├── settings-dialog.js   # Modal settings dialog & native plugin setting controls
│       └── toc-overlay.js       # Collapsed capsule and expanded floating TOC view
├── scripts/
│   └── validate-manifest.ts     # Validates plugin.toml against plugin.schema.json
├── test/                        # Bun unit and mock-host integration tests
├── package.json
├── tsconfig.json
├── AGENTS.md
└── LICENSE
```

## Development

This project uses **Bun** for package management and testing, and **Jujutsu (`jj`) colocated with Git** for version control.

```bash
# Install dev dependencies (@opencode/plugin types, TypeScript)
bun install

# Validate plugin.toml manifest & package.json exports
bun run validate

# Static typecheck against @opencode/plugin/gui-experimental/opencode.d.ts
bun run typecheck

# Run unit and integration test suites
bun test

# Run all checks together
bun run check
```

For live iteration inside OpenCode Desktop, start OpenCode with `--plugin-hot`. The plugin uses `ctx.BindHotState` and host-owned `Editor` state so hot reloads preserve pinned state and filter input.

## Known Host Limitations

- **Manual-scroll top-edge threshold**: OpenCode Desktop's `Timeline.ActiveMessage()` (Contract `1.15–1.21`) reports the message anchored at the very top edge (`y <= 0`) of the timeline viewport and does not expose scroll pixel offsets or visible message rects. Programmatic jumps via the TOC list, toolbar buttons, or shortcuts (`⤒` / `↑` / `↓` / `⤓`) track the target round accurately across sticky-header clearance, whereas during pure manual wheel scrolling the active round switches only once a prompt bubble's top edge crosses the top of the viewport.

## License

[MIT](./LICENSE)
