-- À Toi de Jouer ! — règles métier (fonctions appelées par le site). À lancer APRÈS 01_schema.sql. Peut être relancé sans danger.
-- Toutes les fonctions publiques renvoient {"result": "success" | "denied" | "full" | …}, comme l'ancien script Google.

/* ═════════ Fonctions internes (schéma « prive », invisible depuis le site) ═════════ */

-- Nettoie un texte saisi : retire les caractères qui déclenchent des formules (= + - @), coupe à la longueur voulue.
create or replace function prive.propre(t text, n int default 100) returns text language sql immutable as
$$ select left(btrim(regexp_replace(coalesce(t, ''), '^[=+\-@\s]+', '')), n) $$;

-- Nom exact d'un membre (même écrit sans accents ou en minuscules), ou null s'il n'existe pas.
create or replace function prive.membre(p_nom text) returns text language sql stable security definer set search_path = public, prive as
$$ select nom from public.membres where prive.norm_txt(nom) = prive.norm_txt(p_nom) limit 1 $$;

-- Vérifie le mot de passe d'un membre. Retourne 'ok', 'denied' ou 'locked' (5 échecs = verrouillé 15 minutes).
create or replace function prive.verif_membre(p_nom text, p_mdp text) returns text language plpgsql security definer set search_path = public, prive, extensions, pg_temp as $$
declare m text; s public.membres_secrets%rowtype; ok boolean;
begin
  m := prive.membre(p_nom);
  if m is null then perform pg_sleep(0.4); return 'denied'; end if;
  select * into s from public.membres_secrets where nom = m for update;
  if not found or s.mdp_hash is null or coalesce(p_mdp, '') = '' then perform pg_sleep(0.4); return 'denied'; end if;
  if s.verrou_jusqua is not null and s.verrou_jusqua > now() then return 'locked'; end if;
  ok := (s.mdp_hash = extensions.crypt(p_mdp, s.mdp_hash));
  if ok then
    update public.membres_secrets set echecs = 0, verrou_jusqua = null where nom = m;
    return 'ok';
  end if;
  update public.membres_secrets set echecs = case when echecs + 1 >= 5 then 0 else echecs + 1 end,
    verrou_jusqua = case when echecs + 1 >= 5 then now() + interval '15 minutes' else verrou_jusqua end where nom = m;
  perform pg_sleep(0.4);
  return 'denied';
end $$;

-- Idem, mais exige en plus que le membre soit administrateur.
create or replace function prive.verif_admin(p_nom text, p_mdp text) returns text language plpgsql security definer set search_path = public, prive, pg_temp as $$
declare r text := prive.verif_membre(p_nom, p_mdp);
begin
  if r = 'ok' and not exists (select 1 from public.membres where nom = prive.membre(p_nom) and admin) then return 'denied'; end if;
  return r;
end $$;

-- Définit (ou remplace) le mot de passe d'un admin. À lancer UNIQUEMENT depuis le SQL Editor : le site n'y a pas accès.
create or replace function prive.definir_mdp_admin(p_nom text, p_mdp text) returns void language plpgsql security definer set search_path = public, prive, extensions, pg_temp as $$
declare m text;
begin
  m := prive.membre(p_nom);
  if m is null then raise exception 'Membre inconnu : %', p_nom; end if;
  if char_length(coalesce(p_mdp, '')) < 6 then raise exception 'Mot de passe trop court (6 caractères minimum)'; end if;
  update public.membres set admin = true where nom = m;
  insert into public.membres_secrets (nom, mdp_hash) values (m, extensions.crypt(p_mdp, extensions.gen_salt('bf', 10)))
    on conflict (nom) do update set mdp_hash = excluded.mdp_hash, echecs = 0, verrou_jusqua = null;
end $$;

-- Aujourd'hui à Coudoux (pour savoir si une soirée est passée).
create or replace function prive.aujourdhui() returns date language sql stable as $$ select (now() at time zone 'Europe/Paris')::date $$;

-- Inscrit le membre à la soirée s'il reste de la place (utilisé quand il rejoint ou crée une table).
create or replace function prive.assurer_presence(p_session bigint, p_membre text) returns void language plpgsql security definer set search_path = public, prive as $$
declare cap int; n int;
begin
  select capacite into cap from public.sessions where id = p_session;
  if cap is null then return; end if;
  if exists (select 1 from public.inscriptions where session_id = p_session and membre = p_membre and statut = 'in') then return; end if;
  select count(*) into n from public.inscriptions where session_id = p_session and statut = 'in';
  if n >= cap then return; end if;
  insert into public.inscriptions (session_id, membre, statut) values (p_session, p_membre, 'in')
    on conflict (session_id, membre) do update set statut = 'in', maj = clock_timestamp();
end $$;

