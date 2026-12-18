import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";

export default defineConfig({
  ...(process.env.ADMIN_TEST_ISOLATED_ROOT === "1" ? {
    server: { fs: { allow: [process.cwd(), realpathSync(resolve("node_modules"))] } },
  } : {}),
  plugins: [
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
