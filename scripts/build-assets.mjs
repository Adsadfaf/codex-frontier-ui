import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const assetsDir = path.join(root, 'assets');

const rawCss = fs.readFileSync(path.join(root, 'theme/frontier-v1.7.css'), 'utf8');
const rawJs = fs.readFileSync(path.join(root, 'theme/frontier-v1.7.js'), 'utf8');
const sairaBuf = fs.readFileSync(path.join(assetsDir, 'Saira.ttf'));
const contourA = fs.readFileSync(path.join(assetsDir, 'contour-a.svg'), 'utf8').trim();
const contourB = fs.readFileSync(path.join(assetsDir, 'contour-b.svg'), 'utf8').trim();

function svgToDataUrl(svg) {
  const encoded = encodeURIComponent(svg)
    .replace(/%20/g, ' ')
    .replace(/%3D/g, '=')
    .replace(/%3A/g, ':')
    .replace(/%2F/g, '/')
    .replace(/'/g, '%27');
  return `url("data:image/svg+xml,${encoded}")`;
}

const fontFace = [
  '@font-face {',
  "  font-family: 'Frontier Saira';",
  `  src: url('data:font/ttf;base64,${sairaBuf.toString('base64')}') format('truetype');`,
  '  font-weight: 100 900;',
  '  font-stretch: 50% 125%;',
  '  font-style: normal;',
  '  font-display: swap;',
  '}'
].join('\n');

const bundledCss = rawCss
  .replace('/* __SAIRA_FONT_FACE__ */', fontFace)
  .replace('/* __CONTOUR_A_URL__ */ none', svgToDataUrl(contourA))
  .replace('/* __CONTOUR_B_URL__ */ none', svgToDataUrl(contourB));

const injectJs = `(() => {\nconst FRONTIER_STYLES = ${JSON.stringify(bundledCss)};\n${rawJs}\n})();\n`;

// Syntax check
new Function(injectJs);

fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.writeFileSync(path.join(root, 'build/frontier-bundle.css'), bundledCss, 'utf8');
fs.writeFileSync(path.join(root, 'build/frontier-inject.js'), injectJs, 'utf8');
fs.copyFileSync(path.join(assetsDir, 'Saira-OFL.txt'), path.join(root, 'build/Saira-OFL.txt'));

console.log('Built frontier-bundle.css:', (bundledCss.length / 1024).toFixed(1), 'KB');
console.log('Built frontier-inject.js :', (injectJs.length / 1024).toFixed(1), 'KB');
