# Agent Instructions for Kinex

## Summary

Kinex is a TypeScript site runtime: one bootstrapper plus an all-plugin runtime.
Static builds are the main path, the 3100 server mode is optional, configuration
and content live in MySQL, and Astro is a rendering dependency called by Kinex —
never a build entry point. Astro 7, Svelte 5, Tailwind 4 and pnpm 11 are in use;
Node.js must be >= 22.23.4.

## Non-negotiable rules

- **No demos, no mocks.** Every command in docs must run for real. Do not add
  placeholder plugins, fake data sources, stubbed builds or "example only" pages.
  Prove changes with a real `kinex build`, real test output or a real HTTP call.
- **The bootstrapper is the only non-plugin.** `kinex.boot.ts` plus
  `packages/bootstrapper` may not grow product logic. Everything else — loader,
  registry, config bus, DB, Astro driver, theme, admin, build pipeline — is a
  plugin with a manifest and a lifecycle.
- **Astro never builds directly.** Only `packages/astro-driver` may call Astro's
  programmatic API, and only with `KINEX_BUILD=1`. Do not add `astro build` to any
  script, CI job, workflow or README instruction. All three gates must keep
  working: config guard, `package.json` scan in `kinex check`, artifact manifest.
- **Tenant isolation is code-enforced.** MySQL has no RLS. Every tenant table
  carries `tenant_id`, every index starts with it, and all reads go through
  tenant-scoped stores. Never add a query that can read across tenants.
- **Worker plugins cannot render.** A plugin with `isolation: "worker"` must not
  declare pages, slots, build hooks or `integration:` capabilities. Rendering
  belongs to the build process; remote plugins get data/admin/webhook RPC only.
- **Scopes are declared, not inferred.** `scope: "singleton" | "tenant"` lives in
  the manifest. Singleton plugins reach tenant data only via `ctx.forTenant(id)`.
- **Versioning is fixed.** `manifest.kinex` must exactly match the runtime version;
  dependency versions in `requires` use exact semver.
- **Faults are isolated.** A failed plugin `setup` disables that plugin and its
  dependents; it must not take down other plugins or tenants.
- **Design tokens stay declarative.** Motion presets expose intensity, duration,
  easing and an on/off switch; always honor `prefers-reduced-motion`.

## Verification

```bash
pnpm install
node packages/cli/bin.ts check          # manifests, site DSL, build entry points
node packages/cli/bin.ts db             # tenant column and index checks
node packages/cli/bin.ts build --dry-run
node packages/cli/bin.ts build          # real build, writes dist/<tenant>/.kinex/build.json
node packages/cli/bin.ts admin <email> <password>
node packages/cli/bin.ts serve --port 3100   # /admin login, config editor, build trigger
node --test packages/runtime/test/*.test.ts packages/db/test/*.test.ts packages/build/test/*.test.ts packages/server/test/*.test.ts
```

A change is not done until the smallest relevant command above has been run and
its real output recorded. Never report a build, test or push that did not happen.

## Repository context

- `kinex.boot.ts` → `packages/bootstrapper` → `packages/runtime/src/start.ts`.
- `packages/runtime` owns graph resolution (`graph.ts`), site validation
  (`site.ts`), contexts (`contexts.ts`) and setup isolation (`start.ts`).
- `packages/db` owns the schema, `TenantStore` and `ConfigBus`, plus the real
  Drizzle/mysql2 connection (`kinex db migrate|seed|status`). Builds record the
  live `configVersion` when the database is reachable and 0 otherwise; CI has no
  database, so it builds from the committed config modules.
- `themes/kinex` holds 198 theme plugins. Each page or endpoint plugin declares
  its route in `astroSetup`, and `kinexTheme()` injects all 32 routes through the
  Astro driver. The repository has no root `src/` tree or file-based page
  directory.
- User-owned trees live at the repository root: `content/`, `data/`, `assets/`,
  `public/` and `config/`; collections are assembled in `content.config.ts`.
- `docs/assets/svg` holds animated logo, dividers, the pipeline demo and the icon set.
  Keep SMIL/CSS only, no scripts, no `foreignObject`, always add a
  `prefers-reduced-motion` fallback.
- License: Kinex is MIT; copyright notices for the project and upstream authors
  are preserved in `LICENSE` and must stay visible in docs.

## Container persistence

Only `/workspace` survives environment resets. Before any gh/git/database work, run
`source scripts/kinex-env.sh`. It sets `GH_CONFIG_DIR=/workspace/.kinex/gh`,
`GIT_CONFIG_GLOBAL=/workspace/.kinex/gitconfig` and defaults `KINEX_DATABASE_URL`.
Tokens live under `/workspace/.kinex/**` and must never be committed.

## Commits

Conventional commits: `type(scope): subject` (`feat`, `fix`, `docs`, `refactor`,
`test`, `chore`). One topic per commit. Never force-push `main` without an explicit
request from the owner.
