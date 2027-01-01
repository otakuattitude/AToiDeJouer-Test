// Assemble les fichiers apps-script/*.gs en UN seul fichier à coller dans l'éditeur Apps Script (à la place de Code.gs).
// Images.gs n'est pas inclus : il reste un fichier à part dans le projet Google. Lancer : npm run build:gs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps-script');
const ORDER = ['Config', 'Utils', 'Auth', 'Notes', 'Affiche', 'Club', 'Api'];
const out = '// Généré par « npm run build:gs » : ne pas modifier ici, modifier les fichiers de apps-script/.\n' +
  ORDER.map(f => `\n// ======== ${f}.gs ========\n` + fs.readFileSync(path.join(dir, f + '.gs'), 'utf8')).join('');
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist/Code.gs'), out);
console.log(`apps-script/dist/Code.gs écrit (${out.split('\n').length} lignes).`);