-- Quand une place se libère, la première personne en attente la prend.
create or replace function prive.promouvoir(p_table bigint) returns void language plpgsql security definer set search_path = public, prive as $$
declare t public.tables_jeu%rowtype; w record;
begin
  select * into t from public.tables_jeu where id = p_table;
  if not found then return; end if;
  loop
    exit when (select count(*) from public.joueurs_table where table_id = p_table and rang = 'joueur') >= t.places;
    select * into w from public.joueurs_table where table_id = p_table and rang = 'attente' order by cree_le limit 1;
    exit when not found;
    update public.joueurs_table set rang = 'joueur' where table_id = p_table and membre = w.membre;
    perform prive.assurer_presence(t.session_id, w.membre);
  end loop;
end $$;

create or replace function prive.retirer_de_table(p_table bigint, p_membre text) returns void language plpgsql security definer set search_path = public, prive as $$
declare r text;
begin
  delete from public.joueurs_table where table_id = p_table and membre = p_membre returning rang into r;
  if r = 'joueur' then perform prive.promouvoir(p_table); end if;
end $$;

/* ═════════ Membres et mots de passe ═════════ */

-- Vérifications communes à la création et à la finalisation d'un profil.
create or replace function prive.controle_identite(p_prenom text, p_famille text, p_email text, p_mdp text) returns text language sql immutable as $$
  select case
    when prive.propre(p_prenom, 30) = '' or prive.propre(p_famille, 40) = '' then 'error'
    when lower(btrim(coalesce(p_email, ''))) !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or char_length(p_email) > 120 then 'invalid_email'
    when char_length(coalesce(p_mdp, '')) < 6 then 'tooshort'
    else 'ok' end $$;

-- Nom affiché libre : le prénom ; s'il existe déjà on ajoute l'initiale du nom, puis plus de lettres, puis un numéro.
create or replace function prive.nom_libre(p_prenom text, p_famille text) returns text language plpgsql stable security definer set search_path = public, prive as $$
declare base text := prive.propre(p_prenom, 24); fam text := prive.propre(p_famille, 40); n text := prive.propre(p_prenom, 24); k int;
begin
  if prive.membre(n) is null then return n; end if;
  k := 1;
  loop
    n := base || ' ' || initcap(left(fam, k));
    exit when prive.membre(n) is null or k >= char_length(fam);
    k := k + 1;
  end loop;
  k := 2;
  while prive.membre(n) is not null loop n := base || ' ' || initcap(left(fam, 1)) || k; k := k + 1; end loop;
  return n;
end $$;

create or replace function public.creer_membre(p_prenom text, p_nom text, p_email text, p_mdp text) returns jsonb language plpgsql security definer set search_path = public, prive, extensions, pg_temp as $$
declare c text := prive.controle_identite(p_prenom, p_nom, p_email, p_mdp); e text := lower(btrim(coalesce(p_email, ''))); n text;
begin
  if c <> 'ok' then return jsonb_build_object('result', c); end if;
  if exists (select 1 from public.membres where lower(email) = e) then return jsonb_build_object('result', 'email_used'); end if;
  n := prive.nom_libre(p_prenom, p_nom);         -- l'identifiant réel d'un membre est son e-mail ; le nom affiché reste distinct
  insert into public.membres (nom, admin, nom_famille, email) values (n, false, prive.propre(p_nom, 40), e);       -- toujours un membre simple, jamais admin
  insert into public.membres_secrets (nom, mdp_hash) values (n, extensions.crypt(p_mdp, extensions.gen_salt('bf', 10)));
  return jsonb_build_object('result', 'success', 'nom', n);
end $$;

-- Finaliser un profil déjà existant mais sans mot de passe (anciens profils) : possible une seule fois.
create or replace function public.reclamer_membre(p_prenom text, p_nom text, p_email text, p_mdp text) returns jsonb language plpgsql security definer set search_path = public, prive, extensions, pg_temp as $$
declare m text := prive.membre(p_prenom); c text := prive.controle_identite(p_prenom, p_nom, p_email, p_mdp); e text := lower(btrim(coalesce(p_email, '')));
begin
  if m is null then return jsonb_build_object('result', 'error'); end if;
  if exists (select 1 from public.membres_secrets where nom = m and mdp_hash is not null) then return jsonb_build_object('result', 'denied'); end if;
  if c <> 'ok' then return jsonb_build_object('result', c); end if;
  if exists (select 1 from public.membres where lower(email) = e and nom <> m) then return jsonb_build_object('result', 'email_used'); end if;
  update public.membres set nom_famille = prive.propre(p_nom, 40), email = e where nom = m;
  insert into public.membres_secrets (nom, mdp_hash) values (m, extensions.crypt(p_mdp, extensions.gen_salt('bf', 10)))
    on conflict (nom) do update set mdp_hash = excluded.mdp_hash, echecs = 0, verrou_jusqua = null;
  return jsonb_build_object('result', 'success');
