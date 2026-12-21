import { build } from 'esbuild';

await build({
  stdin: {
    contents: `
      import { initLumaLinkAds } from './config_snippets/admob_integration.js';
      window.addEventListener('load', () => {
        if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
          initLumaLinkAds();
        }
      });
    `,
    resolveDir: process.cwd(),
    loader: 'js'
  },
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  outfile: 'www/admob.bundle.js'
});

console.log('Bundled native AdMob bridge to www/admob.bundle.js');
console.log('Add <script defer src="./admob.bundle.js"></script> before </body> in www/index.html for Capacitor builds.');
