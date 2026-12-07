import { bindings, defineConfig, defineWorker } from "@cloudflare/config";

export default defineConfig({
  worker: defineWorker({
    name: "petitmeow-website",
    compatibilityDate: "2026-10-31",
    entrypoint: "./src/worker.mjs",
    workersDev: true,
    domains: ["petitmeow.cn", "www.petitmeow.cn"],
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
      // 启用全路径先经 Worker，确保 www.petitmeow.cn 301 跳转、/api/* 缓存与全站安全响应头均生效
      runWorkerFirst: true,
    },
    env: {
      ASSETS: bindings.assets(),
    },
  }),
});
