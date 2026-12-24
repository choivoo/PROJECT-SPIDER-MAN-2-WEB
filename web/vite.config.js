import { defineConfig } from 'vite';

// 공유 미리보기 이미지는 절대 주소가 필요합니다. Netlify 가 빌드할 때 URL 을 넣어 줍니다.
const site = process.env.SITE_URL || process.env.URL || '';
export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  plugins: [{ name: 'site-url', transformIndexHtml: html => html.replaceAll('%SITE_URL%', site) }],
});
