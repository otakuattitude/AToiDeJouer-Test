// Fait tourner le VRAI code de apps-script/*.gs dans Node, avec un faux Google Sheet en mémoire.
// Les dates se comportent comme chez Google : « 2026-12-18 » devient une Date, sauf dans une colonne au format texte (@).
import fs from 'node:fs'; import vm from 'node:vm'; import crypto from 'node:crypto'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps-script');
const ORDER = ['Config', 'Utils', 'Auth', 'Notes', 'Affiche', 'Club', 'Api'];

const colIndex = s => s.toUpperCase().split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
class Sheet {
  constructor(name, rows = []) { this.name = name; this.data = rows.map(r => [...r]); this.fmt = {}; }
  conv(v, col) { return (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && this.fmt[col] !== '@') ? new Date(v + 'T00:00:00Z') : v; }
  width() { return Math.max(1, ...this.data.map(r => r.length)); }
  getDataRange() { const w = this.width(), rows = this.data.length ? this.data : [['']]; return { getValues: () => rows.map(r => Array.from({ length: w }, (_, i) => r[i] ?? '')) }; }
  appendRow(r) { this.data.push(r.map((v, i) => this.conv(v, i))); }
  deleteRow(n) { this.data.splice(n - 1, 1); }
  insertSheet() {}
  clear() { this.data = []; }
  getRange(a, b, c, d) {
    const self = this;
    if (typeof a === 'string') { const m = /^([A-Z]+):([A-Z]+)$/.exec(a); return { setNumberFormat(f) { self.fmt[colIndex(m[1])] = f; return this; } }; }
    const row = a, col = b, nr = c || 1, nc = d || 1;
    return {
      setValues(vals) { vals.forEach((r, i) => r.forEach((v, j) => { (self.data[row - 1 + i] = self.data[row - 1 + i] || [])[col - 1 + j] = self.conv(v, col - 1 + j); })); return this; },
      setValue(v) { (self.data[row - 1] = self.data[row - 1] || [])[col - 1] = self.conv(v, col - 1); return this; },
      setFontWeight() { return this; },
      getValues() { return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (self.data[row - 1 + i] || [])[col - 1 + j] ?? '')); },
    };
  }
}
export function createGas({ users = [], games = [], today = null } = {}) {
  const sheets = {};
  const add = (name, rows) => (sheets[name] = new Sheet(name, rows));
  add('users', [['prenom', 'admin', 'password'], ...users.map(u => [u.prenom, !!u.admin, u.password || ''])]);
  const head = ['🎲 JEU', '🎭 AMBIANCE', '⏱️ DURÉE', '👥 JOUEURS', '📈 NIVEAU', '⚔️ MODE', '📦 FORMAT'];
  add('jeux', [head, ...games.map(g => [g.JEU, g.AMBIANCE, g.DUREE, g.JOUEURS, g.NIVEAU, g.MODE, g.FORMAT])]);
  const book = { getSheetByName: n => sheets[n] || null, insertSheet: n => add(n, []) };
  const realDate = Date;
  const ctx = {
    console, Date,
    SpreadsheetApp: { openById: () => book, getUi: () => ({ createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }) },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    LockService: { getScriptLock: () => ({ tryLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, sleep() {},
      computeDigest: (alg, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d, tz, fmt) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(ORDER.map(f => fs.readFileSync(path.join(dir, f + '.gs'), 'utf8')).join('\n'), ctx);
  vm.runInContext('SPREADSHEET_ID = "faux-sheet-de-test";', ctx);
  if (today) vm.runInContext(`var _D = Date; Date = class extends _D { constructor(...a) { super(...(a.length ? a : ['${today}T12:00:00Z'])); } static now() { return new _D('${today}T12:00:00Z').getTime(); } };`, ctx);
  return {
    sheets,
    get: params => JSON.parse(ctx.doGet({ parameter: params }).s),
    post: body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).s),
  };
}