end $$;

-- Connexion unique : « identifiant » = adresse e-mail (ou prénom affiché pour les profils sans e-mail). Renvoie le nom du profil et s'il est admin.
drop function if exists public.connexion(text, text);
create or replace function public.connexion(p_id text, p_mdp text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text; r text; a boolean;
begin
  if position('@' in coalesce(p_id, '')) > 0 then select nom into m from public.membres where lower(email) = lower(btrim(p_id));
  else m := prive.membre(p_id); end if;
  if m is null then perform pg_sleep(0.4); return jsonb_build_object('result', 'denied'); end if;
  if not exists (select 1 from public.membres_secrets where nom = m and mdp_hash is not null) then
    return jsonb_build_object('result', 'claim', 'nom', m);                    -- ancien profil : à finaliser (nom, e-mail, mot de passe)
  end if;
  r := prive.verif_membre(m, p_mdp);
  select admin into a from public.membres where nom = m;
  return case r when 'ok' then jsonb_build_object('result', 'success', 'nom', m, 'admin', a)
                when 'locked' then jsonb_build_object('result', 'locked') else jsonb_build_object('result', 'denied') end;
end $$;

create or replace function public.changer_mdp(p_nom text, p_ancien text, p_nouveau text) returns jsonb language plpgsql security definer set search_path = public, prive, extensions, pg_temp as $$
declare r text := prive.verif_membre(p_nom, p_ancien);
begin
  if r = 'locked' then return jsonb_build_object('result', 'locked'); end if;
  if r <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if char_length(coalesce(p_nouveau, '')) < 6 then return jsonb_build_object('result', 'tooshort'); end if;
  update public.membres_secrets set mdp_hash = extensions.crypt(p_nouveau, extensions.gen_salt('bf', 10)), echecs = 0, verrou_jusqua = null
    where nom = prive.membre(p_nom);
  return jsonb_build_object('result', 'success');
end $$;

/* ═════════ Catalogue : lecture, notes, souhaits, bandeau ═════════ */

-- Tout le catalogue en un seul appel, dans la même forme que l'ancien script Google.
create or replace function public.catalogue_lire() returns jsonb language sql stable security definer set search_path = public, prive as $$
select jsonb_build_object(
  'users',     coalesce((select jsonb_agg(jsonb_build_object('prenom', m.nom, 'admin', m.admin, 'protege', s.mdp_hash is not null) order by m.nom)
                  from public.membres m left join public.membres_secrets s on s.nom = m.nom), '[]'),
  'jeux',      coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                  'JEU', titre, 'AMBIANCE', ambiance, 'AMBIANCE2', ambiance2, 'DUREE', duree, 'JOUEURS', joueurs, 'NIVEAU', niveau,
                  'MODE', mode, 'MODE2', mode2, 'FORMAT', format, 'FORMAT2', format2, 'IMAGE', image, 'DESCRIPTION', description,
                  'VIDEO', video, 'PDF', pdf, 'MEMO', memo, 'PROPRIETAIRE', proprietaire, 'QUANTITE', quantite::text, 'STATUT', statut)) order by titre) from public.jeux), '[]'),
  'notes',     coalesce((select jsonb_agg(jsonb_build_object('username', n.membre, 'gameTitle', j.titre, 'score', n.score)) from public.notes n join public.jeux j on j.cle = n.jeu_cle), '[]'),
  'souhaits',  coalesce((select jsonb_agg(jsonb_build_object('username', s.membre, 'gameTitle', j.titre)) from public.souhaits s join public.jeux j on j.cle = s.jeu_cle), '[]'),
  'affiche',   (select jsonb_build_object('actif', actif, 'titre', titre, 'soustitre', soustitre, 'jeux', jeux) from public.affiche where id = 1)
) $$;

