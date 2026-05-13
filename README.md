# Loki Validator

A macOS desktop app for reviewing [Loki](https://loki.js.org/) visual regression snapshots from CI artifacts.

Drop a folder containing `reference/`, `current/`, and `difference/` subfolders onto the app — either onto the dock icon or directly onto the window — and review each diff in a side-by-side three-up view.

<img width="1402" height="901" alt="SCR-20260513-hamt-2" src="https://github.com/user-attachments/assets/67caa636-5c42-45df-a17a-56901516ab3b" />



https://www.loom.com/share/a55836cdc23f4addb895a9d6e35bb57f

## Features

- **Validate view** — Master | Difference | Pull Request panels with a sidebar listing all changed snapshots. Approve or skip each one.
- **Summary view** — Scrollable overview of all snapshots with their review status.
- **Batch write** — Once all snapshots are reviewed, write approved images to your project's `.loki/reference/` directory in one action.
- **Click to expand** — Click any image to view it full-size in a lightbox overlay.
- **Dock icon drop** — Drop a Loki artifact folder onto the dock icon to open it, even if the app isn't running.
- **Persisted destination** — The output directory is remembered between sessions.
- **Light / dark mode**

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| `A` | Approve current snapshot |
| `S` | Skip current snapshot |
| `J` | Previous snapshot |
| `K` | Next snapshot |
| `Esc` | Close lightbox |

## Prerequisites

- [Rust](https://rustup.rs/)
- [Node.js](https://nodejs.org/) (v18+)

## Development

```sh
npm install
npm run tauri dev
```

## Build

```sh
npm run tauri build
```

Output:
- `src-tauri/target/release/bundle/macos/Loki Validator.app`
- `src-tauri/target/release/bundle/dmg/Loki Validator_0.1.0_aarch64.dmg`

## Expected folder structure

The dropped folder should be a Loki CI artifact with this layout:

```
artifact/
├── reference/    # baseline snapshots (master)
├── current/      # new snapshots (pull request)
└── difference/   # diff images (only changed files)
```

Only files present in `difference/` are shown for review.

## Tech stack

- [Tauri 2](https://tauri.app/) — native macOS app shell
- [React](https://react.dev/) + TypeScript — frontend
- [Vite](https://vite.dev/) — bundler
