// Démarre un vrai PostgreSQL temporaire (s'il est installé), y charge supabase/01_schema.sql et 02_fonctions.sql,
// et permet d'appeler les fonctions comme le fera le site : avec le rôle « anon » (droits minimaux).
import { spawnSync, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function findBin() {
  const cands = [process.env.PG_BIN, ...(fs.existsSync('/usr/lib/postgresql') ? fs.readdirSync('/usr/lib/postgresql').map(v => `/usr/lib/postgresql/${v}/bin`) : []),
    '/opt/homebrew/opt/postgresql@16/bin', '/opt/homebrew/opt/postgresql@15/bin', '/usr/local/opt/postgresql@16/bin', '/Applications/Postgres.app/Contents/Versions/latest/bin'].filter(Boolean);
  return cands.find(d => fs.existsSync(path.join(d, 'initdb')) && fs.existsSync(path.join(d, 'psql')));
}
const PRELUDE = `do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$;
  create schema if not exists extensions;`;
// Appelle public.<fn>(args) comme PostgREST (arguments nommés, JSON en entrée / sortie). Réservé aux tests.
const SHIM = `create or replace function public.test_rpc(fn text, args jsonb) returns jsonb language plpgsql as $f$
declare p record; parts text[] := '{}'; i int; res jsonb; typ text;
begin
  select proargnames as n, proargtypes as t into p from pg_proc where proname = fn and pronamespace = 'public'::regnamespace limit 1;
  if p.n is null then execute format('select to_jsonb(public.%I())', fn) into res; return res; end if;
  for i in 1..array_length(p.n, 1) loop
    typ := format_type(p.t[i - 1], null);
    parts := parts || format('%I => %s::%s', p.n[i], case when typ = 'jsonb' then quote_nullable(args->p.n[i]) else quote_nullable(args->>p.n[i]) end, typ);
  end loop;
  execute format('select to_jsonb(public.%I(%s))', fn, array_to_string(parts, ', ')) into res;
  return res;
end $f$;
grant execute on function public.test_rpc(text, jsonb) to anon;`;

export function startPg() {
  const bin = findBin();
  if (!bin) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atdj-pg-')), data = path.join(dir, 'data'), port = 20000 + Math.floor(Math.random() * 30000);
  const asRoot = process.getuid && process.getuid() === 0;
  const wrap = (cmd, args) => asRoot ? ['runuser', ['-u', 'postgres', '--', path.join(bin, cmd), ...args]] : [path.join(bin, cmd), args];
  if (asRoot) fs.chmodSync(dir, 0o777);
  const run = (cmd, args) => { const [c, a] = wrap(cmd, args); execFileSync(c, a, { stdio: 'pipe' }); };
  run('initdb', ['-D', data, '-A', 'trust', '-U', 'postgres', '-E', 'UTF8', '--locale=C.UTF-8']);
  run('pg_ctl', ['-D', data, '-o', `-p ${port} -k ${dir} -c listen_addresses=''`, '-l', path.join(dir, 'log'), '-w', 'start']);
  const env = { ...process.env, PGHOST: dir, PGPORT: String(port), PGUSER: 'postgres', PGDATABASE: 'postgres' };
  const psql = (args, input) => spawnSync(path.join(bin, 'psql'), ['-q', '-At', '-v', 'ON_ERROR_STOP=1', ...args], { env, input, encoding: 'utf8' });
  const must = r => { if (r.status !== 0) throw new Error(r.stderr || 'psql a échoué'); return r.stdout.trim(); };
  must(psql(['-c', "create database atdj encoding 'UTF8' template template0 locale 'C.UTF-8'"])); env.PGDATABASE = 'atdj';
  must(psql([], PRELUDE)); must(psql(['-f', path.join(root, 'supabase/01_schema.sql')])); must(psql(['-f', path.join(root, 'supabase/02_fonctions.sql')])); must(psql([], SHIM));
  return {
    /** Exécute du SQL avec les droits du site (« anon ») et renvoie le texte du dernier résultat. */
    as: (role, sql) => { const r = psql(['-c', `set role ${role}; ${sql}`]); return { ok: r.status === 0, out: r.stdout.trim(), err: r.stderr.trim() }; },
    file: f => must(psql(['-f', path.join(root, f)])),
    admin: sql => must(psql(['-c', sql])),                       // droits complets (comme le SQL Editor)
    rpc: (fn, args) => { const r = psql(['-c', `set role anon; select public.test_rpc('${fn}', $j$${JSON.stringify(args ?? {})}$j$::jsonb)`]); if (r.status !== 0) throw new Error(r.stderr.trim()); return JSON.parse(r.stdout.trim().split('\n').pop()); },
    stop: () => { try { run('pg_ctl', ['-D', data, '-m', 'immediate', 'stop']); } catch { /* déjà arrêté */ } fs.rmSync(dir, { recursive: true, force: true }); },
  };
}
