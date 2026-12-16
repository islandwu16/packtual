import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = process.argv[2] || path.join(root, 'dist', 'packtual-single.html');

const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const dataJs = fs.readFileSync(path.join(root, 'src', 'data.js'), 'utf8');
const checksJs = fs.readFileSync(path.join(root, 'src', 'checks.js'), 'utf8');
const tripJs = fs.readFileSync(path.join(root, 'src', 'trip.js'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');

const assetKeys = [
  'avatar', 'cover', 'corner0', 'corner1', 'corner2', 'corner3',
  'footDrift', 'pose0', 'pose1', 'pose2', 'pose3', 'pose4', 'pose6', 'routeMark'
];
const assets = {};
for (const key of assetKeys) {
  const buf = fs.readFileSync(path.join(root, 'assets', key + '.webp'));
  assets[key] = 'data:image/webp;base64,' + buf.toString('base64');
}

let single = indexHtml
  .replace('<link rel="stylesheet" href="./styles.css">', '<style>\n' + css + '\n</style>')
  .replace('src="./assets/avatar.webp"', '')
  .replace('src="./assets/cover.webp"', '')
  .replace('src="./assets/footDrift.webp"', '')
  .replace('src="./assets/routeMark.webp"', '')
  .replace(
    '<script src="./src/data.js"></script>\n<script src="./src/checks.js"></script>\n<script src="./src/trip.js"></script>\n<script src="./src/app.js"></script>',
    '<script>\nwindow.PACKTUAL_ASSETS = ' + JSON.stringify(assets) + ';\n' +
      dataJs + '\n' + checksJs + '\n' + tripJs + '\n' + appJs + '\n</script>'
  );

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, single, 'utf8');
console.log('Built single-file preview:', outPath, '(' + fs.statSync(outPath).size + ' bytes)');
