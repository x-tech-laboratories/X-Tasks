---
title: Testing and contributing
sidebar:
  order: 8
---

## Tests

Tests live in `tests/` and run with Vitest:

```sh
npm test                          # everything
npx vitest run tests/views.test.ts   # one file
```

They cover the views and rule helpers, the syntaxes, schedules and streaks, reports, the table, task history, the web
server, migrations and the page itself (`app.test.tsx`, against `tests/fake_bridge.ts`). `tests/fixtures.ts` builds
tasks, tags and groups for them.

> [!WARNING]
> Tests, screenshots and experiments must use a throwaway database: set `X_TASKS_USER_DATA` to a scratch folder. Never touch `~/.config/x-tasks/tasks.db`.

## CI

`.github/workflows/ci.yml` runs on every push and pull request to `main`: X-App's `app-ci` action (build, tests with the
coverage floor, lint), `app-nix` building `./nix#default` and `./nix#desktop`, and on each push to `main` the Android and Linux packages, published together as that push's release.
`.github/workflows/android.yml` builds the release APK, the AppImage and the Flatpak on pushes to `main` and publishes them as one release.

## Code style

- TypeScript throughout, with `snake_case` names spelt out in full.
- Files are split into sections under `// ====` banners.
- Comments are one plain sentence describing what the code does now.
- Shared, app-independent widgets and helpers belong in X-App rather than in this repository.

## Commits

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), such as
`feat(sync): …` or `fix: …`.

## These docs

These docs are shown on the [X-Tech Laboratories site](https://x-tech-laboratories.github.io/projects/x-tasks/), which reads
the `docs/` folder of `main` from this repository each time it builds, and builds again when the folder changes. User
documentation lives in `docs/user/`, developer documentation in `docs/developer/`, and pictures in `docs/public/`.

To preview a change, check out
[x-tech-laboratories.github.io](https://github.com/x-tech-laboratories/x-tech-laboratories.github.io), point the X-Tasks
mount in its `site.config.ts` at your folder, and run the site:

```ts
source: { directory: "../X-Tasks/docs" },
```

```sh
npm ci && npm run dev
```

When a change adds or alters a feature, update the matching user page, and the developer page if it changes how the
code is built or fits together.
