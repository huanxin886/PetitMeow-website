# PetitMeow Website（星布喵官方网站）

Official website, download guide, interactive onboarding, and bilingual documentation for **[PetitMeow (星布喵)](https://github.com/huanxin886/PetitMeow)** — an independent open-source pure-vision Android automation assistant for *Petit Planet* (《星布谷地》).

- **Live Site**: <https://petitmeow.cn>
- **Main Android Repository**: <https://github.com/huanxin886/PetitMeow>
- **Official QQ Groups**: Community `152598498` (open) · Developer `1139544355` (GitHub verification required — newcomers receive a one-click verification link from the bot after joining)
- **Hosting**: Cloudflare Workers Static Assets (`petitmeow-website`)
- **CI/CD**: GitHub Actions (`.github/workflows/deploy.yml`) — hourly lightweight upstream fingerprint check (`cron: "17 * * * *"`), plus automatic build, verification, and deploy on `push` to `main`, `repository_dispatch`, or manual dispatch (`force_deploy`).

## Architecture & Performance Highlights (v4)

- **Design System (C1 Cozy Oat & Moss / Warm Pine Starry Night)**:
  - Default light palette `#FDFBF5` with moss green accent `#3B6B35`, optional dark palette `#151814` with sage green accent `#8CC67A`, transparent Alpha WebP Tika illustrations, and View Transitions circular theme switch. Every core foreground/background pair is mathematically verified to meet **WCAG AA (`>= 4.5:1`)** at build/test time. See [DESIGN.md](DESIGN.md) for the complete specification.
- **L2 Split Hero & 12-Column Asymmetric Bento**:
  - 55:45 split hero with a **Split Download Pill** (`arm64-v8a` / `x86_64` / `universal` direct selector), 4 single-source KPIs, interactive 5-screen real Android screenshot stage with fullscreen lightbox, clickable Tika encouragement bubble, 12-column feature Bento grid, and full task-group cards strictly conserving upstream `interface.json` task counts.
- **Zero-Waste 5-Mode On-Demand Multi-Fonts**:
  - Visitors can switch between 5 font presets (`kuaile` default, `marker`, `wenkai`, `modern`, and 0 KB `system`) via the header `Aa` picker or mobile drawer. Only the active preset's content-hashed CSS (`font-<preset>.<8hex>.css`) is loaded; unselected fonts incur **0 bytes** of network traffic. CJK fonts use 2-tier `unicode-range` subsets (`core` + `ext`), paired with trimmed Geist / Geist Mono Latin subsets (zero `latin-ext` bloat).
- **External Stroked SVG Sprite & Per-Route CSS Splitting**:
  - All site icons compile into a single content-hashed stroked sprite `/assets/icons.<8hex>.svg` (`<= 16 KiB` raw, `~2.5 KiB` gzip) with zero inline `<svg class="sr-sprite">` bloat in HTML.
  - Stylesheets are minified, content-hashed, and split per route (`base` + `home` / `download` / `guide` / `docs`) alongside minified `app.<hash>.js`.
- **Cloudflare Edge Acceleration & Caching**:
  - Build Output v1 sets `assets.runWorkerFirst: ["/*", "!/assets/*"]` so all static `/assets/*` files bypass the Worker and serve directly from Cloudflare's edge CDN.
  - Hashed bundles (`/assets/*.css`, `/assets/*.js`, `/assets/icons.*.svg`) and `/assets/fonts/*` receive `Cache-Control: public, max-age=31536000, immutable`; `/sync-state.json` enforces `no-store`; `/api/github-live.json` serves `public, max-age=300, stale-while-revalidate=3600` (with strict `no-store` static fallback on upstream rate limits).

## Local Development & Quality Gates

```bash
npm ci
PETITMEOW_SOURCE_DIR=../PetitMeow npm run build
npm test
npm run preview
```

`npm test` runs `scripts/verify.mjs` (full static/security audit + 6 Shift-Left gates: external SVG sprite integrity, `<= 95 KiB` homepage HTML & `_headers` cache budgets, per-route CSS class coverage, full-bundle 4px spacing grid + task count conservation, LCP preload/no-lazy + zero-prefetch lightbox, and mathematical WCAG AA contrast verification, plus Worker & Cloudflare Build Output v1 tests) followed by `node --test tests/*.test.mjs`.

## Automated Deployment Setup (GitHub Actions → Cloudflare Workers)

In this repository's **Settings → Environments → `production`**:

1. Restrict deployment branches to `main`.
2. Add environment secrets:
   - `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit + Account Settings: Read + Zone DNS/Workers Routes if managing custom domains)
   - `CLOUDFLARE_ACCOUNT_ID` (`b6da35d64ac0dc77e980dfaa80d9ad9e`)

On every `push` to `main`, scheduled sync with detected upstream changes, or manual `force_deploy`, `build-and-verify` builds & tests the site and uploads `.cloudflare/output/v1`, then `deploy` publishes that exact verified bundle via `npx cf deploy --prebuilt --mode production`.

## Open-Source Font Attributions (SIL OFL 1.1)

Self-hosted font subsets bundled in `src/assets/fonts/` and `dist/assets/fonts/` are distributed under the **SIL Open Font License 1.1**:

- **ZCOOL KuaiLe（站酷快乐体）** — ZCOOL / Hu XiaoBo Studio (Google Fonts), SIL OFL 1.1
- **Fredoka** — Milena Brandao (Google Fonts), SIL OFL 1.1
- **LXGW Marker Gothic（霞鹜漫黑）** — LXGW, SIL OFL 1.1
- **LXGW WenKai（霞鹜文楷）** — LXGW, SIL OFL 1.1
- **Nunito** — Vernon Adams, Cyreal & Jacques Le Bailly (Google Fonts), SIL OFL 1.1
- **Geist & Geist Mono** — Vercel Inc. (`@fontsource/geist`, `@fontsource/geist-mono`), SIL OFL 1.1

## License

Website code is licensed under MIT. Upstream [PetitMeow](https://github.com/huanxin886/PetitMeow) is licensed under `AGPL-3.0-only`. *Petit Planet* (《星布谷地》) trademarks and character rights belong to their respective owners.
