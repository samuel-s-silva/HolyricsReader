
HolyricsReader is a Playwright‑based automation worker designed to run as a Windows Service using WinSW.
It extracts text from Holyrics stage‑view pages and writes the results to local files using atomic operations.

## Dependencies (from package.json)
### Runtime Dependencies

 - playwright — Browser automation engine used to read Holyrics stage-view text.

## Development Dependencies

 - typescript — TypeScript compiler
 - tsx — Development-time TypeScript runner
 - rimraf — Build cleanup
 - esbuild — Optional bundler (allowed via allowScripts)
 - @types/node — Node.js type definitions

## Build Instructions

Install dependencies:
```
npm install
```

Build TypeScript:
```
npm run build
```

Watch mode:
```
npm run build:watch
```

Type-check only:
```
npm run check
```

Development mode (tsx hot reload):
```
npm run start:dev
```

Production run:
```
npm start
```

Clean:
```
npm run clean
```

## Configuration (worker.config.json)

The worker loads configuration from:
```
worker.config.json
```

If missing, it is auto‑created using defaults from worker.ts.
Key Fields
 - urls.default – Holyrics stage-view text endpoint
 - timing.navTimeout – navigation timeout
 - timing.intervalMs – polling interval
 - playwright.primary / fallback – browser selection
 - selectors[] – CSS selectors + output file paths
 - logRetentionDays – log cleanup policy
 - logLevel – fatal/error/warning/info/debug

Hot Reload
```
fs.watchFile(CONFIG_FILE, { interval: 1000 })
```

Changes apply automatically without restarting the service.

## Diagram
```mermaid
flowchart TD

    %% CONFIG SYSTEM
    A1[Load worker.config.json] --> A2[Auto-create default config if missing]
    A2 --> A3[Hot Reload Watcher]
    A3 --> A4[Update config + cleanup logs]

    %% LOGGING
    L1[Log Level Filter] --> L2[Daily Log File Writer]
    L2 --> L3[Log Retention Cleanup]

    %% PLAYWRIGHT
    P1[Try Launch Primary Browser] -->|Success| P4[Browser Ready]
    P1 -->|Fail| P2[Try Launch Fallback Browser]
    P2 -->|Success| P4
    P2 -->|Fail| P3[Auto-Install Browsers]
    P3 --> P1

    %% MAIN LOOP
    M1[Main Loop Start] --> M2[Navigate to Holyrics URL]
    M2 --> M3[Evaluate Selectors]
    M3 --> M4[Atomic File Writes]
    M4 --> M5[Wait intervalMs]
    M5 --> M1

    %% SIGNAL HANDLING
    S1[SIGINT/SIGTERM] --> S2[Graceful Stop Flag]
    S2 --> M6[Exit Loop + Close Browser]

    %% CONNECTIONS
    A4 --> L1
    P4 --> M1
    M3 --> L1
    M2 --> L1
    M6 --> L1
```
## License

MIT License