import { build } from 'vite';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const previewDir = path.join(root, 'public', 'previews');
const previews = Object.fromEntries(await Promise.all(
  (await readdir(previewDir)).filter(name => name.endsWith('.webp')).sort().map(async name =>
    [name.slice(0, -5), 'data:image/webp;base64,' + (await readFile(path.join(previewDir, name))).toString('base64')]
  )
));
const icon = 'data:image/png;base64,' + (await readFile(path.join(root, 'public/icons/icon-192.png'))).toString('base64');

function replaceOnce(code, from, to, label) {
  if (code.split(from).length !== 2) throw new Error('Unexpected standalone build input: ' + label);
  return code.replace(from, to);
}

// Isolated build-only transforms: do not change the deployed PWA or its cache.
// The local file already includes every asset and does not need a service worker.
const portable = {
  name: 'fizlab-standalone',
  enforce: 'pre',
  transform(code, id) {
    const expected = id.replaceAll('\\', '/');
    if (expected.endsWith('/src/components/LabPreview.tsx')) {
      const replacement = replaceOnce(code, 'src={`${import.meta.env.BASE_URL}previews/${id}.webp`}', 'src={standalonePreviews[id]}', 'preview source');
      return 'const standalonePreviews: Record<string,string> = ' + JSON.stringify(previews) + ';\n' + replacement;
    }
    if (expected.endsWith('/src/main.tsx')) {
      let replacement = replaceOnce(code, "import { OfflineStatus } from './components/OfflineStatus';", "import './components/OfflineStatus.css';", 'offline component');
      replacement = replaceOnce(replacement, '{import.meta.env.PROD && <OfflineStatus />}', '<div className="offline-status" data-offline-status="standalone" role="status">Автономная сборка · данные только в этом браузере</div>', 'offline notice');
      return replacement;
    }
  },
};

const result = await build({
  root,
  plugins: [portable],
  build: {
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const outputs = (Array.isArray(result) ? result : [result]).flatMap(item => item.output ?? []);
const html = outputs.find(item => item.type === 'asset' && item.fileName === 'index.html');
const chunks = outputs.filter(item => item.type === 'chunk');
const sheets = outputs.filter(item => item.type === 'asset' && item.fileName.endsWith('.css'));
if (!html || chunks.length !== 1 || sheets.length !== 1 || chunks[0].imports.length || chunks[0].dynamicImports.length) {
  throw new Error('Standalone expects one HTML, one self-contained JS chunk and one CSS asset.');
}
const chunk = chunks[0];
const css = String(sheets[0].source);
if (/<\/style/i.test(css)) throw new Error('Unexpected closing style tag in CSS');
let page = String(html.source);
page = page.replace(/<link\b[^>]*rel="(?:manifest|modulepreload)"[^>]*\/?\s*>/gi, '');
page = page.replace(/href="\.\/icons\/icon-192\.png"/g, 'href="' + icon + '"');
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const jsPattern = new RegExp('<script\\b[^>]*src="(?:\\./)?' + escapeRegExp(chunk.fileName) + '"[^>]*><\\/script>', 'i');
const cssPattern = new RegExp('<link\\b[^>]*href="(?:\\./)?' + escapeRegExp(sheets[0].fileName) + '"[^>]*>', 'i');
if (!jsPattern.test(page) || !cssPattern.test(page)) throw new Error('Expected external bundle tags missing');
page = page.replace(jsPattern, () => '<script type="module">\n' + chunk.code.replace(/<\/script/gi, '<\\/script') + '\n</script>');
page = page.replace(cssPattern, () => '<style>\n' + css + '\n</style>');
if (/<script\b[^>]*src=|<link\b[^>]*rel="(?:stylesheet|manifest|modulepreload)"/i.test(page)) {
  throw new Error('Standalone still contains external executable assets');
}
const output = path.join(root, 'dist-standalone', 'FizLab.html');
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, page);
console.log('Autonomous HTML: ' + output + ' (' + Buffer.byteLength(page) + ' bytes, ' + Object.keys(previews).length + ' previews)');
