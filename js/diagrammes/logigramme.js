// Logigramme : analyse du code Mermaid en modèle, réécriture, édition visuelle
import { h, bouton, champTexte, champSelect, champCase, message } from '../dom.js';
import { choisirIcone } from '../icones.js';
import { nuancier, nuancierTrait, echapper, desechapper, sansGuillemets, separerPreambule, plan, marquer, lireInit, ecrireInit, ligneAccessible, blocPlacement } from './commun.js';

// [nom, ouvrant, fermant, libellé] — les ouvrants les plus longs sont testés en premier
const FORMES = [
    ['double-cercle', '(((', ')))', 'Double cercle'],
    ['stade', '([', '])', 'Début / fin (arrondi complet)'],
    ['sous-programme', '[[', ']]', 'Sous-processus'],
    ['cylindre', '[(', ')]', 'Base de données'],
    ['cercle', '((', '))', 'Cercle'],
    ['hexagone', '{{', '}}', 'Hexagone (préparation)'],
    ['parallelogramme', '[/', '/]', 'Entrée / sortie'],
    ['parallelogramme-inverse', '[\\', '\\]', 'Entrée / sortie (inversé)'],
    ['trapeze', '[/', '\\]', 'Trapèze'],
    ['trapeze-inverse', '[\\', '/]', 'Trapèze inversé'],
    ['rectangle', '[', ']', 'Rectangle (étape)'],
    ['arrondi', '(', ')', 'Rectangle arrondi'],
    ['losange', '{', '}', 'Losange (décision)'],
    ['drapeau', '>', ']', 'Étiquette'],
];
const OUVRANTS = [...new Set(FORMES.map((f) => f[1]))].sort((a, b) => b.length - a.length);
const SENS = [['TD', 'De haut en bas'], ['LR', 'De gauche à droite'], ['BT', 'De bas en haut'], ['RL', 'De droite à gauche']];
const TRAITS = [['plein', 'Plein'], ['pointille', 'Pointillé'], ['epais', 'Épais'], ['invisible', 'Invisible']];
const FLECHES = [['fin', 'Flèche'], ['aucune', 'Sans flèche'], ['double', 'Double flèche'], ['rond', 'Extrémité ronde'], ['croix', 'Extrémité en croix']];
const ESPACEMENTS = [['', 'Normal'], ['compact', 'Resserré'], ['aere', 'Aéré']];
const VALEURS_ESPACEMENT = { compact: 30, aere: 90 };
const TRACES = [['', 'Courbes'], ['linear', 'Droits'], ['step', 'En escalier']];
const MOTS_BRUTS = ['classDef', 'class', 'linkStyle'];
const RESERVES = new Set(['end', 'subgraph', 'flow', 'global', 'direction', 'style', 'click', 'graph', 'flowchart', ...MOTS_BRUTS]);

// Flux d'agents (agentflow-beta) : même écriture que le logigramme, avec une nature par étape (« @{ shape: … } »),
// des conteneurs « flow id["Agent"] … end » ou « global … end », et trois sortes de liens seulement
const NATURES_AGENT = [['', 'Aucune (forme seule)'], ['task', 'Tâche d\'un agent'], ['tool', 'Outil appelé'], ['input', 'Donnée d\'entrée'],
    ['decision', 'Décision'], ['refdoc', 'Document consulté'], ['action', 'Action (envoi, écriture)'], ['rect', 'Rectangle simple']];
const LIENS_AGENT = [['enchainement', 'Enchaînement (flèche)'], ['consultation', 'Consultation (pointillé)'], ['echec', 'Chemin d\'échec (croix)']];
const RE_NATURE = /^@\{\s*shape:\s*([a-z]+)\s*\}/;

// Style d'un lien (« linkStyle ») : couleur, épaisseur et animation se règlent dans le panneau, le reste est gardé
const EPAISSEURS = [['', 'Par défaut'], ['1px', 'Fine (1 px)'], ['2px', 'Moyenne (2 px)'], ['2.5px', '2,5 px'], ['3px', 'Épaisse (3 px)'], ['3.5px', '3,5 px'], ['5px', 'Très épaisse (5 px)']];
const ANIMATIONS = [['', 'Aucune'], ['lente', 'Flux animé lent'], ['rapide', 'Flux animé rapide']];
const DUREES_ANIMATION = { lente: '20s', rapide: '8s' };
const PROPRIETES_ANIMATION = ['stroke-dasharray', 'stroke-dashoffset', 'animation'];
const RE_ID = /^[\p{L}\p{N}_]+/u;
// Mermaid ferme un lien pointillé à texte par « .- », « .-> » ou « -.- » (le tiret initial est facultatif)
const RE_LIEN_TEXTE = /^([<ox])?(--|==|-\.)\s+("[^"]*"|.+?)\s+(-{2,}|={2,}|-?\.+-)([>ox])?(?=\s|$|[\p{L}\p{N}_])/u;
// Identifiant de lien (« A e1@--> B »), qui porte ensuite des propriétés (« e1@{ animation: fast } »)
const RE_ID_LIEN = /^([\p{L}\p{N}_]+)@(?=[<ox]?[-=~.])/u;
const RE_PROPRIETES = /^([\p{L}\p{N}_]+)@\{([^{}]*)\}$/u; // espaces retirés après lecture (« \s*(…*?)\s* » : coût cubique)
const ANIMATIONS_MERMAID = { fast: 'rapide', slow: 'lente' };
const RE_LIEN = /^([<ox])?(-{2,}|={2,}|-\.+-|~{3,})([>ox])?/;

const RE_ICONE = /^@\{ icon: "((?:dsfr|illus|picto):[a-z0-9-]+)", label: "([^"]*)", pos: "b" \}/;

class Inconnu extends Error {}

// ---------- Analyse ----------

