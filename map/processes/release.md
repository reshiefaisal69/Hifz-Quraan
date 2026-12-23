---
type: process
description: From a pull request to the live app
universe: live
status: verified
verified: 2026-12-23 @ 692549a
consumes: []
produces: []
---

# Release

From a pull request to the sandbox, then the live app.

## Input → Movement → Output

A pull request runs the checks. Merging into `develop` deploys the sandbox, and merging `develop` into `main` deploys the live app. The owner does every merge.

## Why this shape

Vercel's own deploys are turned off for these two branches, so nothing goes out unless the checks pass first: `vercel.json:4-9`

## Steps

1. Lint, types, unit tests, build and integration tests: `.github/workflows/ci.yml:24-78`
2. A push to `develop` or `main` runs them again, then deploys: `.github/workflows/deploy.yml:20-41`
3. The build is told to target Vercel. Without this it builds a plain Node server and the deploy fails: `.github/workflows/deploy.yml:73-82`
4. For `develop`, the sandbox address is pointed at the new deploy: `.github/workflows/deploy.yml:94-99`

**Check:** all three CI jobs pass, then the owner reviews and merges.

## If you change this

- **Hits:**
  - `ci.yml` is also used by `deploy.yml`: `.github/workflows/deploy.yml:37`
  - Integration tests need a plain build in `.output/server`. Don't set the Vercel target there: `tests/integration/app.test.ts:72`
- **Does not hit:** the speech server. It isn't deployed or tested here: run its tests yourself, as its [README](../../speech-server/README.md) says

## Surfaces

| Surface | Role |
|---|---|
| GitHub secret `VERCEL_TOKEN` | needed to deploy |
| GitHub variables `VERCEL_SCOPE`, `VERCEL_PROJECT`, `VERCEL_SANDBOX_DOMAIN` | optional, with defaults: `.github/workflows/deploy.yml:48-50` |
| Vercel project | holds the app's environment variables |

## See

- Source: [ci.yml](../../.github/workflows/ci.yml), [deploy.yml](../../.github/workflows/deploy.yml)
