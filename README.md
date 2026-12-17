# Ship Log

Tracks local projects built with Antigravity.

## Run

```powershell
npm start
```

Open `http://127.0.0.1:4310`.

## Behavior

- Scans `C:\Users\ThinkPad\.gemini\antigravity\scratch` and any folders added in **Folders**
- Reads stack, dev script, git remote, file count, and top-level `.html`/`.pdf` files from disk
- Stores status, summaries, live URLs, pins, hidden folders, and notes in `data/ledger.json`
- Opens local folders and files directly from the drawer
- Shortcuts: `/` search, `N` new project, `R` rescan, `J`/`K` move, `Enter` open, `Esc` close

UI craft follows [heydamir/unslop](https://github.com/heydamir/unslop) (CC BY 4.0). Copy follows [theclaymethod/unslop](https://github.com/theclaymethod/unslop) (MIT).
