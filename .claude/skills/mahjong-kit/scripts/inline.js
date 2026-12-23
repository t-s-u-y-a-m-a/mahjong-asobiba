// mahjong-kit：HTML の <script data-mj="engine"> / <script data-mj="tiles"> / <script data-mj="profile"> / <script data-mj="furigana"> に最新の assets を流し込む（Node 版）
//   node inline.js path/to/index.html
const fs = require('fs'), path = require('path');
const file = process.argv[2];
if (!file) { console.error('usage: node inline.js index.html'); process.exit(1); }
let html = fs.readFileSync(file, 'utf8'), found = 0;
for (const name of ['engine', 'tiles', 'profile', 'furigana']) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'assets', name + '.js'), 'utf8');
  const re = new RegExp('(<script data-mj="' + name + '">)[\\s\\S]*?(</script>)');
  if (re.test(html)) { found++; html = html.replace(re, (_, a, b) => a + '\n' + code + '\n' + b); console.log('inlined ' + name + '.js'); }
}
if (!found) { console.error('no <script data-mj="..."> marker found'); process.exit(1); }
fs.writeFileSync(file, html);
