import crypto from 'crypto';
import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PUBLIC_FONTS = path.join(PUBLIC_DIR, 'fonts');
const DIST_DIR = path.join(ROOT, 'dist');

fs.mkdirSync(PUBLIC_FONTS, { recursive: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

const fontsToCopy = [
  ['@fontsource/outfit/files/outfit-latin-500-normal.woff2', 'outfit-500.woff2'],
  ['@fontsource/outfit/files/outfit-latin-600-normal.woff2', 'outfit-600.woff2'],
  ['@fontsource/outfit/files/outfit-latin-700-normal.woff2', 'outfit-700.woff2'],
  ['@fontsource/manrope/files/manrope-latin-400-normal.woff2', 'manrope-400.woff2'],
  ['@fontsource/manrope/files/manrope-latin-500-normal.woff2', 'manrope-500.woff2'],
  ['@fontsource/manrope/files/manrope-latin-600-normal.woff2', 'manrope-600.woff2'],
  ['@fontsource/manrope/files/manrope-latin-700-normal.woff2', 'manrope-700.woff2'],
  ['@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2', 'ibm-plex-mono-400.woff2'],
  ['@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', 'ibm-plex-mono-500.woff2'],
];

for (const [srcRel, destName] of fontsToCopy) {
  fs.copyFileSync(path.join(ROOT, 'node_modules', srcRel), path.join(PUBLIC_FONTS, destName));
}

await esbuild.build({
  entryPoints: [path.join(ROOT, 'src', 'scene3d.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020'],
  outfile: path.join(PUBLIC_DIR, 'scene3d.js'),
  legalComments: 'none',
});

function sha384Integrity(filePath) {
  const data = fs.readFileSync(filePath);
  const hash = crypto.createHash('sha384').update(data).digest('base64');
  return `sha384-${hash}`;
}

const cssIntegrity = sha384Integrity(path.join(PUBLIC_DIR, 'styles.css'));
const appIntegrity = sha384Integrity(path.join(PUBLIC_DIR, 'app.js'));
const sceneIntegrity = sha384Integrity(path.join(PUBLIC_DIR, 'scene3d.js'));

const versionTag = cssIntegrity.slice(7, 15).replace(/[^a-zA-Z0-9]/g, '') +
  appIntegrity.slice(7, 13).replace(/[^a-zA-Z0-9]/g, '');

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

html = html.replace(
  /<link rel="stylesheet" href="\/styles\.css(?:\?[^"]*)?">/,
  `<link rel="stylesheet" href="/styles.css?v=${versionTag}" integrity="${cssIntegrity}" crossorigin="anonymous">`
);
html = html.replace(
  /<script type="module" src="\/scene3d\.js(?:\?[^"]*)?"><\/script>/,
  `<script type="module" src="/scene3d.js?v=${versionTag}" integrity="${sceneIntegrity}" crossorigin="anonymous"></script>`
);
html = html.replace(
  /<script src="\/app\.js(?:\?[^"]*)?" defer><\/script>/,
  `<script src="/app.js?v=${versionTag}" integrity="${appIntegrity}" crossorigin="anonymous" defer></script>`
);

fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf8');
console.log('Build complete: fonts copied, scene3d.js bundled, and SRI-protected dist/index.html generated.');