create or replace function public.noter(p_membre text, p_jeu text, p_score int) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre);
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  if p_score is null or p_score < 0 or p_score > 5 or not exists (select 1 from public.jeux where cle = p_jeu) then return jsonb_build_object('result', 'error'); end if;
  if p_score = 0 then delete from public.notes where membre = m and jeu_cle = p_jeu;
  else insert into public.notes (membre, jeu_cle, score) values (m, p_jeu, p_score) on conflict (membre, jeu_cle) do update set score = excluded.score, maj = now();
  end if;
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.souhaiter(p_membre text, p_jeu text, p_actif boolean) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre);
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  if not exists (select 1 from public.jeux where cle = p_jeu) then return jsonb_build_object('result', 'error'); end if;
  if p_actif then insert into public.souhaits (membre, jeu_cle) values (m, p_jeu) on conflict do nothing;
  else delete from public.souhaits where membre = m and jeu_cle = p_jeu; end if;
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.publier_affiche(p_nom text, p_mdp text, p_actif boolean, p_titre text, p_soustitre text, p_jeux jsonb) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare j jsonb;
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('title', prive.propre(e->>'title', 120), 'msg', prive.propre(e->>'msg', 80))), '[]') into j
    from (select e from jsonb_array_elements(case when jsonb_typeof(p_jeux) = 'array' then p_jeux else '[]'::jsonb end) with ordinality as x(e, i)
          where prive.propre(e->>'title', 120) <> '' order by i limit 4) s;
  if coalesce(p_actif, false) and jsonb_array_length(j) = 0 then return jsonb_build_object('result', 'empty'); end if;
  update public.affiche set actif = coalesce(p_actif, false), titre = coalesce(nullif(prive.propre(p_titre, 60), ''), 'Les jeux du jour !'),
    soustitre = prive.propre(p_soustitre, 60), jeux = j where id = 1;
  return jsonb_build_object('result', 'success');
end $$;

/* ═════════ Vie du club : lecture ═════════ */

create or replace function public.club_lire() returns jsonb language sql stable security definer set search_path = public, prive as $$
with s as (select * from public.sessions where jour >= prive.aujourdhui())
select jsonb_build_object(
  'sessions', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'date', to_char(s.jour, 'YYYY-MM-DD'), 'title', s.titre, 'type', s.type, 'lieu', s.lieu, 'h1', s.debut, 'h2', s.fin, 'cap', s.capacite, 'note', s.note,
      'attendees', coalesce((select jsonb_agg(i.membre order by i.maj) from public.inscriptions i where i.session_id = s.id and i.statut = 'in'), '[]'),
      'maybe',     coalesce((select jsonb_agg(i.membre order by i.maj) from public.inscriptions i where i.session_id = s.id and i.statut = 'maybe'), '[]')
    ) order by s.jour, s.id) from s), '[]'),
  'tables', coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'sid', t.session_id, 'gameKey', t.jeu_cle, 'gameTitle', t.jeu_titre, 'heure', t.heure, 'total', t.places, 'who', t.auteur,
      'mode', t.mode, 'box', t.boite, 'note', t.note,
      'players', coalesce((select jsonb_agg(p.membre order by p.cree_le) from public.joueurs_table p where p.table_id = t.id and p.rang = 'joueur'), '[]'),
      'wait',    coalesce((select jsonb_agg(p.membre order by p.cree_le) from public.joueurs_table p where p.table_id = t.id and p.rang = 'attente'), '[]')
    ) order by t.id) from public.tables_jeu t join s on s.id = t.session_id), '[]'),
  'explainers', coalesce((select jsonb_object_agg(jeu_cle, noms) from (select jeu_cle, jsonb_agg(membre order by membre) as noms from public.expliqueurs group by jeu_cle) x), '{}'),
  'reports', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'gameKey', jeu_cle, 'gameTitle', jeu_titre, 'who', membre, 'txt', texte) order by id)
                       from public.signalements where not traite), '[]')
) $$;

/* ═════════ Vie du club : actions des membres ═════════ */

create or replace function public.club_inscription(p_membre text, p_session bigint, p_statut text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre); s public.sessions%rowtype; n int; t bigint;
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  select * into s from public.sessions where id = p_session for update;               -- verrou : deux personnes ne prennent pas la dernière place
  if not found or p_statut not in ('in', 'out', 'maybe') then return jsonb_build_object('result', 'error'); end if;
  if p_statut = 'in' then
    if exists (select 1 from public.inscriptions where session_id = p_session and membre = m and statut = 'in') then return jsonb_build_object('result', 'success'); end if;
    select count(*) into n from public.inscriptions where session_id = p_session and statut = 'in';
    if n >= s.capacite then return jsonb_build_object('result', 'full'); end if;
  end if;
  if p_statut = 'out' then
    delete from public.inscriptions where session_id = p_session and membre = m;
    for t in select id from public.tables_jeu where session_id = p_session loop perform prive.retirer_de_table(t, m); end loop;
  else
    insert into public.inscriptions (session_id, membre, statut) values (p_session, m, p_statut)
      on conflict (session_id, membre) do update set statut = excluded.statut, maj = clock_timestamp()
      where public.inscriptions.statut <> excluded.statut;
  end if;
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.club_creer_table(p_membre text, p_session bigint, p_jeu_cle text, p_jeu_titre text, p_heure text, p_places int, p_mode text, p_boite boolean, p_note text)
returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre); nid bigint; titre text := prive.propre(p_jeu_titre, 120);
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  perform 1 from public.sessions s0 where s0.id = p_session for update;
  if not found or titre = '' then return jsonb_build_object('result', 'error'); end if;
  insert into public.tables_jeu (session_id, jeu_cle, jeu_titre, heure, places, auteur, mode, boite, note)
    values (p_session, prive.norm_txt(coalesce(nullif(p_jeu_cle, ''), titre)), titre, coalesce(nullif(prive.propre(p_heure, 10), ''), '19h15'),
            greatest(2, least(20, coalesce(p_places, 4))), m, case when p_mode = 'discover' then 'discover' else 'explain' end, coalesce(p_boite, false), prive.propre(p_note, 120))
    returning tables_jeu.id into nid;
  perform prive.assurer_presence(p_session, m);
  insert into public.joueurs_table (table_id, membre, rang) values (nid, m, 'joueur');
  return jsonb_build_object('result', 'success', 'id', nid);
