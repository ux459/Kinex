<div align="center">

<img src="./docs/assets/svg/kinex-logo.svg" width="96" height="96" alt="Kinex" />

# Kinex

**A bootstrapper plus an all-plugin runtime for building sites.**

Static-first · MySQL-backed · Motion-first · Astro inside, never in front

</div>

![divider](./docs/assets/svg/divider-orbit.svg)

## What Kinex is

Kinex is a TypeScript site runtime and build orchestrator. The only non-plugin
piece is the bootstrapper: it reads `kinex.boot.ts`, imports the runtime that file
names, and calls `start()`. The loader, plugin registry, config bus, database
layer, Astro driver, theme, admin and build pipeline are all plugins.

- **Astro is a dependency, not an entry point.** `kinex build` calls Astro's
  programmatic `build()`; running `astro build` directly fails on purpose.
- **Static first, server optional.** `kinex build` emits `dist/<tenant>/`;
  `kinex build --server` and `kinex serve` are the dynamic path (port 3100).
- **Configuration and content can live in MySQL.** The schema and Drizzle/mysql2
  driver are implemented; static builds record the live `configVersion` when the
  database is reachable and fall back to the committed config modules when it is not.
- **Motion is a first-class citizen.** Shared-container transitions are designed
  around the View Transitions API and a motion DSL with presets.

No demos, no mocks: every documented command is expected to run for real, and
verification uses actual builds rather than fixtures.

## Status

| Milestone | Scope | State |
| --- | --- | --- |
| P0 | bootstrapper, plugin runtime, SDK, CLI | done |
| P1 | schema, tenant isolation, config bus, MySQL driver | done |
| P2 | build plans, artifacts, Astro driver, build gates | done |
| P3 | plugin-driven routing and rendering | done: 32 routes injected from theme page and endpoint plugins |
| P4 | admin, auth, build queue, webhook | in progress: `kinex serve` (3100) with scrypt login, config editor, content pages, HMAC webhook and build trigger; queue pending |
| P5 | site-wide shared-container transitions | partial: MySQL motion tokens drive CSS variables; View Transitions wiring pending |
| P6 | remote plugin install, worker RPC | not started |

Every page and endpoint comes from a plugin under `themes/kinex/`. The theme
plugins register routes, content schemas and motion presets in the plugin graph;
there is no root `src/` tree and no file-based page directory.

## Quick start

Requirements: Node.js >= 22.23.4, pnpm 11, MySQL 8 or MariaDB 10.11 for `kinex db`
and for builds that record a real `configVersion`.

```bash
pnpm install

node packages/cli/bin.ts graph        # plugin graph and capability owners
node packages/cli/bin.ts check        # manifests, site DSL, build entry points
node packages/cli/bin.ts build --dry-run
node packages/cli/bin.ts build        # real static build into dist/<tenant>
node packages/cli/bin.ts db           # schema checks; `db sql` prints DDL
```

`pnpm build` is wired to `kinex build`; `pnpm kinex` forwards to the CLI.

Environment: `KINEX_TENANTS=default,staging` selects tenants for `--all` builds;
`KINEX_DATABASE_URL` overrides the local `mysql://kinex:***@127.0.0.1:3306/kinex`.

## Repository layout

```
kinex.boot.ts                the single bootstrap manifest
packages/bootstrapper        read manifest -> import runtime -> start()
packages/sdk                 manifests, DSLs, scoped contexts
packages/runtime             dependency graph, capabilities, lifecycle, isolation
packages/db                  schema, tenant store, config bus
packages/build               build plans, graph hash, artifact manifest
packages/astro-driver        the only programmatic Astro entry
packages/cli                 kinex graph|check|build|serve|db
themes/kinex                198 theme plugins: pages, endpoints, components, content and config
content/                    posts, pages, spec, series and moments (user-owned)
data/                       typed navigation and page data
assets/                     local fonts and images
config/                     generated user config overlay and footer
content.config.ts           project-root content collections
docs/                       architecture notes
docs/assets/svg             animated logo, dividers, pipeline demo, icons
```

![pipeline](./docs/assets/svg/demo-pipeline.svg)

## Plugin contract

```ts
import { definePlugin } from "@kinex/sdk";

export default definePlugin({
  manifest: {
    id: "kinex",
    version: "0.1.0",
    scope: "tenant",            // singleton | tenant (declared, enforced)
    isolation: "in-process",    // in-process | worker
    kinex: "0.1.0",             // fixed versioning: exact match required
    provides: ["theme", "page:/"],
    requires: [],
    permissions: ["db:read", "config:read", "motion:register"],
  },
  setup(ctx) { /* singletons see tenants(); tenant plugins get a tenant ctx */ },
});
```

Worker-isolated plugins may not declare pages, slots or build hooks: rendering
must stay in the build process. Tenant isolation is enforced in code because
MySQL has no native RLS: every tenant table carries `tenant_id`, and both the
schema check and the store reject cross-tenant access.

## Build gates

1. `astro.config.mjs` throws unless `KINEX_BUILD=1`, which only the Kinex driver sets.
2. `kinex check` scans `package.json` scripts for direct `astro build` calls.
3. `assertKinexArtifact` rejects any `dist/` directory without `.kinex/build.json`.

## Upstream and license

Kinex is released under the MIT License and builds on open-source work including
[Fuwari](https://github.com/saicaca/fuwari) by saicaca (MIT). Copyright notices
for the project and upstream authors are preserved in [LICENSE](./LICENSE).

![divider](./docs/assets/svg/divider-flow.svg)
