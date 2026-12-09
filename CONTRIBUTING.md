# Contributing

The app is the Coolzone warehouse stock book. The interface is English. Do not change stored stock, names, SKUs, prices, or movements unless the task is explicitly a data migration that the owner asked for.

Every pull request that changes `src/`, `android/`, or `e2e/` must update `README.md` and `CHANGELOG.md` in the same change. The Docs workflow rejects the pull request otherwise. Write both files in English.

Pull request checks are Docs and Phone. The Android emulator smoke is manual only (`workflow_dispatch` from the Actions tab). It is not required before merge, and it does not deploy the site or replace `apk-latest`. Merge when Docs and Phone are green.

Playwright tests must mock Supabase. Never point a test at the production project `vpsemuqatdafmezsawbe` with writes.

Phone layout stays first: large title, bottom bar, and big tap targets. Desktop at 1024px and wider keeps the sidebar. The visual system is the light Apple-style canvas.
