import { defineConfig } from 'vite';

// Relative base keeps every asset resolvable both at the custom domain root
// (https://sidera.aminiam.com/) and at the GitHub Pages project preview
// (https://aminiameva.github.io/Sidera/).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    sourcemap: false,
  },
});
