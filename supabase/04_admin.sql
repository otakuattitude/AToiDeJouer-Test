-- Crée le premier admin (à modifier puis lancer UNE fois dans le SQL Editor). Remplace le prénom, l'e-mail et le mot de passe par les tiens.
-- Ce mot de passe n'apparaît nulle part ailleurs : il est enregistré « haché » dans la base. Tu pourras le changer depuis le site (Admin > Sécurité).
insert into public.membres (nom, admin) values ('David', true) on conflict (nom) do nothing;
update public.membres set email = lower('ton.email@exemple.fr'), nom_famille = 'TonNom' where nom = 'David';
select prive.definir_mdp_admin('David', 'CHOISIS-UN-MOT-DE-PASSE');
