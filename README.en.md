<div align="center">

# Liangxu Auto Monitor

A Chrome extension for Liangxu slot monitoring and automatic account submission

Adjustable check interval · Loud phone alerts when slots open · Queued accounts submitted automatically

[中文](README.md) | [English](README.en.md)

</div>

---

## Introduction

Slots on Liangxu open for only a short time, and manual refreshing rarely catches them. Third-party monitor pages also lag or report stale data. This extension calls the official Liangxu API directly, alerts your phone through Bark the moment slots open, and can submit queued accounts one by one automatically.

## Preview

<div align="center">
<img src="assets/preview.svg" width="420" alt="Extension preview">
</div>

The status bar turns green when slots open, with queue and log at a glance.

<div align="center">
<img src="assets/status-open.svg" width="560" alt="Green status bar when slots open">
</div>

When slots are full, the status bar turns red and the extension keeps waiting.

<div align="center">
<img src="assets/status-full.svg" width="560" alt="Red status bar when slots are full">
</div>

Station picker, Bark alert toggle, and check interval are all in the settings area.

<div align="center">
<img src="assets/settings.svg" width="520" alt="Station picker and interval settings">
</div>

## Features

- **Real-time monitoring**: checks the official API at your chosen interval, no third-party monitor needed
- **Phone alerts**: Bark critical alerts ring even when your phone is on silent
- **Voice alert**: your computer speaks when slots open
- **Automatic submission**: one at a time, next starts as soon as the platform confirms submission, no waiting for pool results
- **Token auto-renewal**: log in once and it works all day
- **No duplicate submissions**: pauses immediately on failure or unclear results, never retries on its own
- **Station picker**: tick only the stations you want, or leave all unticked for every station
- **Optional phone alerts**: Bark alerts can be turned off, desktop notifications only
- **Check interval**: choose 3s, 5s, 10s, 15s, 30s, or 1 minute
- **Flexible settings**: minimum slot threshold and automatic email deduplication
- **Run log**: every submission and result is recorded with masked emails
- **Slot record**: last opening time, slot count, duration, and openings today
- **Network backoff**: exponential retry on failures, phone alert after 5 consecutive failures
- **Duplicate guard**: submissions are recorded before sending, safe across background restarts
- **Non-blocking**: auto submission runs in the background without pausing monitoring

## Feature Tour

<div align="center">
<img src="assets/feature-alert.svg" width="560" alt="Bark phone alerts">
</div>

<div align="center">
<img src="assets/feature-queue.svg" width="560" alt="Queued auto submission">
</div>

<div align="center">
<img src="assets/feature-token.svg" width="560" alt="Token auto-renewal">
</div>

<div align="center">
<img src="assets/feature-history.svg" width="560" alt="Slot record">
</div>

<div align="center">
<img src="assets/feature-privacy.svg" width="560" alt="Local-only data">
</div>

## Privacy

All data stays local. Your account queue, token, and password live only in the current Chrome session and are cleared when the browser closes. Nothing is written to disk. The extension only connects to the official Liangxu API and Bark. There is no author server and no data collection. The code is fully open source and open to audit.

## Quick Start

1. Download this repo and unzip it to a permanent folder
2. Open `chrome://extensions/` in Chrome and enable Developer mode
3. Click Load unpacked and select the unzipped folder
4. Log in to the Liangxu dashboard in Chrome

## Usage

**Monitor only**: enter your Bark key, test the alert, then start monitoring.

**Auto submit**: enter your Liangxu username and password, click Log in and get token, paste accounts one JSON per line, enable auto submit, and start monitoring.

```json
{"email":"a@gmail.com","refresh_token":"..."}
{"email":"b@gmail.com","refresh_token":"..."}
```

## Notes

- Keep your computer and Chrome running while monitoring
- Test with monitor-only mode first, then try auto submit with a single account
- Follow the platform rules and use at your own risk

## License

MIT. Forks and contributions are welcome.
