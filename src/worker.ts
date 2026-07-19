import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium, firefox, Browser, Page } from "playwright";

// ------------------------------
// Types
// ------------------------------
type BrowserName = "chromium" | "firefox";
type LogLevel = "fatal" | "error" | "warning" | "info" | "debug";

interface SelectorConfig {
    selector: string;
    outputFilePath: string;
}

interface PlaywrightConfig {
    primary: BrowserName;
    fallback: BrowserName;
    autoInstall: boolean;
    headless: boolean;
    args: string[];
}

interface TimingConfig {
    navTimeout: number;
    intervalMs: number;
}

interface WorkerConfig {
    urls: { default: string; fallback?: string };
    timing: TimingConfig;
    playwright: PlaywrightConfig;
    selectors: SelectorConfig[];
    logRetentionDays: number;
    logLevel: LogLevel;
}

function resolveRoot(): string {
    return process.cwd();
}

const ROOT = resolveRoot();

// ------------------------------
// Default configuration
// ------------------------------
const DEFAULT_CONFIG: WorkerConfig = {
    urls: { default: "http://localhost:8091/view/text" },
    timing: { navTimeout: 5000, intervalMs: 500 },
    playwright: {
        primary: "chromium",
        fallback: "firefox",
        autoInstall: true,
        headless: true,
        args: []
    },
    selectors: [
        { selector: ".bible_slide", outputFilePath: path.join(ROOT, "out", "bibleSlide.txt") },
        { selector: ".header", outputFilePath: path.join(ROOT, "out", "bibleTitle.txt") },
        { selector: ".music_slide", outputFilePath: path.join(ROOT, "out", "musicSlide.txt") },
        { selector: ".header", outputFilePath: path.join(ROOT, "out", "musicTitle.txt") },
        { selector: "", outputFilePath: path.join(ROOT, "out", "visible.txt") }
    ],
    logRetentionDays: 30,
    logLevel: "info"
};

// ------------------------------
// Config loading + auto-create + auto-reload
// ------------------------------
const CONFIG_FILE = path.join(ROOT, "worker.config.json");

function ensureConfigFile(): void {
    if (!fs.existsSync(CONFIG_FILE)) {
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2), "utf8");
    }
}

function loadConfig(): WorkerConfig {
    ensureConfigFile();
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
}

let config: WorkerConfig = loadConfig();

// ------------------------------
// Logging subsystem
// ------------------------------
const LOG_LEVELS: Record<LogLevel, number> = {
    fatal: 0, error: 1, warning: 2, info: 3, debug: 4
};

function shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] <= LOG_LEVELS[config.logLevel];
}

const LOG_DIR = path.join(ROOT, "logs");

function getLogFile(): string {
    const date = new Date().toISOString().slice(0, 10);
    return path.join(LOG_DIR, `worker.${date}.log`);
}

