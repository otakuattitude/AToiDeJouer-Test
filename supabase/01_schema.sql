-- À Toi de Jouer ! — schéma de la base (Supabase / PostgreSQL).
-- À coller dans « SQL Editor » puis « Run ». Peut être relancé sans danger (ne détruit rien).
-- Principe de sécurité : le navigateur n'a AUCUN droit direct sur les tables. Il n'appelle que les fonctions de 02_fonctions.sql,
-- qui vérifient les règles (places, mot de passe admin…). La clé publique du site ne permet donc rien d'autre.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists prive;                       -- fonctions internes, invisibles depuis le site

-- Texte « comparable » : minuscules, sans accents courants, sans espaces autour.
create or replace function prive.norm_txt(t text) returns text language sql immutable as
$$ select btrim(translate(lower(t), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿœ', 'aaaaaaceeeeiiiinooooouuuuyyo')) $$;

-- ───────── Membres ─────────
create table if not exists public.membres (
  nom     text primary key check (char_length(btrim(nom)) between 1 and 30),
  admin   boolean not null default false,
  cree_le timestamptz not null default now()
);
alter table public.membres add column if not exists nom_famille text;          -- identité réelle (jamais renvoyée au site)
alter table public.membres add column if not exists email text;
create unique index if not exists membres_email_unique on public.membres (lower(email)) where email is not null;
create unique index if not exists membres_nom_unique on public.membres (prive.norm_txt(nom));

create table if not exists public.membres_secrets (      -- mot de passe (haché) des admins et protection contre les essais répétés
  nom           text primary key references public.membres(nom) on delete cascade on update cascade,
  mdp_hash      text,
  echecs        int not null default 0,
  verrou_jusqua timestamptz
);

-- ───────── Catalogue ─────────
create table if not exists public.jeux (
  cle          text primary key,                         -- titre sans accents, en minuscules (même règle que le site)
  titre        text not null,
  quantite     numeric,
  proprietaire text,                                     -- colonne STOCK du Sheet : « Association » ou nom du prêteur
  statut       text not null default 'en stock' check (statut in ('en stock', 'en réparation', 'retiré')),
  ambiance     text, ambiance2 text, duree text, joueurs text, niveau text,
  mode         text, mode2 text, format text, format2 text,
  description  text, image text, video text, pdf text,
  memo         text,                                     -- points clés séparés par « ; »
  cree_le      timestamptz not null default now()
);
create table if not exists public.jeux_images (           -- photos ajoutées à la main (réduites par le navigateur) : séparées du catalogue pour le garder léger
  cle  text primary key references public.jeux(cle) on delete cascade on update cascade,
  data text not null check (data like 'data:image/%' and char_length(data) < 200000),
  maj  timestamptz not null default now()
);
create table if not exists public.notes (
  membre  text not null references public.membres(nom) on delete cascade on update cascade,
  jeu_cle text not null references public.jeux(cle) on delete cascade on update cascade,
  score   smallint not null check (score between 1 and 5),
  maj     timestamptz not null default now(),
  primary key (membre, jeu_cle)
);
create table if not exists public.souhaits (
  membre  text not null references public.membres(nom) on delete cascade on update cascade,
  jeu_cle text not null references public.jeux(cle) on delete cascade on update cascade,
  cree_le timestamptz not null default now(),
  primary key (membre, jeu_cle)
);
create table if not exists public.affiche (              -- bandeau « Les jeux du jour » : une seule ligne
  id        int primary key default 1 check (id = 1),
  actif     boolean not null default false,
  titre     text not null default 'Les jeux du jour !',
  soustitre text not null default '',
  jeux      jsonb not null default '[]'
);
insert into public.affiche (id) values (1) on conflict do nothing;

-- ───────── Vie du club ─────────
create table if not exists public.sessions (             -- les soirées passées restent ici (statistiques) mais ne sont plus servies au site
  id       bigint generated always as identity primary key,
  jour     date not null,
  titre    text not null,
  type     text not null default 'Soirée classique',
  lieu     text not null default '',
  debut    text not null default '19h',
  fin      text not null default '22h',
  capacite int not null default 24 check (capacite between 2 and 200),
  note     text not null default ''
);
create table if not exists public.inscriptions (
  session_id bigint not null references public.sessions(id) on delete cascade,
  membre     text not null references public.membres(nom) on delete cascade on update cascade,
  statut     text not null check (statut in ('in', 'maybe')),
  maj        timestamptz not null default clock_timestamp(),
  primary key (session_id, membre)
);
create table if not exists public.tables_jeu (
  id         bigint generated always as identity primary key,
  session_id bigint not null references public.sessions(id) on delete cascade,
  jeu_cle    text not null,
  jeu_titre  text not null,
  heure      text not null default '19h15',
  places     int not null check (places between 2 and 20),
  auteur     text not null references public.membres(nom) on delete cascade on update cascade,
  mode       text not null default 'explain' check (mode in ('explain', 'discover')),
  boite      boolean not null default false,
  note       text not null default ''
);
create table if not exists public.joueurs_table (        -- « joueur » = a une place, « attente » = liste d'attente (dans l'ordre d'arrivée)
  table_id bigint not null references public.tables_jeu(id) on delete cascade,
  membre   text not null references public.membres(nom) on delete cascade on update cascade,
  rang     text not null check (rang in ('joueur', 'attente')),
  cree_le  timestamptz not null default clock_timestamp(),
  primary key (table_id, membre)
);
create table if not exists public.expliqueurs (
  jeu_cle text not null,
  membre  text not null references public.membres(nom) on delete cascade on update cascade,
  primary key (jeu_cle, membre)
);
create table if not exists public.signalements (          -- un signalement traité reste en base (statistiques)
  id        bigint generated always as identity primary key,
  jeu_cle   text not null,
  jeu_titre text not null,
  membre    text not null references public.membres(nom) on delete cascade on update cascade,
  texte     text not null,
  cree_le   timestamptz not null default now(),
  traite    boolean not null default false
);

-- ───────── Verrouillage : aucun accès direct aux tables depuis le site ─────────
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on table public.%I from anon, authenticated', t.tablename);
  end loop;
end $$;
