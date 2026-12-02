import { defineConfig, type OxlintConfig } from "oxlint";
import { withBaseline } from "outtrue";
import recommended from "outtrue/configs/recommended.json" with { type: "json" };
import baseline from "./lint/design-system-baseline.json" with { type: "json" };

const config = defineConfig({
  extends: [recommended as OxlintConfig],
  settings: {
    "design-system": { alias: { "@/": "" }, primitives: "app/ui" },
  },
  rules: {
    "design-system/known-tokens": ["error", { theme: ["app/globals.css"] }],
    "design-system/one-way-imports": ["error", { layers: ["app/ui", "app/components", "app/page.tsx"] }],
  },
});

export default defineConfig(withBaseline(config, baseline));
