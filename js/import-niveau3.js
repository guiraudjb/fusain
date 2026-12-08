// « Routage de niveau 3 d'un parc Comware » : fenêtre d'import des sauvegardes de configuration (plusieurs fichiers ou
// une archive ZIP du centre de configuration d'IMC), classement WAN / MAN / LAN déduit et corrigeable, alias, choix
// des pages. Toute la lecture se fait dans le navigateur, sans envoi.
import { h, bouton, champSelect, champCase, message, modale, ouvrirModale, fermerModale, idUnique } from './dom.js';
import { TAILLE_MAX_FICHIER, topologie } from './reseau.js';
import { lireAlias, ecrireAlias } from './routage.js';
import { lireConfigComware, analyserNiveau3, produirePagesNiveau3, topologieNiveau3, aireCourte, CONFIGS_MAX, ZONES } from './niveau3.js';
import { lireZip } from './zip.js';

const ACCEPTES = '.txt,.cfg,.conf,.log,.zip,text/plain,application/zip';
const RE_TEXTE = /\.(txt|cfg|conf|log|cfg\.txt)$|^[^.]+$/i;
const LIGNES_MAX = 300;
const plur = (n, un, plusieurs = `${un}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`;

// Fichiers choisis → [{ fichier, texte }] ; les archives ZIP sont ouvertes, leurs fichiers texte lus
export async function lireFichiersConfig(fichiers) {
    const lus = [];
    const ignores = [];
    for (const f of fichiers) {
        if (f.size > TAILLE_MAX_FICHIER * 4) { ignores.push(`${f.name} (plus de 120 Mo)`); continue; }
        const octets = new Uint8Array(await f.arrayBuffer());
        if (octets[0] === 0x50 && octets[1] === 0x4b) {
            const lire = await lireZip(octets, { tailleMax: TAILLE_MAX_FICHIER });
            for (const nom of lire.noms) {
                const court = nom.replace(/^.*\//, '');
                if (!RE_TEXTE.test(court) || court.startsWith('.')) { ignores.push(`${court} (dans ${f.name})`); continue; }
                const donnees = await lire(nom);
                if (donnees) lus.push({ fichier: court, texte: new TextDecoder().decode(donnees) });
            }
        } else {
            lus.push({ fichier: f.name, texte: new TextDecoder().decode(octets) });
        }
    }
    return { lus, ignores };
}

// ajouterPages(liste, { alias, reseau }) : fournie par l'application, une seule étape d'annulation
export function ouvrirImportNiveau3(ajouterPages, { alias = [] } = {}) {
    const etat = { configs: [], ignores: [], alias: ecrireAlias(alias), zones: new Map(), options: { ensemble: true, parVrf: true, parAire: true, jeu: 'illus', lanMax: 12, topologie: true } };
    const o = etat.options;
    const zone = h('div', { class: 'fusain-import-reseau' });
    let resultat = null;
    let attente = null;
    const plusTard = () => { clearTimeout(attente); attente = setTimeout(redessiner, 300); };

    const idFichier = idUnique('fichier');
    const entree = h('input', { class: 'fr-upload', type: 'file', id: idFichier, accept: ACCEPTES, multiple: true });
    entree.addEventListener('change', async () => {
        const choisis = [...entree.files];
        entree.value = '';
        if (!choisis.length) return;
        try {
            const { lus, ignores } = await lireFichiersConfig(choisis);
            for (const { fichier, texte } of lus) {
                if (!/^\s*(sysname|interface|ip route-static|ospf)\b/im.test(texte)) { ignores.push(`${fichier} (ce n'est pas une configuration Comware)`); continue; }
                if (etat.configs.length >= CONFIGS_MAX) { ignores.push(`${fichier} (au-delà de ${CONFIGS_MAX} configurations)`); continue; }
                const cfg = lireConfigComware(texte, fichier);
                // Même fichier rechargé : remplacé
                etat.configs = etat.configs.filter((c) => c.fichier !== fichier);
                etat.configs.push(cfg);
            }
            etat.ignores.push(...ignores);
        } catch (e) {
            message('Fichier illisible', e.message, 'error');
        }
        redessiner();
    });
    const idAlias = idUnique('alias');
    const zoneAlias = h('textarea', { class: 'fr-input fusain-import-routage__texte', id: idAlias, rows: 4, spellcheck: 'false', autocomplete: 'off', placeholder: '203.0.113.1 = PE opérateur MPLS\n10.10.10.0/24 = Postes du site Nord' });
    zoneAlias.value = etat.alias;
    zoneAlias.addEventListener('input', () => { etat.alias = zoneAlias.value; plusTard(); });

    const fixe = h('div', {},
        h('div', { class: 'fr-upload-group fr-mb-2w' },
            h('label', { class: 'fr-label', for: idFichier }, 'Configurations des équipements',
                h('span', { class: 'fr-hint-text' }, 'Sauvegardes du centre de configuration d\'IMC ou résultats de « display current-configuration » : plusieurs fichiers (.cfg, .txt…) ou une archive .zip. Vous pouvez en ajouter en plusieurs fois.')), entree),
        h('div', { class: 'fr-input-group' },
            h('label', { class: 'fr-label', for: idAlias }, 'Alias des voisins hors parc et des sous-réseaux (facultatif)',
                h('span', { class: 'fr-hint-text' }, 'Une ligne par alias : « 203.0.113.1 = PE opérateur MPLS », « 10.10.10.0/24 = Postes ». Gardés avec le document, comme pour le routage d\'un commutateur.')),
            zoneAlias));

    const creer = bouton('Créer les pages', { icone: 'add-line', variante: 'primary', taille: 'md', onclick: () => {
        if (!resultat) return;
        fermerModale(dialogue);
        const t = topologieNiveau3(resultat.an);
        const reseau = o.topologie ? { nom: `Niveau 3 (${plur(etat.configs.length, 'configuration')})`.slice(0, 100), ...topologie(t.equipements, t.liaisons) } : null;
        ajouterPages(resultat.pages.map((p) => ({ nom: p.nom, code: p.code, format: p.equipements > 14 ? 'A3' : 'A4', orientation: 'portrait' })), { alias: [...resultat.alias], reseau });
        message('Niveau 3 importé', `${plur(resultat.pages.length, 'page')} ajoutée${resultat.pages.length > 1 ? 's' : ''} pour ${plur(resultat.an.equipements.size, 'équipement')}. Chaque schéma reste modifiable.`, 'success', 6000);
    } });

    function redessiner() {
        clearTimeout(attente);
        resultat = null;
        const parties = [];
        const { alias: table, invalides: aliasInvalides } = lireAlias(etat.alias);
        if (etat.configs.length) {
            const regles = [...etat.zones].map(([nom, z]) => ({ motif: { test: (x) => x === nom }, zone: z, texte: nom }));
            const an = analyserNiveau3(etat.configs, { alias: table, zones: regles });
            const r = produirePagesNiveau3(an, { ...o, alias: table });
            resultat = { an, pages: r.pages, alias: table };
            const eqs = [...an.equipements.values()];
            const compte = (z) => eqs.filter((e) => e.zone === z).length;
            parties.push(
                h('h2', { class: 'fr-h6 fr-mb-1w fr-mt-2w' }, 'Équipements et classement'),
                h('p', { class: 'fr-text--sm fr-mb-1w' }, `${plur(eqs.length, 'équipement')} : ${compte('WAN')} WAN, ${compte('MAN')} MAN, ${compte('LAN')} LAN ; ${plur(an.liaisons.length, 'liaison de transit', 'liaisons de transit')}, ${plur(an.segments.length, 'segment partagé', 'segments partagés')}, ${plur(an.externes.size, 'voisin hors parc', 'voisins hors parc')}, ${plur(an.vrfs.length, 'table')} (VRF ou table globale), ${plur(an.aires.length, 'aire OSPF', 'aires OSPF')}. Corrigez la zone d'un équipement si la déduction ne convient pas.`),
                h('div', { class: 'fr-table fr-table--sm fr-mb-1w fusain-import-niveau3__table' }, h('table', {},
                    h('thead', {}, h('tr', {}, ['Équipement', 'Zone', 'Pourquoi', 'VRF', 'OSPF', 'Routes statiques'].map((t) => h('th', { scope: 'col' }, t)))),
                    h('tbody', {}, eqs.slice(0, LIGNES_MAX).map((e) => h('tr', {},
                        h('td', {}, e.nom),
                        h('td', {}, zoneSelect(e)),
                        h('td', { class: 'fr-text--xs' }, e.raisons.join(' ; ')),
                        h('td', { class: 'fr-text--xs' }, [...e.vrfs].filter(Boolean).join(', ') || '—'),
                        h('td', { class: 'fr-text--xs' }, [...new Set([...e.aires.keys()].map((k) => { const [v, a] = k.split('|'); return `${aireCourte(a)}${v ? ` (${v})` : ''}`; }))].join(', ') || '—'),
                        h('td', { class: 'fr-text--xs' }, String(e.cfg.routes.length))))))),
                eqs.length > LIGNES_MAX ? h('p', { class: 'fr-text--xs' }, `… et ${plur(eqs.length - LIGNES_MAX, 'autre équipement', 'autres équipements')} (classés automatiquement).`) : null,
                h('h2', { class: 'fr-h6 fr-mb-1w fr-mt-2w' }, 'Pages'),
                h('div', { class: 'fusain-import-reseau__colonnes' },
                    champCase('Vue d\'ensemble WAN, MAN, LAN', o.ensemble, (v) => { o.ensemble = v; redessiner(); }),
                    champCase('Une page par VRF', o.parVrf, (v) => { o.parVrf = v; redessiner(); }),
                    champCase('Une page par aire OSPF', o.parAire, (v) => { o.parAire = v; redessiner(); }),
                    champSelect('Icônes', [['illus', 'Illustrées (couleur)'], ['picto', 'Pictogrammes (noir et blanc)']], o.jeu, (v) => { o.jeu = v; redessiner(); }),
                    champSelect('Réseaux LAN listés par équipement', [8, 12, 20, 40].map((n) => [String(n), `${n} au plus`]), String(o.lanMax), (v) => { o.lanMax = Number(v); redessiner(); }),
                    champCase('Enregistrer le réseau de niveau 3 pour « Bout en bout »', o.topologie, (v) => { o.topologie = v; })),
                h('div', { class: 'fr-callout fr-py-2w fr-px-3w' },
                    h('p', { class: 'fr-text--sm fr-mb-1w' }, r.pages.length ? `${plur(r.pages.length, 'page')} : ${r.pages.slice(0, 10).map((p) => p.nom.replace(/^Niveau 3 — /, '')).join(', ')}${r.pages.length > 10 ? '…' : ''}.` : 'Aucune page choisie.'),
                    h('p', { class: 'fr-text--xs fr-mb-0' }, 'Trait épais : adjacence OSPF ; trait fin : liaison sans OSPF ; flèche : routes statiques vers un voisin ; pointillé : routes de secours (préférence plus élevée) ou statiques sans liaison directe.'),
                    [...an.alertes, ...r.alertes].map((t) => h('p', { class: 'fr-text--xs fr-mb-0' }, t))));
            const invalides = etat.configs.reduce((n, c) => n + c.bilan.invalides.length, 0);
            if (invalides) parties.push(h('p', { class: 'fr-text--xs fr-mb-0 fr-error-text' }, `${plur(invalides, 'route statique illisible', 'routes statiques illisibles')}, ignorée${invalides > 1 ? 's' : ''}.`));
        }
        if (etat.configs.length) parties.unshift(h('div', { class: 'fusain-actions fr-mb-1w' },
            h('p', { class: 'fr-text--sm fr-mb-0' }, `${plur(etat.configs.length, 'configuration lue', 'configurations lues')}.`),
            bouton('Tout retirer', { icone: 'delete-bin-line', onclick: () => { etat.configs = []; etat.ignores = []; etat.zones.clear(); redessiner(); } })));
        if (etat.ignores.length) parties.push(h('p', { class: 'fr-text--xs fr-mb-0' }, `Fichiers ignorés : ${etat.ignores.slice(0, 6).join(', ')}${etat.ignores.length > 6 ? '…' : ''}.`));
        if (aliasInvalides.length) parties.push(h('p', { class: 'fr-text--xs fr-mb-0 fr-error-text' }, `Alias illisibles, ignorés : ${aliasInvalides.slice(0, 5).map((x) => `ligne ${x.ligne}`).join(', ')}.`));
        creer.disabled = !resultat?.pages.length;
        zone.replaceChildren(...parties.filter(Boolean));
    }

    function zoneSelect(e) {
        const choix = h('select', { class: 'fr-select fr-select--sm', 'aria-label': `Zone de ${e.nom}` },
            ZONES.map((z) => h('option', { value: z, selected: z === e.zone }, z)));
        choix.addEventListener('change', () => { etat.zones.set(e.nom, choix.value); redessiner(); });
        return choix;
    }

    const dialogue = modale('fusain-modale-import-niveau3', 'Routage de niveau 3 d\'un parc Comware', h('div', {},
        h('p', { class: 'fr-text--sm' }, 'Les configurations des commutateurs et routeurs HPE Comware sont lues ensemble : VRF, interfaces et adresses, OSPF (aires, réseaux, redistribution), routes statiques, voisins BGP. Les liaisons de niveau 3 se déduisent des sous-réseaux partagés ; chaque équipement est classé WAN, MAN ou LAN d\'après les configurations (voisins hors parc, adresses publiques, eBGP, liaisons de transit, réseaux d\'extrémité, noms et descriptions).'),
        fixe, zone), [creer]);
    redessiner();
    ouvrirModale(dialogue);
}
