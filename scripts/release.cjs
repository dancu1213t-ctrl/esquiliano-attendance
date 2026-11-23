const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const prettier = require('prettier');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const resources = [...html.matchAll(/(?:src|href)="([^"/?]+\.(?:js|css))(?:\?[^"\s]*)?"/g)].map(
  (match) => match[1],
);
const files = [...new Set(['index.html', 'sw.js', 'manifest.webmanifest', ...resources])].sort();
const normalize = (text) =>
  text
    .replace(/(name="app-version"\s+content=")[^"]+/g, '$1__BUILD__')
    .replace(/esquiliano-shell-[a-zA-Z0-9._-]+/g, 'esquiliano-shell-__BUILD__')
    .replace(/(\.(?:js|css)\?v=)[a-zA-Z0-9._-]+/g, '$1__BUILD__')
    .replace(/\r\n/g, '\n');
async function main() {
  const config = JSON.parse(read('.prettierrc.json'));
  const hash = crypto.createHash('sha256');
  for (const file of files) {
    const source = normalize(read(file));
    const canonical = /\.(js|css|html)$/.test(file)
      ? await prettier.format(source, { ...config, filepath: file })
      : source;
    hash.update(file + '\0' + canonical + '\0');
  }
  const version = hash.digest('hex').slice(0, 16);
  const release = JSON.stringify({ version }, null, 2) + '\n';
  const updatedHtml = await prettier.format(
    html
      .replace(/(name="app-version"\s+content=")[^"]+/g, (_, prefix) => prefix + version)
      .replace(/(\.(?:js|css)\?v=)[a-zA-Z0-9._-]+/g, (_, prefix) => prefix + version),
    { ...config, filepath: 'index.html' },
  );
  const sw = await prettier.format(
    read('sw.js')
      .replace(/esquiliano-shell-[a-zA-Z0-9._-]+/g, 'esquiliano-shell-' + version)
      .replace(/(\.(?:js|css)\?v=)[a-zA-Z0-9._-]+/g, (_, prefix) => prefix + version),
    { ...config, filepath: 'sw.js' },
  );
  if (process.argv.includes('--check')) {
    if (read('app-release.json') !== release || html !== updatedHtml || read('sw.js') !== sw) {
      console.error('Release metadata is out of date. Run npm run release after changing the app.');
      process.exitCode = 1;
    } else console.log('Release metadata matches app source: ' + version);
  } else {
    for (const [file, text] of [
      ['index.html', updatedHtml],
      ['sw.js', sw],
      ['app-release.json', release],
    ])
      fs.writeFileSync(path.join(root, file), text);
    console.log('Prepared app release ' + version);
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