function lireEnonce(texte, modele, groupe) {
    let pos = 0;
    const blancs = () => { while (pos < texte.length && /\s/.test(texte[pos])) pos += 1; };

    const lireNoeud = () => {
        blancs();
        const m = texte.slice(pos).match(RE_ID);
        if (!m || RESERVES.has(m[0])) throw new Inconnu('identifiant attendu');
        const id = m[0];
        pos += id.length;
        let noeud = modele.noeuds.find((n) => n.id === id);
        if (!noeud) { noeud = { id, texte: null, forme: 'rectangle', groupe: null, classe: null }; modele.noeuds.push(noeud); }
        if (groupe && !noeud.groupe) noeud.groupe = groupe;

        const ouvrant = OUVRANTS.find((o) => texte.startsWith(o, pos));
        if (ouvrant) {
            const candidates = FORMES.filter((f) => f[1] === ouvrant);
            let j = pos + ouvrant.length;
            while (texte[j] === ' ') j += 1;
            let libelle;
            let apres;
            if (texte[j] === '"') {
                const fin = texte.indexOf('"', j + 1);
                if (fin < 0) throw new Inconnu('guillemet non fermé');
                libelle = texte.slice(j + 1, fin);
                apres = fin + 1;
                while (texte[apres] === ' ') apres += 1;
            } else {
                apres = Math.min(...candidates.map((f) => texte.indexOf(f[2], j)).filter((x) => x >= 0));
                if (!Number.isFinite(apres)) throw new Inconnu('forme non fermée');
                libelle = texte.slice(j, apres).trim();
            }
            const forme = candidates.find((f) => texte.startsWith(f[2], apres));
            if (!forme) throw new Inconnu('forme non fermée');
            if (/^`[\s\S]*`$/.test(libelle.trim())) throw new Inconnu('texte au format Markdown');
            noeud.texte = desechapper(libelle);
            noeud.forme = forme[0];
            pos = apres + forme[2].length;
            if (modele.agents && texte.startsWith('@{', pos)) {
                const nature = texte.slice(pos).match(RE_NATURE);
                if (!nature || !NATURES_AGENT.some(([n]) => n && n === nature[1])) throw new Inconnu('nature d\'étape inconnue');
                noeud.nature = nature[1];
                pos += nature[0].length;
            }
        } else if (texte.startsWith('@{', pos)) {
            // Seule forme étendue gérée : l'étape représentée par une icône embarquée, telle que FUSAIN l'écrit
            const icone = texte.slice(pos).match(RE_ICONE);
            if (!icone) throw new Inconnu('syntaxe de forme étendue');
            noeud.icone = icone[1];
            noeud.texte = desechapper(icone[2]).replace(/#92;/g, '\\');
            pos += icone[0].length;
        }
        const classe = texte.slice(pos).match(/^:::([\w-]+)/);
        if (classe) { noeud.classe = classe[1]; pos += classe[0].length; }
        return id;
    };

    const lireGroupe = () => {
        const ids = [lireNoeud()];
        blancs();
        while (texte[pos] === '&') { pos += 1; ids.push(lireNoeud()); blancs(); }
        return ids;
    };

    const lireLien = () => {
        blancs();
        const idLien = texte.slice(pos).match(RE_ID_LIEN);
        if (idLien) pos += idLien[0].length;
        const reste = texte.slice(pos);
        let m = reste.match(RE_LIEN_TEXTE);
        let lien;
        if (m) {
            const corps = m[4];
            lien = { debut: m[1] || '', fin: m[5] || '', texte: desechapper(sansGuillemets(m[3])).replace(/#124;/g, '|'),
                trait: m[2] === '==' ? 'epais' : m[2] === '-.' ? 'pointille' : 'plein',
                longueur: m[2] === '-.' ? (corps.match(/\./g) || []).length : corps.length - (m[5] ? 1 : 2) };
        } else {
            m = reste.match(RE_LIEN);
            if (!m) throw new Inconnu('lien attendu');
            const corps = m[2];
            const trait = corps[0] === '=' ? 'epais' : corps[0] === '~' ? 'invisible' : corps.includes('.') ? 'pointille' : 'plein';
            const longueur = trait === 'pointille' ? corps.length - 2 : trait === 'invisible' ? 1 : corps.length - (m[3] ? 1 : 2);
            if (longueur < 1) throw new Inconnu('lien incomplet');
            lien = { debut: m[1] || '', fin: m[3] || '', texte: '', trait, longueur };
        }
        pos += m[0].length;
        blancs();
        if (texte[pos] === '|') {
            const fin = texte.indexOf('|', pos + 1);
            if (fin < 0) throw new Inconnu('libellé de lien non fermé');
            lien.texte = desechapper(sansGuillemets(texte.slice(pos + 1, fin))).replace(/#124;/g, '|');
            pos = fin + 1;
        }
        if (/^`[\s\S]*`$/.test(lien.texte.trim())) throw new Inconnu('texte au format Markdown');
        lien.longueur = Math.max(1, Math.min(lien.longueur, 6));
        if (idLien) lien.id = idLien[1];
        return lien;
    };

    let sources = lireGroupe();
    blancs();
    while (pos < texte.length) {
        const lien = lireLien();
        const cibles = lireGroupe();
        if (lien.id && (sources.length > 1 || cibles.length > 1 || modele.liens.some((x) => x.id === lien.id))) throw new Inconnu('identifiant de lien en double');
        for (const de of sources) for (const vers of cibles) modele.liens.push({ ...lien, de, vers });
        sources = cibles;
        blancs();
    }
}

export function analyser(code) {
    const { preambule, corps } = separerPreambule(code);
    // Le logigramme en couloirs (swimlane-beta de Mermaid) a la même écriture : chaque groupe y est un couloir
    const entete = (corps[0] || '').trim().match(/^(flowchart|graph|swimlane-beta|agentflow-beta)(?:\s+(TB|TD|BT|LR|RL))?\s*;?$/);
    if (!entete) throw new Error('La première ligne doit être « flowchart » suivi du sens (TD, LR…).');
    const modele = { preambule, couloirs: entete[1] === 'swimlane-beta', agents: entete[1] === 'agentflow-beta', sens: entete[2] === 'TB' ? 'TD' : entete[2] || 'TD', noeuds: [], liens: [], groupes: [], styles: {}, brut: [] };
    // « linkStyle 2 … » désigne un lien par son rang : le style est rattaché au lien, et son rang recalculé à l'écriture
    const stylesLiens = [];
    const pile = [];
    // « id@{ … } » : propriétés d'un lien (rattachées après lecture de tous les liens) ou forme étendue d'un nœud
    const proprietes = [];

    // Un libellé entre guillemets peut s'étendre sur plusieurs lignes : l'énoncé est relu d'un seul tenant
    const lignes = [];
    corps.slice(1).forEach((ligneBrute, n) => {
        const precedente = lignes[lignes.length - 1];
        if (precedente?.ouverte) { precedente.texte += `\n${ligneBrute.trim()}`; precedente.ouverte = (precedente.texte.match(/"/g) || []).length % 2 === 1; return; }
        lignes.push({ texte: ligneBrute, n, ouverte: (ligneBrute.match(/"/g) || []).length % 2 === 1 && !ligneBrute.trim().startsWith('%%') });
    });

    lignes.forEach(({ texte: ligneBrute, n }) => {
        const ligne = ligneBrute.trim().replace(/;$/, '').trim();
        if (!ligne) return;
        const mot = ligne.match(/^[A-Za-z]+/)?.[0] || '';
        const groupe = pile[pile.length - 1] || null;
        try {
            if (ligne.startsWith('%%')) { modele.brut.push(ligne); return; }
            if (modele.agents && (mot === 'flow' || mot === 'global') && (ligne.length === mot.length || /[\s[]/.test(ligne[mot.length]))) {
                // « flow id["Nom de l'agent"] » ou « global » : un conteneur, fermé par « end »
                const reste = ligne.slice(mot.length).trim();
                let id;
                let titre;
                if (mot === 'global') {
                    if (reste) throw new Inconnu('« global » ne porte pas de nom');
                    id = nouvelId(modele, 'global');
                    titre = '';
                } else {
                    const m = reste.match(/^([\p{L}\p{N}_]+)\s*(?:\[(.*)\])?$/u);
                    if (!m) throw new Inconnu('flux invalide');
                    id = m[1];
                    titre = m[2] === undefined ? m[1] : desechapper(sansGuillemets(m[2]));
                }
                if (modele.groupes.some((g) => g.id === id)) throw new Inconnu('flux en double');
                modele.groupes.push({ id, titre, parent: groupe, sens: null, global: mot === 'global' });
                pile.push(id);
                return;
            }
            if (mot === 'subgraph' && !modele.agents) {
                const reste = ligne.slice(8).trim();
                const m = reste.match(/^([\p{L}\p{N}_]+)\s*\[(.*)\]$/u);
                let id;
                let titre;
                if (m) { id = m[1]; titre = desechapper(sansGuillemets(m[2])); }
                else if (RE_ID.test(reste) && reste.match(RE_ID)[0] === reste) { id = reste; titre = reste; }
                else { titre = desechapper(sansGuillemets(reste)); id = nouvelId(modele, 'groupe'); }
                if (!titre || modele.groupes.some((g) => g.id === id)) throw new Inconnu('groupe invalide');
                modele.groupes.push({ id, titre, parent: groupe, sens: null });
                pile.push(id);
                return;
            }
            if (ligne === 'end') { if (!pile.length) throw new Inconnu('« end » sans groupe'); pile.pop(); return; }
            if (mot === 'direction') {
                const m = ligne.match(/^direction\s+(TB|TD|BT|LR|RL)$/);
                if (!m || !groupe) throw new Inconnu('direction');
                modele.groupes.find((g) => g.id === groupe).sens = m[1] === 'TB' ? 'TD' : m[1];
                return;
            }
            if (mot === 'style') {
                const m = ligne.match(/^style\s+([\p{L}\p{N}_]+)\s+(.+)$/u);
                if (!m) throw new Inconnu('style');
                const proprietes = {};
                // Une virgule ne sépare deux propriétés que si un « nom: » la suit (« font-family:Marianne,arial » reste entier)
                for (const paire of m[2].split(/,(?=\s*[\w-]+\s*:)/)) {
                    const i = paire.indexOf(':');
                    if (i > 0) proprietes[paire.slice(0, i).trim()] = paire.slice(i + 1).trim();
                }
                modele.styles[m[1]] = proprietes;
                return;
            }
            if (mot === 'click') return; // les interactions sont neutralisées (§7.2)
            if (ligneAccessible(ligne)) { modele.brut.push(ligne); return; }
            const ls = ligne.match(/^linkStyle\s+(\d+(?:\s*,\s*\d+)*)\s+(.+?);?$/);
            if (ls) { for (const rang of ls[1].split(',')) stylesLiens.push([Number(rang), ls[2]]); return; }
            if (MOTS_BRUTS.includes(mot) && /\s/.test(ligne[mot.length] || '')) { modele.brut.push(ligne); return; }
            const props = ligne.match(RE_PROPRIETES);
            if (props) props[2] = props[2].trim();
            if (props && !/^\s*(shape|icon|img)\s*:/.test(props[2])) { proprietes.push({ id: props[1], valeur: props[2], ligne, groupe, n }); return; }
            lireEnonce(ligne, modele, groupe);
        } catch (e) {
            if (e instanceof Inconnu) throw new Error(`Ligne ${n + 2 + preambule.length} : cette écriture n'est pas gérée par l'édition visuelle (${e.message}).`);
            throw e;
        }
    });
    if (pile.length) throw new Error('Un groupe n\'est pas fermé par « end ».');
    for (const p of proprietes) {
        const lien = modele.liens.find((l) => l.id === p.id);
        if (lien) { lien.proprietes = p.valeur; continue; }
        // Propriétés de lien restées sans lien (« e3@{ animation: fast } » après suppression du lien e3) : Mermaid
        // en fait une boîte « e3 ». La ligne est gardée telle quelle pour ne pas bloquer l'édition du reste.
        if (!/(^|,)\s*(shape|icon|img|label|pos|h|w|form|constraint)\s*:/.test(p.valeur)) { modele.brut.push(p.ligne); continue; }
        try { lireEnonce(p.ligne, modele, p.groupe); } catch (e) {
            if (e instanceof Inconnu) throw new Error(`Ligne ${p.n + 2 + preambule.length} : cette écriture n'est pas gérée par l'édition visuelle (${e.message}).`);
            throw e;
        }
    }
    // Un rang sans lien ferait échouer le rendu : il est abandonné
    for (const [rang, style] of stylesLiens) if (modele.liens[rang]) modele.liens[rang] = { ...modele.liens[rang], style };

    // Un lien peut viser un groupe : ce n'est alors pas un nœud
    const idsGroupes = new Set(modele.groupes.map((g) => g.id));
    modele.noeuds = modele.noeuds.filter((n) => !(idsGroupes.has(n.id) && n.texte === null));
    return modele;
}

// ---------- Écriture ----------

function ecrireNoeud(n) {
    // Étape représentée par une icône : le texte passe dessous. La barre oblique inverse s'écrit par son code.
    if (n.icone) return `${n.id}@{ icon: "${n.icone}", label: "${echapper(n.texte ?? n.id).replace(/\\/g, '#92;')}", pos: "b" }${n.classe ? `:::${n.classe}` : ''}`;
    const forme = FORMES.find((f) => f[0] === n.forme) || FORMES.find((f) => f[0] === 'rectangle');
    const corps = n.texte === null && n.forme === 'rectangle' && !n.nature ? '' : `${forme[1]}"${echapper(n.texte ?? n.id)}"${forme[2]}`;
    return n.id + corps + (n.nature ? `@{ shape: ${n.nature} }` : '') + (n.classe ? `:::${n.classe}` : '');
}

function ecrireLien(l) {
    const n = Math.max(1, l.longueur || 1);
    let corps;
    if (l.trait === 'invisible') corps = '~~~';
    else if (l.trait === 'pointille') corps = `-${'.'.repeat(n)}-`;
    else corps = (l.trait === 'epais' ? '=' : '-').repeat(n + (l.fin ? 1 : 2));
    const fleche = l.trait === 'invisible' ? '~~~' : `${l.debut}${corps}${l.fin}`;
    // La barre verticale délimite le texte d'un lien : dans le texte, elle s'écrit par son code
    const texte = l.texte ? `|"${echapper(l.texte).replace(/\|/g, '#124;')}"|` : '';
    return `${l.de} ${l.id ? `${l.id}@` : ''}${fleche}${texte} ${l.vers}`;
}

export function ecrire(modele) {
    const entete = modele.agents ? 'agentflow-beta' : modele.couloirs ? 'swimlane-beta' : 'flowchart';
    // Le flux d'agents n'admet que TB et LR
    const sens = modele.agents ? (['LR', 'RL'].includes(modele.sens) ? 'LR' : 'TB') : modele.sens;
    const lignes = [...modele.preambule, `${entete} ${sens}`];
    const marge = (p) => '    '.repeat(p);
    const ecrireGroupe = (idParent, p) => {
        for (const n of modele.noeuds.filter((x) => x.groupe === idParent)) lignes.push(marge(p) + ecrireNoeud(n));
        for (const g of modele.groupes.filter((x) => x.parent === idParent)) {
            if (modele.agents) lignes.push(g.global ? `${marge(p)}global` : `${marge(p)}flow ${g.id}["${echapper(g.titre)}"]`);
            else lignes.push(`${marge(p)}subgraph ${g.id} ["${echapper(g.titre)}"]`);
            if (g.sens) lignes.push(`${marge(p + 1)}direction ${g.sens}`);
            ecrireGroupe(g.id, p + 1);
            lignes.push(`${marge(p)}end`);
        }
    };
    ecrireGroupe(null, 1);
    for (const l of modele.liens) lignes.push(marge(1) + ecrireLien(l));
    for (const l of modele.liens) if (l.id && l.proprietes) lignes.push(`${marge(1)}${l.id}@{ ${l.proprietes.replace(/[{}\n]/g, ' ').trim()} }`);
    modele.liens.forEach((l, i) => { if (l.style) lignes.push(`${marge(1)}linkStyle ${i} ${String(l.style).replace(/[\n;]/g, ' ').trim()}`); });
    for (const [id, proprietes] of Object.entries(modele.styles)) {
        const paires = Object.entries(proprietes).map(([k, v]) => `${k}:${v}`);
        if (paires.length) lignes.push(`${marge(1)}style ${id} ${paires.join(',')}`);
    }
    for (const b of modele.brut) lignes.push(marge(1) + b);
    return lignes.join('\n') + '\n';
}

// ---------- Opérations sur le modèle ----------

function nouvelId(modele, prefixe) {
    const pris = new Set([...modele.noeuds.map((n) => n.id), ...modele.groupes.map((g) => g.id)]);
    let i = 1;
    while (pris.has(`${prefixe}${i}`)) i += 1;
    return `${prefixe}${i}`;
}

function ajouterNoeud(modele, groupe = null, texte = 'Nouvelle étape') {
    const noeud = { id: nouvelId(modele, 'n'), texte, forme: 'rectangle', groupe, classe: null };
    modele.noeuds.push(noeud);
    return noeud;
}

function nouveauLien(de, vers) {
    return { de, vers, debut: '', fin: '>', texte: '', trait: 'plein', longueur: 1 };
}

// ---------- Placement à la souris ----------
// Mermaid range les étapes en rangs successifs dans le sens de lecture, et dans un rang à peu près dans l'ordre où elles
// sont écrites. « A à droite de B » se traduit donc selon le sens : en LR, A passe après B (lien invisible « B ~~~ A ») ;
// en TD, A se met à côté de B, dans le même rang (mêmes prédécesseurs par liens invisibles, écrit juste après B).
// Les anciens liens invisibles de A sont retirés à chaque placement ; les liens visibles ne sont jamais touchés.
const RANGS = {
    LR: { droite: 'apres', gauche: 'avant', dessus: 'cote-avant', dessous: 'cote-apres' },
    RL: { gauche: 'apres', droite: 'avant', dessus: 'cote-avant', dessous: 'cote-apres' },
    TD: { dessous: 'apres', dessus: 'avant', gauche: 'cote-avant', droite: 'cote-apres' },
    BT: { dessus: 'apres', dessous: 'avant', gauche: 'cote-avant', droite: 'cote-apres' },
};
const lienInvisible = (de, vers) => ({ de, vers, debut: '', fin: '', texte: '', trait: 'invisible', longueur: 1 });

export const placable = (cle, modele) => !modele?.agents && (cle.startsWith('n:') || cle.startsWith('g:'));
export const groupeDe = (modele, cle) => (cle.startsWith('g:') ? modele.groupes.find((g) => g.id === cle.slice(2))?.parent : modele.noeuds.find((n) => n.id === cle.slice(2))?.groupe) || null;

function descendantsGroupe(modele, id) {
    const descendants = new Set([id]);
    for (let ajout = true; ajout;) {
        ajout = false;
        for (const x of modele.groupes) if (x.parent && descendants.has(x.parent) && !descendants.has(x.id)) { descendants.add(x.id); ajout = true; }
    }
    return descendants;
}

// cible : clé d'une étape ou d'un groupe, ou null (lâché dans le vide : sortir du groupe) ;
// cote : gauche | droite | dessus | dessous | dans
export function placer(modele, cle, cible, cote) {
    if (!placable(cle, modele)) return;
    const estGroupe = cle.startsWith('g:');
    const id = cle.slice(2);
    const a = estGroupe ? modele.groupes.find((g) => g.id === id) : modele.noeuds.find((n) => n.id === id);
    if (!a) return;
    const champ = estGroupe ? 'parent' : 'groupe';
    // Ranger A dans le groupe g (null : hors de tout groupe), jamais un groupe dans lui-même ou un de ses sous-groupes
    const ranger = (g) => { if (!(estGroupe && g && descendantsGroupe(modele, id).has(g))) a[champ] = g || null; };
    if (!cible) { ranger(modele.groupes.find((g) => g.id === a[champ])?.parent ?? null); return; }
    const idB = cible.slice(2);
    if (idB === id || !placable(cible, modele)) return;
    const bGroupe = cible.startsWith('g:');
    const b = bGroupe ? modele.groupes.find((g) => g.id === idB) : modele.noeuds.find((n) => n.id === idB);
    if (!b) return;
    if (cote === 'dans') { if (bGroupe) ranger(idB); return; }

    // À côté de B : A rejoint le groupe de B
    ranger(bGroupe ? b.parent : b.groupe);
    const groupeCommun = modele.groupes.find((g) => g.id === (bGroupe ? b.parent : b.groupe));
    const sens = (groupeCommun?.sens || modele.sens || 'TD').replace('TB', 'TD');
    const geste = (RANGS[sens] || RANGS.TD)[cote];
    if (!geste) return;
    modele.liens = modele.liens.filter((l) => !(l.trait === 'invisible' && (l.de === id || l.vers === id)));
    const existe = (de, vers) => modele.liens.some((l) => l.de === de && l.vers === vers);
    if (geste === 'apres') { if (!existe(idB, id)) modele.liens.push(lienInvisible(idB, id)); return; }
    if (geste === 'avant') { if (!existe(id, idB)) modele.liens.push(lienInvisible(id, idB)); return; }
    // Même rang que B : mêmes prédécesseurs, puis écrit juste avant ou juste après B
    // Le lien invisible est écrit juste avant ou juste après le lien vers B : Mermaid ordonne un rang d'après l'ordre des liens
    const predecesseurs = [...new Set(modele.liens.filter((l) => l.vers === idB && l.de !== id).map((l) => l.de))];
    for (const p of predecesseurs) {
        if (existe(p, id)) continue;
        const rang = modele.liens.findIndex((l) => l.de === p && l.vers === idB);
        modele.liens.splice(geste === 'cote-apres' ? rang + 1 : rang, 0, lienInvisible(p, id));
    }
    const liste = estGroupe ? modele.groupes : modele.noeuds;
    if (estGroupe !== bGroupe) return;
    liste.splice(liste.indexOf(a), 1);
    liste.splice(liste.indexOf(b) + (geste === 'cote-apres' ? 1 : 0), 0, a);
}

function supprimerNoeud(modele, id) {
    modele.noeuds = modele.noeuds.filter((n) => n.id !== id);
    modele.liens = modele.liens.filter((l) => l.de !== id && l.vers !== id);
    delete modele.styles[id];
}

function supprimerGroupe(modele, id) {
    const g = modele.groupes.find((x) => x.id === id);
    if (!g) return;
    // Le contenu remonte dans le groupe parent : supprimer un groupe ne détruit pas ses étapes
    for (const n of modele.noeuds) if (n.groupe === id) n.groupe = g.parent;
    for (const x of modele.groupes) if (x.parent === id) x.parent = g.parent;
    modele.groupes = modele.groupes.filter((x) => x.id !== id);
    modele.liens = modele.liens.filter((l) => l.de !== id && l.vers !== id);
    delete modele.styles[id];
}

function typeFleche(l) {
    if (l.debut === '<' && l.fin === '>') return 'double';
    if (l.fin === 'o') return 'rond';
    if (l.fin === 'x') return 'croix';
    return l.fin === '>' ? 'fin' : 'aucune';
}

function appliquerFleche(l, type) {
    l.debut = type === 'double' ? '<' : '';
    l.fin = { fin: '>', double: '>', rond: 'o', croix: 'x', aucune: '' }[type];
}

function sorteLienAgent(l) {
    if (l.trait === 'pointille') return 'consultation';
    return l.fin === 'x' ? 'echec' : 'enchainement';
}

function appliquerSorteAgent(l, sorte) {
    l.debut = '';
    l.longueur = 1;
    if (sorte === 'consultation') { l.trait = 'pointille'; l.fin = ''; } else { l.trait = 'plein'; l.fin = sorte === 'echec' ? 'x' : '>'; }
}

// « stroke:#000091,stroke-width:3px » ↔ [['stroke', '#000091'], ['stroke-width', '3px']] ; l'ordre est conservé
// Propriétés « clé: valeur » d'un lien identifié (« e1@{ animation: fast } ») ; « animate: true » vaut une animation lente
export function proprieteLien(l, cle) {
    const paires = Object.fromEntries(String(l.proprietes || '').split(',').map((x) => x.split(':').map((y) => y.trim())).filter(([k, v]) => k && v !== undefined));
    if (cle === 'animation') return paires.animation ?? (paires.animate === 'true' ? 'slow' : null);
    return paires[cle] ?? null;
}

function reglerAnimationMermaid(l, valeur) {
    const autres = String(l.proprietes || '').split(',').map((x) => x.trim()).filter((x) => x && !/^(animation|animate)\s*:/.test(x));
    if (valeur) autres.push(`animation: ${valeur === 'rapide' ? 'fast' : 'slow'}`);
    if (autres.length) l.proprietes = autres.join(', '); else delete l.proprietes;
}

export function lireStyleLien(style) {
    const paires = [];
    for (const morceau of String(style || '').split(/,(?=\s*[\w-]+\s*:)/)) {
        const i = morceau.indexOf(':');
        if (i > 0) paires.push([morceau.slice(0, i).trim(), morceau.slice(i + 1).trim()]);
    }
    return paires;
}

const ecrireStyleLien = (paires) => paires.filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => `${k}:${v}`).join(',') || null;

export function animationLien(style) {
    const anim = lireStyleLien(style).find(([k]) => k === 'animation')?.[1] || '';
    if (!anim) return '';
    const duree = parseFloat(anim.match(/(\d+(?:\.\d+)?)s\b/)?.[1]);
    return Number.isFinite(duree) && duree < 14 ? 'rapide' : 'lente';
}

// Change une propriété du style d'un lien ; « animation » pose ou retire le pointillé qui défile (images-clés « dash » de Mermaid)
export function reglerStyleLien(style, propriete, valeur) {
    let paires = lireStyleLien(style);
    if (propriete === 'animation') {
        paires = paires.filter(([k]) => !PROPRIETES_ANIMATION.includes(k));
        if (valeur) paires.push(['stroke-dasharray', '9 5'], ['stroke-dashoffset', '900'], ['animation', `dash ${DUREES_ANIMATION[valeur] || '20s'} linear infinite`]);
    } else {
        const i = paires.findIndex(([k]) => k === propriete);
        if (i >= 0) paires[i] = [propriete, valeur]; else paires.push([propriete, valeur]);
    }
    return ecrireStyleLien(paires);
}

const valeurStyle = (style, propriete) => lireStyleLien(style).find(([k]) => k === propriete)?.[1] || '';


function espacement(modele) {
    const n = Number(lireInit(modele.preambule).flowchart?.nodeSpacing);
    if (!Number.isFinite(n) || n === 0) return '';
    return n <= 40 ? 'compact' : n >= 70 ? 'aere' : '';
}

// L'espacement n'est pris en compte que par le moteur de disposition « dagre » : il est choisi avec lui
function reglerDisposition(modele, reglages, moteur) {
    const config = lireInit(modele.preambule);
    config.flowchart = { ...config.flowchart, ...reglages };
    if (moteur !== undefined) config.layout = moteur;
    ecrireInit(modele.preambule, config);
}

const nomNoeud = (n) => (n.texte ?? n.id).replace(/\s+/g, ' ');
function nomExtremite(modele, id) {
    const n = modele.noeuds.find((x) => x.id === id);
    if (n) return nomNoeud(n);
    return modele.groupes.find((g) => g.id === id)?.titre || id;
}

// ---------- Interface commune aux éditeurs ----------

export function elements(modele) {
    return [
        ...modele.noeuds.map((n) => ({ cle: `n:${n.id}`, nom: nomNoeud(n) })),
        ...modele.liens.map((l, i) => ({ cle: `l:${i}`, nom: `${nomExtremite(modele, l.de)} → ${nomExtremite(modele, l.vers)}${l.texte ? ` (${l.texte})` : ''}` })),
        ...modele.groupes.map((g) => ({ cle: `g:${g.id}`, nom: `${g.global ? 'Zone commune' : modele.agents ? `Agent : ${g.titre}` : `Groupe : ${g.titre}`}` })),
    ];
}

// Associe chaque élément du SVG rendu à son élément du modèle
export function reperer(svg, modele) {
    const prefixe = `${svg.id}-`;
    // Une étape-icône n'a pas la classe « node » des autres étapes
    for (const g of svg.querySelectorAll('g.node, g.icon-shape')) {
        const m = g.id.startsWith(prefixe) && g.id.slice(prefixe.length).match(/^(?:flowchart|agentflow)-(.+)-\d+$/);
        if (m && modele.noeuds.some((n) => n.id === m[1])) marquer(g, `n:${m[1]}`);
    }
    const chemins = [...svg.querySelectorAll('path.flowchart-link')];
    if (chemins.length === modele.liens.length) {
        chemins.forEach((chemin, i) => {
            marquer(chemin, `l:${i}`);
            const touche = chemin.cloneNode(false);
            touche.removeAttribute('id');
            touche.removeAttribute('marker-end');
            touche.removeAttribute('marker-start');
            touche.setAttribute('class', 'fusain-touche');
            marquer(touche, `l:${i}`);
            chemin.after(touche);
            const idLien = chemin.getAttribute('data-id');
            const etiquette = idLien && svg.querySelector(`g.edgeLabel g.label[data-id="${CSS.escape(idLien)}"]`);
            marquer(etiquette, `l:${i}`);
        });
    }
    for (const g of svg.querySelectorAll('g.cluster')) {
        const id = g.id.startsWith(prefixe) ? g.id.slice(prefixe.length) : g.id;
        if (modele.groupes.some((x) => x.id === id)) marquer(g, `g:${id}`);
    }
}

export function texte(modele, cle) {
    const [genre, id] = [cle.slice(0, 1), cle.slice(2)];
    if (genre === 'n') { const n = modele.noeuds.find((x) => x.id === id); return n ? n.texte ?? n.id : null; }
    if (genre === 'l') return modele.liens[Number(id)]?.texte ?? null;
    if (genre === 'g') return modele.groupes.find((x) => x.id === id)?.titre ?? null;
    return null;
}

export function renommer(modele, cle, valeur) {
    const [genre, id] = [cle.slice(0, 1), cle.slice(2)];
    if (genre === 'n') { const n = modele.noeuds.find((x) => x.id === id); if (n) n.texte = valeur.trim() || n.id; }
    if (genre === 'l' && modele.liens[Number(id)]) modele.liens[Number(id)].texte = valeur.trim();
    if (genre === 'g') { const g = modele.groupes.find((x) => x.id === id); if (g && valeur.trim()) g.titre = valeur.trim(); }
}

export function supprimer(modele, cle) {
    const [genre, id] = [cle.slice(0, 1), cle.slice(2)];
    if (genre === 'n') supprimerNoeud(modele, id);
    if (genre === 'l') modele.liens.splice(Number(id), 1);
    if (genre === 'g') supprimerGroupe(modele, id);
}

export const peutRelier = (cle) => cle.startsWith('n:') || cle.startsWith('g:');

// Tire un lien depuis « de » : vers un élément existant, ou vers une nouvelle étape si « vers » est vide
export function relier(modele, de, vers) {
    const source = de.slice(2);
    if (vers && vers !== de && peutRelier(vers)) {
        modele.liens.push(nouveauLien(source, vers.slice(2)));
        return `l:${modele.liens.length - 1}`;
    }
    const origine = modele.noeuds.find((n) => n.id === source);
    const noeud = ajouterNoeud(modele, origine?.groupe ?? null);
    modele.liens.push(nouveauLien(source, noeud.id));
    return `n:${noeud.id}`;
}

// Étapes liées décrites par la fenêtre de choix (équipements du réseau du document) : une description { texte, icone,
// lien, existant } ou une suite de descriptions, ajoutées en chaîne depuis « de ». Sans description, étape vierge.
// Une étape existante de même nom est reliée plutôt que recréée ; un lien déjà tracé entre deux étapes n'est pas doublé.
export function ajouterEtapeLiee(modele, de, etape = null) {
    const etapes = (Array.isArray(etape) ? etape : [etape]).filter(Boolean);
    if (!etapes.length) return relier(modele, de, null);
    let courant = de.slice(2);
    for (const e of etapes) {
        const origine = modele.noeuds.find((n) => n.id === courant);
        let vers = e.existant && modele.noeuds.some((n) => n.id === e.existant) ? e.existant : null;
        if (!vers) {
            const noeud = ajouterNoeud(modele, origine?.groupe ?? null, e.texte || 'Nouvelle étape');
            noeud.icone = e.icone || null;
            vers = noeud.id;
        }
        if (vers !== courant && !modele.liens.some((l) => l.trait !== 'invisible' && ((l.de === courant && l.vers === vers) || (l.de === vers && l.vers === courant)))) {
            const lien = nouveauLien(courant, vers);
            lien.texte = e.lien || '';
            modele.liens.push(lien);
        }
        courant = vers;
    }
    return `n:${courant}`;
}

export function panneau(ctx) {
    const { modele, selection, appliquer, selectionner, choisirEtapeLiee } = ctx;
    const blocs = [];

    blocs.push(h('div', { class: 'fusain-bloc' },
        h('h2', {}, modele.agents ? 'Flux d\'agents' : modele.couloirs ? 'Logigramme en couloirs' : 'Logigramme'),
        modele.agents
            ? champSelect('Sens de lecture', [['TD', 'De haut en bas'], ['LR', 'De gauche à droite']], ['LR', 'RL'].includes(modele.sens) ? 'LR' : 'TD', (v) => appliquer((m) => { m.sens = v; }))
            : champSelect('Sens de lecture', SENS, modele.sens, (v) => appliquer((m) => { m.sens = v; })),
        modele.agents ? null : champCase('Groupes en couloirs (un par acteur)', modele.couloirs, (v) => appliquer((m) => { m.couloirs = v; })),
        modele.agents ? null : h('div', { class: 'fusain-ligne' },
            champSelect('Espacement', ESPACEMENTS, espacement(modele), (v) => appliquer((m) => reglerDisposition(m, { nodeSpacing: VALEURS_ESPACEMENT[v], rankSpacing: VALEURS_ESPACEMENT[v] }, v ? 'dagre' : ''))),
            champSelect('Tracé des liens', TRACES, TRACES.some(([t]) => t === lireInit(modele.preambule).flowchart?.curve) ? lireInit(modele.preambule).flowchart.curve : '', (v) => appliquer((m) => reglerDisposition(m, { curve: v })))),
        h('div', { class: 'fusain-actions' },
            bouton('Ajouter une étape', { icone: 'add-line', variante: 'secondary', onclick: () => {
                let cle;
                appliquer((m) => { cle = `n:${ajouterNoeud(m).id}`; }, () => cle);
            } }),
            bouton(modele.agents ? 'Ajouter un agent' : modele.couloirs ? 'Ajouter un couloir' : 'Ajouter un groupe', { icone: 'add-line', onclick: () => {
                let cle;
                appliquer((m) => {
                    const id = nouvelId(m, m.agents ? 'agent' : 'groupe');
                    m.groupes.push({ id, titre: m.agents ? 'Nouvel agent' : m.couloirs ? 'Nouvel acteur' : 'Nouveau groupe', parent: null, sens: null });
                    ajouterNoeud(m, id);
                    cle = `g:${id}`;
                }, () => cle);
            } }))));

    const genre = selection?.slice(0, 1);
    const id = selection?.slice(2);
    const blocsPlacement = [];

    if (genre === 'n' && modele.noeuds.some((n) => n.id === id)) {
        const n = modele.noeuds.find((x) => x.id === id);
        const maj = (f) => appliquer((m) => f(m.noeuds.find((x) => x.id === id), m));
        const autres = [...modele.noeuds.filter((x) => x.id !== id).map((x) => [`n:${x.id}`, nomNoeud(x)]), ...modele.groupes.map((g) => [`g:${g.id}`, `${g.global ? 'Zone commune' : modele.agents ? `Agent : ${g.titre}` : `Groupe : ${g.titre}`}`])];
        if (placable(selection, modele)) blocsPlacement.push(blocPlacement({ cle: selection, cibles: autres, appliquer, placer }));
        blocs.push(h('div', { class: 'fusain-bloc' },
            h('h2', {}, 'Étape sélectionnée'),
            champTexte('Texte', n.texte ?? n.id, (v) => maj((x) => { x.texte = v.trim() || x.id; }), { multiligne: true, id: 'fusain-champ-texte' }),
            n.icone ? h('p', { class: 'fusain-aide' }, `Étape représentée par l'icône « ${n.icone.split(':')[1]} » : le texte s'affiche dessous.`)
                : champSelect('Forme', FORMES.map((f) => [f[0], f[3]]), n.forme, (v) => maj((x) => { x.forme = v; if (x.texte === null) x.texte = x.id; })),
            modele.agents ? champSelect('Nature de l\'étape', NATURES_AGENT, n.nature || '', (v) => maj((x) => { x.nature = v || null; if (x.texte === null) x.texte = x.id; })) : null,
            modele.agents ? null : h('div', { class: 'fusain-actions' },
                bouton(n.icone ? 'Changer d\'icône…' : 'Représenter par une icône…', { icone: 'layout-grid-line', onclick: () => choisirIcone(n.icone || '', (val) => maj((x) => { x.icone = val; if (x.texte === null) x.texte = x.id; })).catch((e) => message('Icônes indisponibles', e.message, 'error')) }),
                n.icone ? bouton('Retirer l\'icône', { icone: 'close-line', onclick: () => maj((x) => { x.icone = null; }) }) : null),
            modele.groupes.length ? champSelect('Groupe', [['', 'Aucun'], ...modele.groupes.map((g) => [g.id, g.titre])], n.groupe || '', (v) => maj((x) => { x.groupe = v || null; })) : null,
            h('p', { class: 'fr-label fusain-champ' }, 'Couleur'),
            nuancier(modele.styles[id]?.fill, (fond, bord) => maj((x, m) => {
                if (fond) m.styles[id] = { ...m.styles[id], fill: fond, stroke: bord, color: '#161616' };
                else delete m.styles[id];
            })),
            h('div', { class: 'fusain-actions' },
                bouton(choisirEtapeLiee && !modele.agents ? 'Ajouter une étape liée…' : 'Ajouter une étape liée', { icone: 'add-line', variante: 'secondary', onclick: async () => {
                    // Fenêtre de choix (étape vierge ou équipement du réseau du document) ; directe sans réseau
                    const etape = choisirEtapeLiee && !modele.agents ? await choisirEtapeLiee(modele, id) : null;
                    if (etape === false) return;
                    let cle;
                    appliquer((m) => { cle = ajouterEtapeLiee(m, selection, etape); }, () => cle);
                } }),
                bouton('Dupliquer', { icone: 'stack-line', onclick: () => {
                    let cle;
                    appliquer((m) => {
                        const origine = m.noeuds.find((x) => x.id === id);
                        const copie = ajouterNoeud(m, origine.groupe, origine.texte ?? origine.id);
                        copie.forme = origine.forme;
                        copie.icone = origine.icone || null;
                        copie.nature = origine.nature || null;
                        if (m.styles[id]) m.styles[copie.id] = { ...m.styles[id] };
                        cle = `n:${copie.id}`;
                    }, () => cle);
                } }),
                bouton('Supprimer', { icone: 'delete-bin-line', onclick: () => appliquer((m) => supprimerNoeud(m, id), () => null) })),
            autres.length ? champSelect('Relier à…', [['', 'Choisir une destination'], ...autres], '', (v) => {
                if (!v) return;
                let cle;
                appliquer((m) => { cle = relier(m, selection, v); }, () => cle);
            }) : null));
    }

    if (genre === 'l' && modele.liens[Number(id)]) {
        const i = Number(id);
        const l = modele.liens[i];
        const maj = (f) => appliquer((m) => f(m.liens[i]));
        const style = (propriete, valeur) => maj((x) => {
            if (propriete === 'animation' && x.id && proprieteLien(x, 'animation') !== null) { reglerAnimationMermaid(x, valeur); return; }
            const s = reglerStyleLien(x.style, propriete, valeur); if (s) x.style = s; else delete x.style;
        });
        blocs.push(h('div', { class: 'fusain-bloc' },
            h('h2', {}, 'Lien sélectionné'),
            h('p', { class: 'fusain-aide' }, `${nomExtremite(modele, l.de)} → ${nomExtremite(modele, l.vers)}`),
            champTexte('Texte du lien', l.texte, (v) => maj((x) => { x.texte = v.trim(); }), { id: 'fusain-champ-texte' }),
            modele.agents
                ? champSelect('Sorte de lien', LIENS_AGENT, sorteLienAgent(l), (v) => maj((x) => appliquerSorteAgent(x, v)))
                : h('div', { class: 'fusain-ligne' },
                    champSelect('Trait', TRAITS, l.trait, (v) => maj((x) => { x.trait = v; })),
                    champSelect('Extrémité', FLECHES, typeFleche(l), (v) => maj((x) => appliquerFleche(x, v)))),
            modele.agents ? null : champSelect('Longueur', [[1, 'Normale'], [2, 'Longue'], [3, 'Très longue']].map(([v, nom]) => [String(v), nom]), String(Math.min(l.longueur, 3)), (v) => maj((x) => { x.longueur = Number(v); })),
            h('p', { class: 'fr-label fusain-champ' }, 'Couleur du trait'),
            nuancierTrait(valeurStyle(l.style, 'stroke'), (v) => style('stroke', v)),
            h('div', { class: 'fusain-ligne' },
                champSelect('Épaisseur', EPAISSEURS.some(([e]) => e === valeurStyle(l.style, 'stroke-width')) ? EPAISSEURS : [...EPAISSEURS, [valeurStyle(l.style, 'stroke-width'), valeurStyle(l.style, 'stroke-width')]],
                    valeurStyle(l.style, 'stroke-width'), (v) => style('stroke-width', v)),
                champSelect('Animation', ANIMATIONS, l.id && proprieteLien(l, 'animation') !== null ? ANIMATIONS_MERMAID[proprieteLien(l, 'animation')] || 'lente' : animationLien(l.style), (v) => style('animation', v))),
            h('div', { class: 'fusain-actions' },
                bouton('Inverser le sens', { icone: 'arrow-left-right-line', onclick: () => maj((x) => { [x.de, x.vers] = [x.vers, x.de]; }) }),
                bouton('Supprimer', { icone: 'delete-bin-line', onclick: () => appliquer((m) => { m.liens.splice(i, 1); }, () => null) }))));
    }

    if (genre === 'g' && modele.groupes.some((g) => g.id === id)) {
        const g = modele.groupes.find((x) => x.id === id);
        const maj = (f) => appliquer((m) => f(m.groupes.find((x) => x.id === id), m));
        // Un groupe ne peut pas être rangé dans lui-même ni dans l'un de ses descendants
        const descendants = new Set([id]);
        for (let ajout = true; ajout;) {
            ajout = false;
            for (const x of modele.groupes) if (x.parent && descendants.has(x.parent) && !descendants.has(x.id)) { descendants.add(x.id); ajout = true; }
        }
        const parents = modele.groupes.filter((x) => !descendants.has(x.id));
        blocs.push(h('div', { class: 'fusain-bloc' },
            h('h2', {}, modele.agents ? (g.global ? 'Zone commune sélectionnée' : 'Agent sélectionné') : 'Groupe sélectionné'),
            g.global ? h('p', { class: 'fusain-aide' }, 'Zone « global » : elle ne porte pas de nom.')
                : champTexte(modele.agents ? 'Nom de l\'agent' : 'Titre', g.titre, (v) => maj((x) => { if (v.trim()) x.titre = v.trim(); }), { id: 'fusain-champ-texte' }),
            champSelect('Sens à l\'intérieur du groupe', [['', 'Comme le schéma'], ...SENS], g.sens || '', (v) => maj((x) => { x.sens = v || null; })),
            parents.length ? champSelect('Rangé dans', [['', 'Aucun groupe'], ...parents.map((x) => [x.id, x.titre])], g.parent || '', (v) => maj((x) => { x.parent = v || null; })) : null,
            h('div', { class: 'fusain-actions' },
                bouton('Ajouter une étape dans le groupe', { icone: 'add-line', variante: 'secondary', onclick: () => {
                    let cle;
                    appliquer((m) => { cle = `n:${ajouterNoeud(m, id).id}`; }, () => cle);
                } }),
                bouton('Dissoudre le groupe', { icone: 'delete-bin-line', onclick: () => appliquer((m) => supprimerGroupe(m, id), () => null) }))));
        const desc = descendantsGroupe(modele, id);
        const cibles = [...modele.noeuds.map((x) => [`n:${x.id}`, nomNoeud(x)]), ...modele.groupes.filter((x) => !desc.has(x.id)).map((x) => [`g:${x.id}`, `Groupe : ${x.titre}`])];
        if (placable(selection, modele)) blocsPlacement.push(blocPlacement({ cle: selection, cibles, appliquer, placer }));
    }

    blocs.push(...blocsPlacement);

    blocs.push(h('div', { class: 'fusain-bloc' }, h('h2', {}, 'Plan du schéma'), plan(elements(modele), selection, selectionner)));
    return blocs;
}

export default { type: 'flowchart', ajouterEtapeLiee, types: ['flowchart', 'swimlane', 'agentflow'], nom: 'Logigramme', analyser, ecrire, elements, reperer, texte, renommer, supprimer, relier, peutRelier, placer, placable, groupeDe, panneau };
