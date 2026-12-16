<div align="center">

# Liangxu Auto Monitor

When a slot opens, your phone rings first and your accounts join the pool on their own

[中文](README.md) | [English](README.en.md)

</div>

---

## What is this

Slots on Liangxu open for only a few minutes at a time. Sitting in front of your computer refreshing the page is exhausting, and third-party monitor pages often lag or report wrong numbers. By the time you notice, the slots are gone.

So I built this extension. It talks directly to the official Liangxu API and checks every 5 seconds. When a slot opens, your desktop pops a notification, your phone rings loudly through Bark, and the accounts you queued up get submitted one by one automatically. Log in once in the morning and forget about it.

## Features

- Checks slots every 5 seconds via the official API, no third-party monitor needed
- Loud Bark alert on your phone when slots open, works even on silent
- Queue multiple accounts, one JSON per line, submitted one at a time with result confirmation
- Token auto-renewal, log in once and it works all day
- Pauses immediately on failure, never retries on its own, no duplicate submissions
- Set a minimum slot threshold so tiny openings do not bother you
- Duplicate emails are removed automatically
- Full log of submissions and results, emails masked

## Is my data safe

Yes. Your data stays on your own computer.

Your account queue, token, and password live only in the current Chrome session and are cleared when you close the browser. Nothing is written to disk. The extension only connects to Liangxu and Bark. There is no author server and nothing is collected. The code is fully open source, read it yourself if you like.

## Install

1. Download this repo and unzip it to a permanent folder
2. Open `chrome://extensions/` in Chrome and turn on Developer mode
3. Click Load unpacked and select the unzipped folder
4. Log in to the Liangxu dashboard in Chrome

## Usage

Monitor only: enter your Bark key, tap Test alert to confirm your phone rings, then start monitoring.

Auto submit: enter your Liangxu username and password, click Log in and get token. Paste your accounts one JSON per line, save the queue, enable auto submit, and start monitoring.

```json
{"email":"a@gmail.com","refresh_token":"..."}
{"email":"b@gmail.com","refresh_token":"..."}
```

## Heads up

Your computer and Chrome need to stay on. First run monitor-only to check accuracy, then try auto submit with one account before queueing many. Use at your own risk and follow the platform rules.

## License

MIT. Fork away.
