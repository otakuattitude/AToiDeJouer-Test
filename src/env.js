// Quel script Google utiliser ? Choisi automatiquement selon l'adresse du site, pour que le MÊME code serve la prod et le test.
// Ces adresses ne sont pas des secrets (elles sont déjà publiques). Règle de sécurité : tout ce qui n'est pas la vraie prod utilise le TEST.
const PROD_URL = 'https://script.google.com/macros/s/AKfycbx3-Iq9L310yrrJdX65rqCWUruODZELxS8SQmlcSG0VXHxwGFgkArHCkbxqc07aGukY/exec';
const TEST_URL = 'https://script.google.com/macros/s/AKfycbwvnrmLVXUsxPU7iCtAPze_8dCvkqTYrwmwMD91QDGaxIO7sV02CPVNaPIxRSq358kU/exec';     // ← à remplacer une seule fois par l'URL « Application Web » du script de test

const PROD_HOST = 'otakuattitude.github.io', PROD_PATH = '/A-Toi-de-Jouer/';                 // adresse du vrai site (à changer si un nom de domaine est ajouté)
export const IS_PROD = location.hostname === PROD_HOST && location.pathname.startsWith(PROD_PATH);
export const API_URL = IS_PROD ? PROD_URL : TEST_URL;

// Base de données Supabase (adresse + clé publique : ce ne sont pas des secrets). Pour l'instant : TEST uniquement, la prod reste sur Google Sheet.
const SUPABASE_TEST = { url: 'https://xksyquojtmxunhnerxao.supabase.co', key: 'sb_publishable_ColR8kRXGjqyAQhoQJ66mw_12gG3HdK' };
const FORCED = IS_PROD ? '' : new URLSearchParams(location.search).get('backend');   // hors prod : ?backend=sheets ou ?backend=supabase pour comparer
export const BACKEND = FORCED === 'sheets' || FORCED === 'supabase' ? FORCED : IS_PROD ? 'sheets' : 'supabase';   // ← mettre 'sheets' à la place de 'supabase' pour que le test reparle au Google Sheet de test
export const SUPABASE = SUPABASE_TEST;