end $$;

create or replace function public.club_rejoindre_table(p_membre text, p_table bigint) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre); t public.tables_jeu%rowtype;
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  select * into t from public.tables_jeu where id = p_table for update;
  if not found then return jsonb_build_object('result', 'error'); end if;
  if exists (select 1 from public.joueurs_table where table_id = p_table and membre = m and rang = 'joueur') then return jsonb_build_object('result', 'success'); end if;
  if (select count(*) from public.joueurs_table where table_id = p_table and rang = 'joueur') >= t.places then return jsonb_build_object('result', 'full'); end if;
  insert into public.joueurs_table (table_id, membre, rang) values (p_table, m, 'joueur') on conflict (table_id, membre) do update set rang = 'joueur';
  perform prive.assurer_presence(t.session_id, m);
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.club_quitter_table(p_membre text, p_table bigint) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre);
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  perform 1 from public.tables_jeu where id = p_table for update;
  if not found then return jsonb_build_object('result', 'error'); end if;
  perform prive.retirer_de_table(p_table, m);
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.club_attente_table(p_membre text, p_table bigint) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre); r text;
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  perform 1 from public.tables_jeu where id = p_table for update;
  if not found then return jsonb_build_object('result', 'error'); end if;
  select rang into r from public.joueurs_table where table_id = p_table and membre = m;
  if r = 'joueur' then return jsonb_build_object('result', 'error'); end if;
  if r = 'attente' then delete from public.joueurs_table where table_id = p_table and membre = m;
  else insert into public.joueurs_table (table_id, membre, rang) values (p_table, m, 'attente'); end if;
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.club_expliqueur(p_membre text, p_jeu text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre); k text := prive.norm_txt(p_jeu);
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  if k = '' then return jsonb_build_object('result', 'error'); end if;
  if exists (select 1 from public.expliqueurs where jeu_cle = k and membre = m) then delete from public.expliqueurs where jeu_cle = k and membre = m;
  else insert into public.expliqueurs (jeu_cle, membre) values (k, m); end if;
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.club_signaler(p_membre text, p_jeu_cle text, p_jeu_titre text, p_texte text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare m text := prive.membre(p_membre); titre text := prive.propre(p_jeu_titre, 120);
begin
  if m is null then return jsonb_build_object('result', 'unknown_user'); end if;
  if titre = '' then return jsonb_build_object('result', 'error'); end if;
  insert into public.signalements (jeu_cle, jeu_titre, membre, texte)
    values (prive.norm_txt(coalesce(nullif(p_jeu_cle, ''), titre)), titre, m, coalesce(nullif(prive.propre(p_texte, 200), ''), 'Pièce manquante ou abîmée.'));
  return jsonb_build_object('result', 'success');
end $$;

/* ═════════ Vie du club : actions réservées aux admins (mot de passe vérifié ici) ═════════ */

create or replace function public.club_creer_session(p_nom text, p_mdp text, p_jour text, p_titre text, p_type text, p_lieu text, p_debut text, p_fin text, p_capacite int, p_note text)
returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare nid bigint;
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if p_jour is null or p_jour !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('result', 'error', 'error', 'date'); end if;
  insert into public.sessions (jour, titre, type, lieu, debut, fin, capacite, note)
    values (p_jour::date, coalesce(nullif(prive.propre(p_titre, 80), ''), 'Soirée jeux'), prive.propre(p_type, 40), prive.propre(p_lieu, 100), prive.propre(p_debut, 10), prive.propre(p_fin, 10),
            greatest(2, least(200, coalesce(p_capacite, 24))), prive.propre(p_note, 200)) returning sessions.id into nid;
  return jsonb_build_object('result', 'success', 'id', nid);
exception when invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('result', 'error', 'error', 'date');
end $$;

create or replace function public.club_modifier_session(p_nom text, p_mdp text, p_id bigint, p_jour text, p_titre text, p_type text, p_lieu text, p_debut text, p_fin text, p_capacite int, p_note text)
returns jsonb language plpgsql security definer set search_path = public, prive as $$
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if p_jour is null or p_jour !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('result', 'error', 'error', 'date'); end if;
  update public.sessions set jour = p_jour::date, titre = coalesce(nullif(prive.propre(p_titre, 80), ''), titre), type = prive.propre(p_type, 40), lieu = prive.propre(p_lieu, 100),
    debut = prive.propre(p_debut, 10), fin = prive.propre(p_fin, 10), capacite = greatest(2, least(200, coalesce(p_capacite, capacite))), note = prive.propre(p_note, 200) where id = p_id;
  if not found then return jsonb_build_object('result', 'error'); end if;
  return jsonb_build_object('result', 'success');
exception when invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('result', 'error', 'error', 'date');
end $$;

create or replace function public.club_supprimer_session(p_nom text, p_mdp text, p_id bigint) returns jsonb language plpgsql security definer set search_path = public, prive as $$
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  delete from public.sessions where id = p_id;                       -- supprime aussi les inscriptions, tables et joueurs de la soirée
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.club_traiter_signalement(p_nom text, p_mdp text, p_id bigint) returns jsonb language plpgsql security definer set search_path = public, prive as $$
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  update public.signalements set traite = true where id = p_id;
  if not found then return jsonb_build_object('result', 'error'); end if;
  return jsonb_build_object('result', 'success');
end $$;

/* ═════════ Catalogue : gestion des jeux (admins) ═════════ */

create or replace function prive.url_ou_vide(t text) returns text language sql immutable as
$$ select case when btrim(coalesce(t, '')) ~* '^https?://\S+$' then left(btrim(t), 500) else '' end $$;

-- Crée un jeu (p_cle null) ou modifie le jeu p_cle. Champs de p_jeu : titre, quantite, proprietaire, ambiance, duree, joueurs, niveau, mode, format, description, image, video, pdf, memo.
create or replace function public.jeu_enregistrer(p_nom text, p_mdp text, p_cle text, p_jeu jsonb) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare titre text := prive.propre(p_jeu->>'titre', 120); nk text; old text := nullif(p_cle, ''); q numeric;
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if titre = '' then return jsonb_build_object('result', 'error'); end if;
  nk := prive.norm_txt(titre);
  q := case when coalesce(p_jeu->>'quantite', '') ~ '^\d+([.,]\d+)?$' then replace(p_jeu->>'quantite', ',', '.')::numeric else 1 end;
  if old is null then
    if exists (select 1 from public.jeux where cle = nk) then return jsonb_build_object('result', 'exists'); end if;
    insert into public.jeux (cle, titre) values (nk, titre);
    old := nk;
  else
    if not exists (select 1 from public.jeux where cle = old) then return jsonb_build_object('result', 'error'); end if;
    if nk <> old then
      if exists (select 1 from public.jeux where cle = nk) then return jsonb_build_object('result', 'exists'); end if;
      update public.jeux set cle = nk where cle = old;                       -- notes, souhaits et photo suivent automatiquement
      update public.expliqueurs set jeu_cle = nk where jeu_cle = old;
      update public.signalements set jeu_cle = nk where jeu_cle = old;
      update public.tables_jeu set jeu_cle = nk where jeu_cle = old;
      old := nk;
    end if;
  end if;
  update public.jeux set titre = titre_new.t, quantite = q, proprietaire = prive.propre(p_jeu->>'proprietaire', 60),
    ambiance = prive.propre(p_jeu->>'ambiance', 120), duree = prive.propre(p_jeu->>'duree', 40), joueurs = prive.propre(p_jeu->>'joueurs', 20),
    niveau = prive.propre(p_jeu->>'niveau', 40), mode = prive.propre(p_jeu->>'mode', 80), format = prive.propre(p_jeu->>'format', 80),
    ambiance2 = null, mode2 = null, format2 = null,
    description = prive.propre(p_jeu->>'description', 1500), image = prive.url_ou_vide(p_jeu->>'image'), video = prive.url_ou_vide(p_jeu->>'video'),
    pdf = prive.url_ou_vide(p_jeu->>'pdf'), memo = prive.propre(p_jeu->>'memo', 800)
  from (select titre as t) titre_new where cle = old;
  return jsonb_build_object('result', 'success', 'cle', old);
end $$;

create or replace function public.jeu_supprimer(p_nom text, p_mdp text, p_cle text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  delete from public.jeux where cle = p_cle;                                 -- supprime aussi notes, souhaits et photo de ce jeu
  return jsonb_build_object('result', 'success');
end $$;

-- Photo d'un jeu (image déjà réduite par le navigateur). p_data null = retirer la photo.
create or replace function public.jeu_image(p_nom text, p_mdp text, p_cle text, p_data text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if not exists (select 1 from public.jeux where cle = p_cle) then return jsonb_build_object('result', 'error'); end if;
  if p_data is null then delete from public.jeux_images where cle = p_cle; return jsonb_build_object('result', 'success'); end if;
  if p_data !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or char_length(p_data) >= 200000 then return jsonb_build_object('result', 'error'); end if;
  insert into public.jeux_images (cle, data) values (p_cle, p_data) on conflict (cle) do update set data = excluded.data, maj = now();
  return jsonb_build_object('result', 'success');
end $$;

create or replace function public.images_lire() returns jsonb language sql stable security definer set search_path = public as
$$ select coalesce(jsonb_object_agg(cle, data), '{}') from public.jeux_images $$;

-- Reprise depuis l'ancien Google Sheet (les données sont lues par le navigateur de l'admin). Ne supprime rien ; un jeu déjà présent est complété.
create or replace function public.importer_sheet(p_nom text, p_mdp text, p_jeux jsonb, p_membres jsonb, p_notes jsonb, p_souhaits jsonb) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare j jsonb; n_j int := 0; n_m int := 0; n_n int := 0; n_s int := 0; t text; k text; cnt int;
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  for j in select * from jsonb_array_elements(case when jsonb_typeof(p_jeux) = 'array' then p_jeux else '[]'::jsonb end) loop
    t := prive.propre(j->>'titre', 120); continue when t = '';
    insert into public.jeux (cle, titre, quantite, proprietaire, ambiance, duree, joueurs, niveau, mode, format, description, image, video, pdf, memo)
    values (prive.norm_txt(t), t, case when coalesce(j->>'quantite', '') ~ '^\d+([.,]\d+)?$' then replace(j->>'quantite', ',', '.')::numeric end,
      nullif(prive.propre(j->>'proprietaire', 60), ''), nullif(prive.propre(j->>'ambiance', 120), ''), nullif(prive.propre(j->>'duree', 40), ''), nullif(prive.propre(j->>'joueurs', 20), ''),
      nullif(prive.propre(j->>'niveau', 40), ''), nullif(prive.propre(j->>'mode', 80), ''), nullif(prive.propre(j->>'format', 80), ''), nullif(prive.propre(j->>'description', 1500), ''),
      nullif(prive.url_ou_vide(j->>'image'), ''), nullif(prive.url_ou_vide(j->>'video'), ''), nullif(prive.url_ou_vide(j->>'pdf'), ''), nullif(prive.propre(j->>'memo', 800), ''))
    on conflict (cle) do update set
      quantite = coalesce(public.jeux.quantite, excluded.quantite), proprietaire = coalesce(public.jeux.proprietaire, excluded.proprietaire),
      ambiance = coalesce(public.jeux.ambiance, excluded.ambiance), duree = coalesce(public.jeux.duree, excluded.duree), joueurs = coalesce(public.jeux.joueurs, excluded.joueurs),
      niveau = coalesce(public.jeux.niveau, excluded.niveau), mode = coalesce(public.jeux.mode, excluded.mode), format = coalesce(public.jeux.format, excluded.format),
      description = coalesce(public.jeux.description, excluded.description), image = coalesce(public.jeux.image, excluded.image), video = coalesce(public.jeux.video, excluded.video),
      pdf = coalesce(public.jeux.pdf, excluded.pdf), memo = coalesce(public.jeux.memo, excluded.memo);
    n_j := n_j + 1;
  end loop;
  for t in select value from jsonb_array_elements_text(case when jsonb_typeof(p_membres) = 'array' then p_membres else '[]'::jsonb end) loop   -- anciens profils : sans mot de passe, à finaliser à la première connexion
    t := prive.propre(t, 30);
    if t <> '' and prive.membre(t) is null then insert into public.membres (nom) values (t); n_m := n_m + 1; end if;
  end loop;
  for j in select * from jsonb_array_elements(case when jsonb_typeof(p_notes) = 'array' then p_notes else '[]'::jsonb end) loop
    continue when coalesce(j->>'score', '') !~ '^[1-5]$';
    insert into public.notes (membre, jeu_cle, score) select prive.membre(j->>'username'), prive.norm_txt(j->>'gameTitle'), (j->>'score')::smallint
      where prive.membre(j->>'username') is not null and exists (select 1 from public.jeux where cle = prive.norm_txt(j->>'gameTitle')) on conflict do nothing;
    get diagnostics cnt = row_count; n_n := n_n + cnt;
  end loop;
  for j in select * from jsonb_array_elements(case when jsonb_typeof(p_souhaits) = 'array' then p_souhaits else '[]'::jsonb end) loop
    insert into public.souhaits (membre, jeu_cle) select prive.membre(j->>'username'), prive.norm_txt(j->>'gameTitle')
      where prive.membre(j->>'username') is not null and exists (select 1 from public.jeux where cle = prive.norm_txt(j->>'gameTitle')) on conflict do nothing;
    get diagnostics cnt = row_count; n_s := n_s + cnt;
  end loop;
  return jsonb_build_object('result', 'success', 'jeux', n_j, 'membres', n_m, 'notes', n_n, 'souhaits', n_s);
end $$;

/* ═════════ Gestion des membres (admins) ═════════ */

create or replace function public.membres_lire(p_nom text, p_mdp text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  return jsonb_build_object('result', 'success', 'membres', coalesce((
    select jsonb_agg(jsonb_build_object('nom', m.nom, 'famille', m.nom_famille, 'email', m.email, 'admin', m.admin, 'protege', s.mdp_hash is not null,
      'cree', to_char(m.cree_le at time zone 'Europe/Paris', 'DD/MM/YYYY')) order by lower(m.nom))
    from public.membres m left join public.membres_secrets s on s.nom = m.nom), '[]'));
end $$;

-- Un admin ajoute un profil (sans mot de passe : la personne le choisira en se connectant la première fois avec son e-mail), simple ou admin.
create or replace function public.membre_ajouter(p_nom text, p_mdp text, p_prenom text, p_famille text, p_email text, p_admin boolean) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare c text := prive.controle_identite(p_prenom, p_famille, p_email, 'xxxxxx'); e text := lower(btrim(coalesce(p_email, ''))); n text;
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if c <> 'ok' then return jsonb_build_object('result', c); end if;
  if exists (select 1 from public.membres where lower(email) = e) then return jsonb_build_object('result', 'email_used'); end if;
  n := prive.nom_libre(p_prenom, p_famille);
  insert into public.membres (nom, admin, nom_famille, email) values (n, coalesce(p_admin, false), prive.propre(p_famille, 40), e);
  return jsonb_build_object('result', 'success', 'nom', n);
end $$;

-- Nommer ou retirer un administrateur. On ne peut pas modifier ses propres droits (il reste donc toujours au moins un admin).
create or replace function public.membre_droits(p_nom text, p_mdp text, p_cible text, p_admin boolean) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare c text := prive.membre(p_cible);
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if c is null then return jsonb_build_object('result', 'error'); end if;
  if c = prive.membre(p_nom) then return jsonb_build_object('result', 'self'); end if;
  update public.membres set admin = coalesce(p_admin, false) where nom = c;
  return jsonb_build_object('result', 'success');
end $$;

-- Supprime un membre et ses données (notes, souhaits, inscriptions, places aux tables, et les tables qu'il a lancées). Un admin ne peut pas se supprimer lui-même.
create or replace function public.membre_supprimer(p_nom text, p_mdp text, p_cible text) returns jsonb language plpgsql security definer set search_path = public, prive as $$
declare c text := prive.membre(p_cible);
begin
  if prive.verif_admin(p_nom, p_mdp) <> 'ok' then return jsonb_build_object('result', 'denied'); end if;
  if c is null then return jsonb_build_object('result', 'error'); end if;
  if c = prive.membre(p_nom) then return jsonb_build_object('result', 'self'); end if;
  delete from public.membres where nom = c;
  return jsonb_build_object('result', 'success');
end $$;

-- Ancienne version, remplacée par connexion() / creer_membre() à 4 paramètres.
drop function if exists public.connexion_admin(text, text);
drop function if exists public.creer_membre(text);

/* ═════════ Droits : le site (rôle « anon ») ne peut appeler que la liste ci-dessous ═════════ */
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace in ('public'::regnamespace, 'prive'::regnamespace) and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function
  public.creer_membre(text, text, text, text), public.reclamer_membre(text, text, text, text), public.connexion(text, text), public.changer_mdp(text, text, text),
  public.catalogue_lire(), public.images_lire(), public.jeu_enregistrer(text, text, text, jsonb), public.jeu_supprimer(text, text, text),
  public.jeu_image(text, text, text, text), public.membres_lire(text, text), public.membre_ajouter(text, text, text, text, text, boolean), public.membre_droits(text, text, text, boolean), public.membre_supprimer(text, text, text), public.importer_sheet(text, text, jsonb, jsonb, jsonb, jsonb), public.noter(text, text, int), public.souhaiter(text, text, boolean),
  public.publier_affiche(text, text, boolean, text, text, jsonb),
  public.club_lire(), public.club_inscription(text, bigint, text),
  public.club_creer_table(text, bigint, text, text, text, int, text, boolean, text),
  public.club_rejoindre_table(text, bigint), public.club_quitter_table(text, bigint), public.club_attente_table(text, bigint),
  public.club_expliqueur(text, text), public.club_signaler(text, text, text, text),
  public.club_creer_session(text, text, text, text, text, text, text, text, int, text),
  public.club_modifier_session(text, text, bigint, text, text, text, text, text, text, int, text),
  public.club_supprimer_session(text, text, bigint), public.club_traiter_signalement(text, text, bigint)
to anon, authenticated;
