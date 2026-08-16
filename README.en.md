# dsh-sidebar-preview

[简体中文](./README.md) | English

A right-side file sidebar plugin for the DSH Web GUI (`@linxin666/dsh-sidebar-preview`).

Click a produced file in the conversation to view its contents in the right-side sidebar, without leaving the chat.

## Features

- **Right-side sidebar panel**: per-session produced-file list + search + preview
  - Code preview (with line numbers)
  - Markdown rendering
  - Image preview (PNG/JPG/GIF/WebP/SVG, etc.)
  - Directory browsing
- **"Produced files" chips under messages**: click any file to open it directly in the sidebar (takes over the built-in file row)
- **Task progress**: stats for the current session's tasks (current goal + todo list with in-progress / completed counts)
- **Artifacts**: every file produced in the current session
- **Interactions**: "📂 Sidebar" toggle button in the session header; auto-collapse when clicking the conversation area; a vertical handle stays on the right edge after collapsing so the panel can be re-opened
- **Settings page**: Settings → Plugins → Sidebar (panel width, chip limit, auto-open on click)

## Installation

Local development install (`link:` to a local directory):

```bash
# 1. Build
cd sidebar-preview && pnpm install && pnpm build

# 2. Mount into the profile
# In ~/.dsh/profiles/web/package.json add to dependencies:
#   "@linxin666/dsh-sidebar-preview": "link:/absolute/path/sidebar-preview"
# and add "@linxin666/dsh-sidebar-preview" to the dsh.profile.bundles list
cd ~/.dsh/profiles/web && pnpm install
```

Restart DSH for it to take effect (the host half registers the `/sidebar-preview/read` route, the browser half registers the sidebar UI).

## Structure

```
src/index.ts          # Host: /sidebar-preview/read route (reads files via the DSH fs service)
src/client/index.ts   # Browser: sidebar panel, chips, task progress, settings card
cordis.patch.yml      # Plugin row insertion definition
```

File reads go through the DSH `fs` service (honoring the sandbox policy), are localhost-only, with a 2MB size cap, truncation for large files, and binary/image classification.

## License

BSD-3-Clause
