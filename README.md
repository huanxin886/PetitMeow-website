# PetitMeow Website（星布喵官方网站）

Official website, download guide, interactive onboarding, and bilingual documentation for **[PetitMeow (星布喵)](https://github.com/huanxin886/PetitMeow)** — an independent open-source pure-vision Android automation assistant for *Petit Planet* (《星布谷地》).

- **Live Site**: <https://petitmeow.cn>
- **Main Android Repository**: <https://github.com/huanxin886/PetitMeow>
- **Official QQ Groups**: Community `152598498` (open) · Developer `1139544355` (GitHub verification required — newcomers receive a one-click verification link from the bot after joining)
- **Hosting**: Cloudflare Workers Static Assets (`petitmeow-website`)
- **CI/CD**: GitHub Actions (`.github/workflows/deploy.yml`) — automatically syncs upstream docs & releases on `push` to `main`, manual dispatch, and every 6 hours (`cron: "0 */6 * * *"`).

## Local Development

```bash
npm ci
PETITMEOW_SOURCE_DIR=../PetitMeow npm run build
npm test
npm run preview
```

## Automated Deployment Setup (GitHub Actions → Cloudflare Workers)

In this repository's **Settings → Environments → `production`**:

1. Restrict deployment branches to `main`.
2. Add environment secrets:
   - `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit + Account Settings: Read + Zone DNS/Workers Routes if managing custom domains)
   - `CLOUDFLARE_ACCOUNT_ID` (`b6da35d64ac0dc77e980dfaa80d9ad9e`)

On every `push` to `main`, scheduled sync, or manual dispatch, `build-and-verify` builds & tests the site and uploads `.cloudflare/output/v1`, then `deploy` publishes that exact verified bundle via `npx cf deploy --prebuilt --mode production`.

## License

Website code is licensed under MIT. Upstream [PetitMeow](https://github.com/huanxin886/PetitMeow) is licensed under `AGPL-3.0-only`. *Petit Planet* (《星布谷地》) trademarks and character rights belong to their respective owners.
