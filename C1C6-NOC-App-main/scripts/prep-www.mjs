// Builds www/ from src/: the NOC page as published, plus the Supabase shim and a local copy of SheetJS.
import fs from 'node:fs';
const out = 'www';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
let html = fs.readFileSync('src/index.html', 'utf8');
html = html.replace('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', 'xlsx.full.min.js');
const inject = '<script src="config.js"></script>\n<script src="noc-shim.js"></script>\n<script src="noc-fm.js"></script>\n';
if (!html.includes('noc-shim.js')) html = html.replace('<script>', inject + '<script>');
fs.writeFileSync(`${out}/index.html`, html);
for (const f of ['data.json', 'noc-shim.js', 'noc-fm.js', 'config.js']) fs.copyFileSync(`src/${f}`, `${out}/${f}`);
fs.copyFileSync('node_modules/xlsx/dist/xlsx.full.min.js', `${out}/xlsx.full.min.js`);
console.log('www ready');
