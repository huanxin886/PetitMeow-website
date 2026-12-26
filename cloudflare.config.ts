import { bindings, defineConfig, defineWorker } from "@cloudflare/config";

export default defineConfig({
  worker: defineWorker({
    name: "petitmeow-website",
    compatibilityDate: "2026-10-31",
    compatibilityFlags: [],
    entrypoint: "./src/worker.mjs",
    workersDev: true,
    previewUrls: false,
    domains: ["petitmeow.cn", "www.petitmeow.cn"],
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
      // 静态重资产 /assets/* 绕开 Worker 直走 Cloudflare 边缘 CDN 与 _headers 强缓存；
      // HTML 路由与 /api/* 继续走 Worker，完整保留 www.petitmeow.cn 301 重定向、*.workers.dev noindex 与边缘接口。
      runWorkerFirst: ["/*", "!/assets/*"],
    },
    env: {
      ASSETS: bindings.assets(),
    },
  }),
});