function log(level: LogLevel, msg: string): void {
    if (!shouldLog(level)) return;

    fs.mkdirSync(LOG_DIR, { recursive: true });
    const file = getLogFile();
    const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${msg}`;

    fs.appendFileSync(file, `${line}\n`, "utf8");
    console.log(line);
}

const runtimeMode = process.env.NODE_ENV === "production"
  ? "production"
  : "development";

log("info", `Runtime mode: "${runtimeMode}"`);
log("info", `ROOT resolved to: ${ROOT}`);

// ------------------------------
// Log housekeeping
// ------------------------------
function cleanupLogs(retentionDays: number): void {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const cutoff = Date.now() - retentionDays * 86400000;

    for (const file of fs.readdirSync(LOG_DIR)) {
        if (!file.startsWith("worker.") || !file.endsWith(".log")) continue;
        const full = path.join(LOG_DIR, file);
        if (fs.statSync(full).mtimeMs < cutoff) fs.unlinkSync(full);
    }
}

// ------------------------------
// Config hot reload
// ------------------------------
fs.watchFile(CONFIG_FILE, { interval: 1000 }, () => {
    try {
        config = loadConfig();
        log("info", "Config reloaded automatically.");
        cleanupLogs(config.logRetentionDays);
    } catch (err) {
        log("error", "Failed to reload config: " + (err as Error).message);
    }
});

// ------------------------------
// Programmatic Playwright installer (pkg-safe)
// ------------------------------
function installBrowsers(): void {
    log("info", "Installing browsers");

    try {
        execSync('npx playwright install --with-deps', { stdio: 'inherit', cwd: ROOT });

        log("info", "Browser installation completed");
    } catch (err) {
        log("error", "Browser installation failed: " + (err as Error).message);
    }
}

// ------------------------------
// Launch helpers
// ------------------------------
async function tryLaunch(name: BrowserName): Promise<Browser | null> {
    log("debug", `Attempting to launch browser: ${name}`);

    try {
        if (name === "chromium") {
            return await chromium.launch({
                headless: config.playwright.headless,
                args: config.playwright.args
            });
        } else {
            return await firefox.launch({
                headless: config.playwright.headless,
                args: config.playwright.args
            });
        }
    } catch (err) {
        log("error", `Browser launch failed (${name}): ${(err as Error).message}`);
        return null;
    }
}

// ------------------------------
// Self-healing launch
// ------------------------------
async function launchBrowser(): Promise<Browser> {
    let browser = await tryLaunch(config.playwright.primary);
    if (browser) return browser;

    browser = await tryLaunch(config.playwright.fallback);
    if (browser) return browser;

    if (config.playwright.autoInstall) {
        log("info", "Auto-install enabled — repairing.");
        installBrowsers();

        browser = await tryLaunch(config.playwright.primary);
        if (browser) return browser;

        browser = await tryLaunch(config.playwright.fallback);
        if (browser) return browser;
    }

    log("fatal", "No browser available after self-healing.");
    throw new Error("No browser available");
}

// ------------------------------
// Atomic file writes
// ------------------------------
async function atomicWrite(filePath: string, data: string): Promise<void> {
    if (!data) return;

    const dir = path.dirname(filePath);
    await fs.promises.mkdir(dir, { recursive: true });

    const tmp = filePath + ".tmp";
    await fs.promises.writeFile(tmp, data, "utf8");
    await fs.promises.rename(tmp, filePath);

    log("debug", `Atomic write: ${filePath} (${data.length} chars)`);
}

// ------------------------------
// DOM extraction
// ------------------------------
async function evalSelector(page: Page, selector: string): Promise<string> {
    try {
        await page.waitForSelector("#visible", {
            timeout: config.timing.navTimeout
        }).catch(() => { });

        const result = await page.evaluate((sel: string) => {
            const visible = document.getElementById("visible");
            if (!visible) return "";

            if (!sel) return (visible.innerText || "").trim();

            const el = visible.querySelector(sel) as HTMLElement | null;
            return (el?.innerText || "").trim();
        }, selector);

        return typeof result === "string" ? result : String(result ?? "");
    } catch (err) {
        log("error", `Selector failed (${selector}): ${(err as Error).message}`);
        return "";
    }
}

// ------------------------------
// Main loop
// ------------------------------
async function runLoop(browser: Browser): Promise<void> {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const last = new Map<string, string>();

    const stop = { value: false };
    process.on("SIGINT", () => { stop.value = true; log("warning", "SIGINT"); });
    process.on("SIGTERM", () => { stop.value = true; log("warning", "SIGTERM"); });

    cleanupLogs(config.logRetentionDays);

    while (!stop.value) {
        const start = Date.now();

        try {
            await page.goto(config.urls.default, {
                waitUntil: "domcontentloaded",
                timeout: config.timing.navTimeout
            }).catch(err => log("error", `Navigation error: ${(err as Error).message}`));

            for (const s of config.selectors) {
                const text = await evalSelector(page, s.selector);
                const prev = last.get(s.outputFilePath) ?? "";

                if (text !== prev) {
                    await atomicWrite(s.outputFilePath, text);
                    last.set(s.outputFilePath, text);
                }
            }
        } catch (err) {
            log("error", `Cycle error: ${(err as Error).message}`);
        }

        const elapsed = Date.now() - start;
        const wait = Math.max(0, config.timing.intervalMs - elapsed);
        if (wait > 0) await new Promise(res => setTimeout(res, wait));
    }

    await page.close();
    await ctx.close();
}

// ------------------------------
// Entry point
// ------------------------------
(async () => {
    try {
        log("info", "Worker starting.");
        const browser = await launchBrowser();
        await runLoop(browser);
        await browser.close();
        log("info", "Worker stopped gracefully.");
    } catch (err) {
        log("fatal", "Fatal error: " + (err as Error).message);
        process.exit(1);
    }
})();
