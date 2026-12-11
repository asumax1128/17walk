// src/ の各ファイルを1枚の index.html にまとめる： node build.js
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const js = ['engine.js', 'ai.js', 'tiles.js', 'sfxgen.js', 'sound.js', 'dice.js', 'net.js', 'ui.js'].map(f => `// ---- ${f} ----\n` + src(f)).join('\n');
const kana = fs.readFileSync(path.join(__dirname, 'src', 'fonts', 'kana-antique.woff2')).toString('base64');
const kanaFace = `@font-face{font-family:"KanaAntique";font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${kana}) format("woff2");}`;
const html = src('template.html')
  .replace('/*@@CSS@@*/', () => src('style.css').replace('/*@@KANAFONT@@*/', () => kanaFace))
  .replace('/*@@CONFIG@@*/', () => src('config.js'))
  .replace('/*@@JS@@*/', () => '(function(){\n' + js + '\n})();');
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(1) + ' KB');
