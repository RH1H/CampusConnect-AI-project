
import { defineConfig, transformWithOxc } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function transformJsxInJs() {
  return {
    name: "transform-jsx-in-js",
    enforce: "pre",

    async transform(code, id) {
      const filePath = id.split("?")[0];

      if (!filePath.endsWith(".js")) {
        return null;
      }

      const result = await transformWithOxc(code, id, {
        lang: "jsx",
        jsx: {
          runtime: "automatic",
        },
      });

      return {
        code: result.code,
        map: result.map,
      };
    },
  };
}

export default defineConfig({
  plugins: [
    transformJsxInJs(),
    react(),
    tailwindcss(),
  ],
});
