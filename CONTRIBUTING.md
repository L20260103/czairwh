# Contributing

The app is the Coolzone warehouse stock book. The interface is English. Do not change stored stock, names, SKUs, prices, or movements unless the task is explicitly a data migration that the owner asked for.

Every pull request that changes `src/`, `android/`, or `e2e/` must update `README.md` and `CHANGELOG.md` in the same change. The Docs workflow rejects the pull request otherwise. Write both files in English.

Do not merge to `main`, deploy GitHub Pages, or replace the `apk-latest` release until the Playwright phone audit and the Android emulator smoke are green. If the emulator cannot run, say so and do not deploy.

Playwright tests must mock Supabase. Never point a test at the production project `vpsemuqatdafmezsawbe` with writes.

Phone and folded layouts follow One UI. Desktop at 1024px and wider keeps the existing sidebar layout.
