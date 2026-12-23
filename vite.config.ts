import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode single` 은 모든 JS/CSS/WASM 을 HTML 하나에 담는다.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  // 렌더러와 게임 로직이 같은 three 인스턴스를 쓰도록 통일한다.
  resolve: process.env.VITEST ? {} : { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: { target: 'es2022', outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 4000 },
  test: { include: ['src/tests/unit/**/*.test.ts'], testTimeout: 60000 },
}) as any);
