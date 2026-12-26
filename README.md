# PetitMeow Website（星布喵官方网站）

Official website, download guide, interactive onboarding, and bilingual documentation for **[PetitMeow (星布喵)](https://github.com/huanxin886/PetitMeow)** — an independent open-source pure-vision Android automation assistant for *Petit Planet* (《星布谷地》).

- **Live Site**: <https://petitmeow.cn>
- **Main Android Repository**: <https://github.com/huanxin886/PetitMeow>
- **Official QQ Groups**: Community `152598498` (open) · Developer `1139544355` (GitHub verification required — newcomers receive a one-click verification link from the bot after joining)
- **Hosting**: Cloudflare Workers Static Assets (`petitmeow-website`)
- **CI/CD**: GitHub Actions (`.github/workflows/deploy.yml`) — hourly lightweight upstream fingerprint check (`cron: "17 * * * *"`), plus automatic build, verification, and deploy on `push` to `main`, `repository_dispatch`, or manual dispatch (`force_deploy`).

## Architecture & Performance Highlights (v5)

- **Design System (C1 Cozy Oat & Moss / Warm Pine Starry Night)**:
  - Default light palette `#FDFBF5` with moss green accent `#3B6B35`, optional dark palette `#151814` with sage green accent `#8CC67A`, transparent Alpha WebP Tika illustrations, dedicated `1200×630` warm-oat Open Graph social cover (`/assets/og-cover.<8hex>.png`), and View Transitions circular theme switch with zero-flash `theme-color` sync. Every core foreground/background pair is mathematically verified to meet **WCAG AA (`>= 4.5:1`)** at build/test time. See [DESIGN.md](DESIGN.md) for the complete specification.
- **1360px L2 Frameless Orbit Hero & 12-Column Balanced Bento**:
  - `0.96fr : 1.04fr` desktop hero (`1.02fr : 0.98fr` at `961–1140px`) pairing a **Split Download Pill** (`arm64-v8a` / `x86_64` / `universal` direct selector + Beta/Preview channel + **MirrorChyan** fast CDN), 4 single-source KPIs, a frameless *Petit Planet* dashed-orbit 5-screen real Android screenshot stage with fullscreen lightbox, a clickable 3-layer anti-jitter Tika encouragement widget, a 12-column balanced Bento grid (`7+5` / `5+7`), and expandable 8-group task cards strictly conserving upstream `interface.json` task counts.
- **Locked 7-WOFF2 Self-Hosted Typography (`ZCOOL KuaiLe` + `Fredoka` + `Nunito` + `Geist Mono`)**:
  - Zero font-switcher overhead and zero `latin-ext` bloat: 7 trimmed self-hosted WOFF2 files with `@font-face` rules inlined directly into `base.<8hex>.css`.
  - CJK display glyphs use a disjoint 2-tier `unicode-range` split (`zcool-kuaile-core.woff2` + `zcool-kuaile-ext.woff2`) where **`zcool-kuaile-core.woff2` covers 100% of homepage and 404 display text** so first-paint homepage visitors never download `zcool-kuaile-ext.woff2`, paired with `fredoka-600`, `nunito-500/700` (including `×` `U+00D7`), and `geist-mono` (400/600 Latin).
- **External Stroked SVG Sprite & Strict Per-Route CSS Splitting**:
  - All site icons compile into a single content-hashed stroked sprite `/assets/icons.<8hex>.svg` (`<= 16 KiB` raw, `~2.5 KiB` gzip) with zero inline `<svg class="sr-sprite">` bloat in HTML.
  - Stylesheets are minified, content-hashed, and strictly isolated per route (`base` + `home` / `download` / `guide` / `docs`) alongside minified `app.<8hex>.js`. Homepage-only lightbox DOM and lazy-cloned mobile TOC keep non-matching pages lean.
- **Cloudflare Edge Acceleration & Single-Wildcard `immutable` Caching**:
  - Build Output v1 sets `assets.runWorkerFirst: ["/*", "!/assets/*"]` so all static `/assets/*` files bypass the Worker and serve directly from Cloudflare's edge CDN.
  - Content-hashed static assets use single-wildcard `immutable` rules in `_headers` (`/assets/fonts/*`, `/assets/*.css`, `/assets/*.js`, `/assets/icons.*.svg`, `/assets/art/*`, `/assets/screens/*`, `/assets/og-cover.*.png` → `Cache-Control: public, max-age=31536000, immutable`); `/sync-state.json` enforces `no-store`; `/api/github-live.json` serves `public, max-age=300, stale-while-revalidate=3600` for complete live responses (and `no-store` without edge caching on partial/static fallback). Responses on `*.workers.dev` attach `X-Robots-Tag: noindex, nofollow`.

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
   - `CLOUDFLARE_ACCOUNT_ID` (`<your-cloudflare-account-id>`)

On every `push` to `main`, scheduled sync with detected upstream changes, or manual `force_deploy`, `build-and-verify` checks out the exact upstream commit pinned by `check-upstream`, builds & tests the site, and uploads `.cloudflare/output/v1`, then `deploy` verifies both Cloudflare secrets are configured (failing fast if missing) and publishes that exact verified bundle via `npx cf deploy --prebuilt --mode production`.

## Open-Source Font Attributions (SIL OFL 1.1)

Self-hosted font subsets bundled in `src/assets/fonts/` and `dist/assets/fonts/` are distributed under the **SIL Open Font License 1.1**:

- **ZCOOL KuaiLe（站酷快乐体）** — ZCOOL / Hu XiaoBo Studio (Google Fonts), SIL OFL 1.1
- **Fredoka** — Milena Brandao (Google Fonts), SIL OFL 1.1
- **Nunito** — Vernon Adams, Cyreal & Jacques Le Bailly (Google Fonts), SIL OFL 1.1
- **Geist Mono** — Vercel Inc. (`@fontsource/geist-mono`), SIL OFL 1.1

## License

Website code is licensed under MIT. Upstream [PetitMeow](https://github.com/huanxin886/PetitMeow) is licensed under `AGPL-3.0-only`. *Petit Planet* (《星布谷地》) trademarks and character rights belong to their respective owners.
