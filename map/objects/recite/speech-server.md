---
type: object
description: The optional bigger model, and the path to it
universe: live
status: verified
verified: 2026-12-23 @ 692549a
entity: speech-server/app.py
---

# Speech server

An optional Python program with a bigger speech model. It checks each finished phrase again, and its answer is used instead of the phone model's.

## Why this shape

The browser only talks to this app's own server, which adds the secret token. Any failure returns "no answer" and the phone model is used, so recite mode works the same with no speech server at all.

## Shape

- Browser side: `app/utils/recite/serverCheck.ts:45`
- App server side: `server/lib/speech.ts:38`, `server/api/recite/transcribe.post.ts:7`, `server/api/recite/status.get.ts:8`
- Python side: `speech-server/app.py:99`. One check runs at a time and a few wait; beyond that it answers 503: `speech-server/app.py:114`
- Set with `SPEECH_SERVER_URL` and `SPEECH_SERVER_TOKEN`. If either is missing, it is off: `server/lib/speech.ts:23`

## Connected to

- **joins:** [word matcher](word-matcher.md)
- **looks-like-but-is-not:** `server/`, the app's own server

## If you change this

- **Hits:**
  - `app.py`, `convert_model.py`, either requirements file named in the generator, `setup.sh` or the service file: rebuild `deploy/oracle-init.sh` with `python make_oracle_init.py` from `speech-server/`: `speech-server/make_oracle_init.py:13-20`. Only its pytest checks this, and **CI doesn't run it**
  - On Windows, check the script has Unix line endings (LF) before pasting it into Oracle, or copy it from GitHub
  - The generated script must stay under Oracle's 32 KB limit: `speech-server/tests/test_oracle_init.py`
  - Audio format (16-bit, 16 kHz, one channel, 30 s at most): `app/utils/recite/serverCheck.ts:35`, `server/lib/speech.ts:16` and `speech-server/app.py:32-34` must agree. The web server in front also refuses anything over 1 MB: `speech-server/deploy/setup.sh:72`
  - Time limits: the app server gives up at 12 s and the browser at 14 s. Keep that order: `server/lib/speech.ts:17`, `app/utils/recite/serverCheck.ts:20`
  - `/healthz` must keep returning `ok: true`: `server/lib/speech.ts:65`
- **Does not hit:** a server that is already running. It changes only when you set it up again

## Surfaces

| Surface | Role |
|---|---|
| recite page, settings drawer | show and use it |
| Vercel project settings | hold the address and token |
| Oracle Cloud | where the setup script is meant to run |

## See

- Source: [app.py](../../../speech-server/app.py), [speech.ts](../../../server/lib/speech.ts), [serverCheck.ts](../../../app/utils/recite/serverCheck.ts)
- Setup: [speech-server/README.md](../../../speech-server/README.md)
