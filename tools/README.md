# HolyricsReader – Windows Service (End‑User Guide)

HolyricsReader is a small background program that reads text from Holyrics
(Bible slides, music slides, titles, and visible text) and saves that
information into simple .txt files on your computer. It runs quietly in the
background as a Windows Service, so you don’t need to keep any window open.

This guide explains how to install, run, and troubleshoot HolyricsReader.

---

## 📦 What’s Included

Inside the HolyricsReader folder you will find:

HolyricsReader/
│
├─ HolyricsReader.exe      → Windows service runner
├─ HolyricsReader.xml      → Service configuration
├─ node_modules            → Service dependencies (e.g Playwright)
├─ worker.js               → The Holyrics reader program
├─ worker.config.json      → The Holyrics reader program configurations
├─ logs/                   → Service logs
├─ install.bat             → Install the service
├─ uninstall.bat           → Remove the service

You do NOT need to install Playwright yourself — everything is included (at node_modules folder).

---

## 🖥️ System Requirements

To use HolyricsReader, you need:

- Windows 10 or Windows 11
- A working Holyrics installation
- Access to the Holyrics “stage-view text” URL
- Permission to install a Windows service

No other software is required.

---

## 🚀 Installation

1. Configure locations in:
   - HolyricsReader.xml → service working directory
   - worker.config.json → Holyrics URL + output file paths

2. Right‑click `install.bat` → **Run as administrator**

3. The service will install and start automatically.

To confirm it is running:

- Press WIN + R
- Type: services.msc
- Look for **Holyrics Reader**
- Status should be **Running**

HolyricsReader will now start automatically every time Windows starts.

---

## 📄 Where Text Files Are Saved

HolyricsReader writes extracted text into the file paths defined in:
worker.config.json

Example:

C:\Read Holyrics\bibleSlide.txt
C:\Read Holyrics\bibleTitle.txt
C:\Read Holyrics\musicSlide.txt
C:\Read Holyrics\musicTitle.txt
C:\Read Holyrics\visible.txt

These files update automatically whenever Holyrics changes the slide.

---

## 🔧 Changing Settings (Auto-reloading)

All settings are stored in:

worker.config.json

You can edit this file to change:

- Holyrics URL
- Browser type (chromium/firefox)
- Update speed
- Output file locations
- Logging level

HolyricsReader watches this file automatically — changes take effect within seconds.

### File Path Formats in Windows - Backslash ( \ )

In Windows operating systems, the backslash (\) is the standard path separator. This is the conventional way to represent file paths. 
Example:

String downloadDir = "`C:\\logs2\\`";

In programming languages the backslash ( \ ) is used to configure/ignore context.

---

## 📜 Logs

Logs are stored in:

logs/

A new log file is created each day.  
Old logs are automatically deleted based on the retention setting in worker.config.json.

### Log level values

The log level values are "fatal", "error", "warning", "info", and "debug".
Using log levels, it is possible control the number of logs produced.

---

## ❗ Troubleshooting

### HolyricsReader is not updating text files
- Ensure Holyrics is running
- Ensure the Holyrics URL in worker.config.json is correct
- Check the service status in services.msc
- Check logs/ for error messages

### Service fails to start
- Run `node worker.js`
- Check logs/

### Text files are empty
- Holyrics may not be showing any slide
- The CSS selector may not match the slide type
- Check the “visible” file — if empty, Holyrics is not sending text
- Check HTML produced by Holyrics. It requires css visible selector

### Installing dependencies manually (optional)
npm i --production

### Playwright browser missing
npm run playwright:install

The worker will reinstall browsers automatically.

---

