#!/usr/bin/env python3
"""Transforme l'inventaire Excel (feuille « bibliothèque jeux », en-têtes ligne 3) en SQL d'import : supabase/03_jeux.sql.
Usage : python3 tools/inventaire-vers-sql.py INVENTAIRE_JEUX.xlsx > supabase/03_jeux.sql   (nécessite openpyxl)"""
import sys, unicodedata, re, openpyxl

def norm(t): return re.sub(r'[^A-Z0-9]', '', ''.join(c for c in unicodedata.normalize('NFD', str(t or '')) if unicodedata.category(c) not in ('Mn', 'So', 'Cf', 'Sk')).upper())
def cle(t): return ''.join(c for c in unicodedata.normalize('NFD', t) if unicodedata.category(c) != 'Mn').lower().strip()
def q(v): return 'null' if v in (None, '') else "'" + str(v).replace("'", "''") + "'"
def txt(v):
    if v is None: return ''
    if isinstance(v, float) and v.is_integer(): return str(int(v))
    return str(v).strip()

wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
ws = wb[next(n for n in wb.sheetnames if 'biblio' in n.lower())]
head = next(i for i, r in enumerate(ws.iter_rows(max_col=12, values_only=True), 1) if 'JEU' in [norm(c) for c in r])
cols = {norm(c): i for i, c in enumerate(next(ws.iter_rows(min_row=head, max_row=head, max_col=12, values_only=True))) if c}
get = lambda r, k: txt(r[cols[k]]) if k in cols else ''
seen, out, links = set(), [], []
for r in ws.iter_rows(min_row=head + 1, max_col=12, values_only=True):
    titre = get(r, 'JEU')
    if not titre or cle(titre) in seen: continue
    seen.add(cle(titre))
    qte = get(r, 'QUDISPONIBLES')
    out.append("(%s, %s, %s, %s, %s, %s, %s, 'en stock')" % (q(cle(titre)), q(titre), qte or 'null', q(get(r, 'STOCK')), q(get(r, 'DUREE')), q(get(r, 'JOUEURS')), q(get(r, 'NIVEAU'))))
    for typ, col in (('ambiance', 'AMBIANCE'), ('mode', 'MODE'), ('format', 'FORMAT')):
        if get(r, col): links.append("select prive.lier_categories(%s, '%s', %s, false);" % (q(cle(titre)), typ, q(get(r, col))))
print("-- Import du catalogue depuis l'inventaire Excel (%d jeux). Relançable : un jeu déjà présent n'est pas touché." % len(out))
print("insert into public.jeux (cle, titre, quantite, proprietaire, duree, joueurs, niveau, statut) values")
print(",\n".join(out))
print("on conflict (cle) do nothing;")
print("-- Ambiances, modes et formats : créés une seule fois dans la table des catégories, puis reliés à chaque jeu.")
print("\n".join(links))
