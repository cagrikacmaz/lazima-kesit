import { defineConfig } from 'astro/config';

// GitHub Pages project site: https://cagrikacmaz.github.io/lazima-kesit/
export default defineConfig({
  site: 'https://cagrikacmaz.github.io',
  base: '/lazima-kesit',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
});
