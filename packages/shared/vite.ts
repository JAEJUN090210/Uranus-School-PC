import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

/**
 * SEED 부품은 저마다 원래 SEED 스타일을 불러온다. 그 스타일이 Turquoise에서 바꾼 색을 덮어쓰지 않도록 빼고,
 * 모양은 @uranus/design의 스타일만 쓴다.
 */
function withoutSeedStyles(): Plugin {
  const EMPTY = "\0seed-styles";
  return {
    name: "without-seed-styles",
    enforce: "pre",
    resolveId: (source, importer) =>
      source.endsWith(".css") && importer?.includes("@seed-design") ? EMPTY : undefined,
    load: (id) => (id === EMPTY ? "" : undefined),
  };
}

/** 두 앱이 함께 쓰는 빌드 설정. 개발할 때 동시에 켤 수 있도록 포트만 다르다. */
export const appConfig = (port: number) =>
  defineConfig({
    plugins: [withoutSeedStyles(), react()],
    clearScreen: false,
    server: { port, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
    optimizeDeps: { rolldownOptions: { plugins: [withoutSeedStyles()] } },
    // 최신 WebView2에서만 실행한다.
    build: { target: "chrome120" },
    test: {
      environment: "jsdom",
      restoreMocks: true,
      setupFiles: "@uranus/shared/test-setup",
      server: { deps: { inline: [/@seed-design/] } },
    },
  });
