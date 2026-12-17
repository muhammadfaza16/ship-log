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

## Deploy (Vercel + Upstash Redis)

Connect an Upstash Redis database in Vercel Storage (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) and set `SHIP_LOG_PASSCODE` in Environment Variables to enable synced cloud storage across devices.

UI craft follows [heydamir/unslop](https://github.com/heydamir/unslop) (CC BY 4.0). Copy follows [theclaymethod/unslop](https://github.com/theclaymethod/unslop) (MIT).
