// Schémas de niveau 3 d'un parc HPE Comware, d'après les sauvegardes de configuration (centre de configuration
// d'IMC, « display current-configuration ») : VRF (vpn-instance), interfaces et adresses IP, OSPF (processus, aires,
// réseaux, redistribution), routes statiques, voisins BGP. Les liaisons de niveau 3 se déduisent des sous-réseaux
// partagés ; le classement WAN / MAN / LAN se déduit des configurations (voisins hors parc, adresses publiques,
// eBGP, liaisons de transit, réseaux d'extrémité, mots des descriptions), et se corrige à la main.
// Logique pure, sans DOM : tout se calcule dans le navigateur et se teste sous bun ou node.
import { ipEnNombre, nombreEnIp, lireReseau } from './adresses.js';
import { lireRoutesComware, PREFERENCE_DEFAUT } from './routage.js';
import { CATEGORIES_RESEAU, categorieDe, categorieDuNom, idsUniques, ecrirePage, nettoyerNom, protegerTexte, abregerInterface } from './reseau.js';

export const PREFIXE_NIVEAU3 = 'Niveau 3';
export const ZONES = ['WAN', 'MAN', 'LAN'];
export const CONFIGS_MAX = 2000;
const TABLE_GLOBALE = 'Table globale';
const libelleVrf = (vrf) => (vrf ? (/^vrf/i.test(vrf) ? vrf : `VRF ${vrf}`) : TABLE_GLOBALE);
const pluriel = (n, mot, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

// ---------- Lecture d'une configuration ----------

// Aire OSPF : « 0 », « 10 » ou « 0.0.0.10 » → forme pointée
export function aireOspf(t) {
    const s = String(t ?? '').trim();
    if (/^\d+$/.test(s) && Number(s) <= 0xffffffff) return nombreEnIp(Number(s) >>> 0);
    return ipEnNombre(s) !== null ? nombreEnIp(ipEnNombre(s)) : null;
}

// « network 10.0.0.0 0.0.0.3 » : l'adresse ip est-elle couverte ?
function couvre(net, joker, ip) {
    const [n, j, a] = [ipEnNombre(net), ipEnNombre(joker), ipEnNombre(ip)];
    if (n === null || j === null || a === null) return false;
    const masque = (~j) >>> 0;
    return ((a & masque) >>> 0) === ((n & masque) >>> 0);
}

const OUVRE_VUE = /^(interface\s+\S|ospf\s+\d+(?!\s+area)|ip vpn-instance\s+\S|bgp\s+\d)/i;

// texte : une configuration Comware → { nom, vrfs, interfaces, ospf, routes, bgp, bilan }
export function lireConfigComware(texte, nomFichier = '') {
    const lignes = String(texte ?? '').replace(/^﻿/, '').split(/\r\n|\r|\n/);
    const indentee = lignes.some((l) => /^ \S/.test(l));
    const cfg = { nom: '', fichier: nomFichier, vrfs: new Map(), interfaces: [], ospf: [], bgp: null, routes: [], bilan: {} };
    let vue = null; // { type, objet, aire, vrf }
    for (const brute of lignes) {
        const l = brute.trim();
        if (!l || l.startsWith('!')) continue;
        const enTete = !/^\s/.test(brute);
        // « # » de premier niveau ferme la vue ; ceux de la vue BGP (indentés) la laissent ouverte
        if ((l === '#' && (enTete || !indentee)) || l === 'return') { vue = null; continue; }
        if (l === '#') continue;
        if (OUVRE_VUE.test(l) && (enTete || !indentee)) {
            vue = ouvrirVue(cfg, l);
            continue;
        }
        if (enTete && indentee && vue) vue = null; // autre vue (vlan, user-interface…) : sans effet sur le niveau 3
        const s = l.match(/^sysname\s+(.+)$/i);
        if (s && !cfg.nom) { cfg.nom = nettoyerNom(s[1]); continue; }
        if (!vue) continue;
        if (vue.type === 'interface') lireLigneInterface(vue.objet, l);
        else if (vue.type === 'ospf') lireLigneOspf(vue, l);
        else if (vue.type === 'vrf') { const rd = l.match(/^route-distinguisher\s+(\S+)/i); if (rd) vue.objet.rd = rd[1]; }
        else if (vue.type === 'bgp') lireLigneBgp(vue, l);
    }
    const lu = lireRoutesComware(texte);
    cfg.routes = lu.routes;
    cfg.bilan = lu.bilan;
    if (!cfg.nom) cfg.nom = nettoyerNom(lu.commutateur || String(nomFichier).replace(/\.[^.]+$/, '').replace(/^.*[\\/]/, '')) || 'Équipement';
    for (const i of cfg.interfaces) if (i.vrf && !cfg.vrfs.has(i.vrf)) cfg.vrfs.set(i.vrf, { nom: i.vrf, rd: '' });
    for (const r of cfg.routes) if (r.vrf && !cfg.vrfs.has(r.vrf)) cfg.vrfs.set(r.vrf, { nom: r.vrf, rd: '' });
    return cfg;
}

function ouvrirVue(cfg, l) {
    let m = l.match(/^interface\s+(\S+)/i);
    if (m) {
        const objet = { nom: m[1], description: '', vrf: '', adresses: [], vrrp: [], ospf: null, shutdown: false };
        cfg.interfaces.push(objet);
        return { type: 'interface', objet };
    }
    m = l.match(/^ospf\s+(\d+)(.*)$/i);
    if (m) {
        const reste = m[2];
        const objet = { processus: Number(m[1]), routerId: (reste.match(/router-id\s+(\S+)/i) || [])[1] || '', vrf: nettoyerNom((reste.match(/vpn-instance\s+(\S+)/i) || [])[1] || ''),
            aires: new Map(), importe: [], defaut: false, silencieuses: [], toutesSilencieuses: false };
        cfg.ospf.push(objet);
        return { type: 'ospf', objet, aire: null };
    }
    m = l.match(/^ip vpn-instance\s+(\S+)/i);
    if (m) {
        const objet = cfg.vrfs.get(m[1]) || { nom: nettoyerNom(m[1]), rd: '' };
        cfg.vrfs.set(objet.nom, objet);
        return { type: 'vrf', objet };
    }
    m = l.match(/^bgp\s+(\d+)/i);
    if (m) {
        cfg.bgp = cfg.bgp || { as: Number(m[1]), pairs: [] };
        return { type: 'bgp', objet: cfg.bgp, vrf: '' };
    }
    return null;
}

function lireLigneInterface(i, l) {
    let m;
    if ((m = l.match(/^description\s+(.*)$/i))) { i.description = nettoyerNom(m[1]); return; }
    if ((m = l.match(/^ip binding vpn-instance\s+(\S+)/i))) { i.vrf = nettoyerNom(m[1]); return; }
    if ((m = l.match(/^ip address\s+(\d+\.\d+\.\d+\.\d+)\s+(\S+)(\s+sub)?/i))) {
        const r = lireReseau(m[1], m[2]);
        if (r) i.adresses.push({ ip: nombreEnIp(ipEnNombre(m[1])), longueur: r.longueur, cidr: r.cidr, secondaire: Boolean(m[3]) });
        return;
    }
    if ((m = l.match(/^vrrp vrid\s+\d+\s+virtual-ip\s+(\d+\.\d+\.\d+\.\d+)/i))) { i.vrrp.push(m[1]); return; }
    if ((m = l.match(/^ospf\s+(\d+)\s+area\s+(\S+)/i))) { i.ospf = { processus: Number(m[1]), aire: aireOspf(m[2]) }; return; }
    if (/^shutdown$/i.test(l)) i.shutdown = true;
}

function lireLigneOspf(vue, l) {
    const o = vue.objet;
    let m;
    if ((m = l.match(/^area\s+(\S+)/i))) {
        const aire = aireOspf(m[1]);
        if (aire === null) return;
        if (!o.aires.has(aire)) o.aires.set(aire, { aire, reseaux: [], type: '' });
        vue.aire = o.aires.get(aire);
        return;
    }
    if ((m = l.match(/^network\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)/i)) && vue.aire) { vue.aire.reseaux.push({ net: m[1], joker: m[2] }); return; }
    if (/^(stub|nssa)\b/i.test(l) && vue.aire) { vue.aire.type = l.split(/\s+/)[0].toLowerCase(); return; }
    if ((m = l.match(/^import-route\s+(\S+)/i))) { if (!o.importe.includes(m[1].toLowerCase())) o.importe.push(m[1].toLowerCase()); return; }
    if (/^default-route-advertise\b/i.test(l)) { o.defaut = true; return; }
    if ((m = l.match(/^silent-interface\s+(\S+)/i))) {
        if (/^all$/i.test(m[1])) o.toutesSilencieuses = true; else o.silencieuses.push(m[1].toLowerCase());
        return;
    }
    if ((m = l.match(/^undo silent-interface\s+(\S+)/i))) o.silencieuses = o.silencieuses.filter((x) => x !== m[1].toLowerCase()).concat([`!${m[1].toLowerCase()}`]);
}

function lireLigneBgp(vue, l) {
    let m;
    if ((m = l.match(/^ip vpn-instance\s+(\S+)/i))) { vue.vrf = nettoyerNom(m[1]); return; }
    if ((m = l.match(/^peer\s+(\d+\.\d+\.\d+\.\d+)\s+as-number\s+(\d+)/i))) vue.objet.pairs.push({ ip: m[1], as: Number(m[2]), vrf: vue.vrf });
}

// ---------- Analyse du parc ----------

const RE_WAN = /\b(wan|mpls|op[eé]rateur|operateur|internet|isp|fai|vpn|ipsec|sd-?wan|transit ip|lien op|collecte|backhaul|renater|rie)\b/i;
const RE_MAN = /\b(man|metro|m[eé]tropolitain|inter-?sites?|boucle|anneau|fibre|dwdm|backbone|c[oœ]ur|coeur|core|dorsale|interco)\b/i;
const RE_LAN = /\b(lan|users?|utilisateurs?|postes?|voip|toip|wi-?fi|imprim\w*|serveurs?|srv|bureautique|invit[eé]s?|vlan)\b/i;
const sansAccent = (t) => String(t ?? '').replace(/œ/gi, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '');

// Adresse privée (RFC 1918), partagée (RFC 6598), de boucle ou de lien local : le reste est public
export function adressePrivee(ip) {
    const n = ipEnNombre(ip);
    if (n === null) return true;
    const dans = (base, l) => ((n >>> (32 - l)) === (ipEnNombre(base) >>> (32 - l)));
    return dans('10.0.0.0', 8) || dans('172.16.0.0', 12) || dans('192.168.0.0', 16) || dans('100.64.0.0', 10) || dans('127.0.0.0', 8) || dans('169.254.0.0', 16);
}

// Aire OSPF d'une interface : déclarée sur l'interface, sinon la première instruction « network » qui la couvre,
// parmi les processus de la même VRF → { processus, aire, silencieuse } ou null
function ospfInterface(cfg, i) {
    const primaire = i.adresses.find((a) => !a.secondaire) || i.adresses[0];
    const silencieuse = (o) => {
        const nom = i.nom.toLowerCase();
        if (o.silencieuses.includes(`!${nom}`)) return false;
        return o.toutesSilencieuses || o.silencieuses.includes(nom);
    };
    if (i.ospf) {
        const o = cfg.ospf.find((x) => x.processus === i.ospf.processus);
        return { processus: i.ospf.processus, aire: i.ospf.aire, silencieuse: o ? silencieuse(o) : false, vrf: o?.vrf ?? i.vrf };
    }
    if (!primaire) return null;
    for (const o of cfg.ospf) {
        if ((o.vrf || '') !== (i.vrf || '')) continue;
        for (const a of o.aires.values()) if (a.reseaux.some((r) => couvre(r.net, r.joker, primaire.ip))) return { processus: o.processus, aire: a.aire, silencieuse: silencieuse(o), vrf: o.vrf };
    }
    return null;
}

// Classement imposé : « NOM = WAN|MAN|LAN », « * » pour n'importe quelle suite de caractères ; une ligne par règle
export function lireZones(texte) {
    const regles = [];
    const invalides = [];
    String(texte ?? '').split(/\r\n|\r|\n/).forEach((brute, n) => {
        const l = brute.trim();
        if (!l || l.startsWith('#')) return;
        const m = l.match(/^(.+?)\s*(?:=|;|\t)\s*(WAN|MAN|LAN)\s*$/i);
        if (!m) { invalides.push({ ligne: n + 1, texte: l.slice(0, 120) }); return; }
        const motif = new RegExp(`^${m[1].trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');
        regles.push({ motif, zone: m[2].toUpperCase(), texte: m[1].trim() });
    });
    return { regles, invalides };
}

// configs : [lireConfigComware(…)] ; options : { alias: Map, zones: [regles] }
// → { equipements: Map(nom → eq), sousReseaux: Map, liaisons: [], segments: [], externes: Map, statiques: [], vrfs: [], aires: [], alertes }
export function analyserNiveau3(configs, { alias = new Map(), zones = [] } = {}) {
    const alertes = [];
    const equipements = new Map();
    for (const cfg of configs) {
        let nom = cfg.nom;
        if (equipements.has(nom)) {
            let k = 2;
            while (equipements.has(`${nom} (${k})`)) k += 1;
            alertes.push(`Deux configurations portent le nom « ${nom} » (${equipements.get(nom).fichier || '?'}, ${cfg.fichier || '?'}) : la seconde est nommée « ${nom} (${k}) ».`);
            nom = `${nom} (${k})`;
        }
        const eq = { nom, fichier: cfg.fichier, cfg, interfaces: [], loopbacks: [], vrfs: new Set(['']), aires: new Map(), lan: [], transit: 0, zone: '', raisons: [], abr: new Set(), asbr: new Set() };
        for (const v of cfg.vrfs.keys()) eq.vrfs.add(v);
        for (const i of cfg.interfaces) {
            if (!i.adresses.length || /^null/i.test(i.nom)) continue;
            const ospf = ospfInterface(cfg, i);
            const entree = { ...i, ospf, equipement: nom };
            eq.interfaces.push(entree);
            if (/^loop/i.test(i.nom)) eq.loopbacks.push(...i.adresses.map((a) => a.ip));
            if (ospf && !i.shutdown) {
                const cle = `${ospf.vrf || ''}|${ospf.aire}`;
                eq.aires.set(cle, (eq.aires.get(cle) || 0) + 1);
            }
        }
        // ABR : interfaces dans l'aire 0 et dans une autre aire d'une même VRF ; ASBR : redistribution
        for (const o of cfg.ospf) {
            const aires = [...eq.aires.keys()].filter((k) => k.startsWith(`${o.vrf || ''}|`)).map((k) => k.split('|')[1]);
            if (aires.includes('0.0.0.0') && aires.length > 1) eq.abr.add(o.vrf || '');
            if (o.importe.length || o.defaut) eq.asbr.add(o.vrf || '');
        }
        equipements.set(nom, eq);
    }

    // Sous-réseaux et propriétaires des adresses (par VRF)
    const sousReseaux = new Map(); // vrf|cidr → { vrf, cidr, longueur, membres: [{ equipement, interface, ip, description, ospf }] }
    const proprietaires = new Map(); // vrf|ip → equipement
    for (const eq of equipements.values()) {
        for (const i of eq.interfaces) {
            if (i.shutdown) continue;
            for (const a of i.adresses) {
                proprietaires.set(`${i.vrf}|${a.ip}`, eq.nom);
                if (a.longueur >= 32) continue;
                const cle = `${i.vrf}|${a.cidr}`;
                const sr = sousReseaux.get(cle) || sousReseaux.set(cle, { vrf: i.vrf, cidr: a.cidr, longueur: a.longueur, membres: [] }).get(cle);
                if (!sr.membres.some((m) => m.equipement === eq.nom && m.interface === i.nom)) sr.membres.push({ equipement: eq.nom, interface: i.nom, ip: a.ip, description: i.description, ospf: i.ospf });
            }
            for (const v of i.vrrp) if (!proprietaires.has(`${i.vrf}|${v}`)) proprietaires.set(`${i.vrf}|${v}`, eq.nom);
        }
    }
    // Sous-réseau connecté qui contient une adresse (le plus précis), par VRF
    const longueurs = [...new Set([...sousReseaux.values()].map((sr) => sr.longueur))].sort((a, b) => b - a);
    const sousReseauDe = (vrf, ip) => {
        const n = ipEnNombre(ip);
        if (n === null) return null;
        for (const lg of longueurs) {
            const masque = lg === 0 ? 0 : (0xffffffff << (32 - lg)) >>> 0;
            const sr = sousReseaux.get(`${vrf}|${nombreEnIp((n & masque) >>> 0)}/${lg}`);
            if (sr) return sr;
        }
        return null;
    };

    // Liaisons de niveau 3 : sous-réseau partagé par deux équipements (liaison directe), ou plus (segment)
    const liaisons = [];
    const segments = [];
    for (const sr of sousReseaux.values()) {
        const parEq = [...new Set(sr.membres.map((m) => m.equipement))];
        if (parEq.length < 2) continue;
        const ospfCommun = (ms) => {
            const aires = ms.map((m) => (m.ospf && !m.ospf.silencieuse ? m.ospf.aire : null));
            return aires.every((a) => a && a === aires[0]) ? aires[0] : null;
        };
        if (parEq.length === 2) {
            const [a, b] = parEq.map((e) => sr.membres.find((m) => m.equipement === e));
            liaisons.push({ vrf: sr.vrf, cidr: sr.cidr, a: a.equipement, b: b.equipement, ifa: a.interface, ifb: b.interface, descriptions: [a.description, b.description].filter(Boolean), ospf: ospfCommun([a, b]), statiques: [], zone: '' });
        } else {
            const ms = parEq.map((e) => sr.membres.find((m) => m.equipement === e));
            segments.push({ vrf: sr.vrf, cidr: sr.cidr, membres: ms, ospf: ospfCommun(ms), descriptions: [...new Set(ms.map((m) => m.description).filter(Boolean))], zone: '' });
        }
        for (const e of parEq) equipements.get(e).transit += 1;
    }

    // Réseaux d'extrémité (un seul équipement) : LAN de l'équipement, sauf s'ils mènent à un voisin hors parc
    const externes = new Map(); // vrf|ip → { vrf, ip, nom, sousReseau, routes: [], equipements: Set, zone, raisons }
    const statiques = [];
    const pairsBgp = new Map(); // vrf|ip → { as, local }
    for (const eq of equipements.values()) for (const p of eq.cfg.bgp?.pairs || []) pairsBgp.set(`${p.vrf}|${p.ip}`, { as: p.as, local: eq.cfg.bgp.as, equipement: eq.nom });

    for (const eq of equipements.values()) {
        for (const r of eq.cfg.routes) {
            if (/^null/i.test(r.interface)) continue;
            const vrfSaut = r.nhVrf || r.vrf;
            const route = { equipement: eq.nom, vrf: r.vrf, cidr: r.cidr, longueur: r.longueur, nh: r.nh, interface: r.interface, preference: r.preference ?? PREFERENCE_DEFAUT, description: r.description, vers: null, externe: null };
            const interne = r.nh ? proprietaires.get(`${vrfSaut}|${r.nh}`) : null;
            if (interne && interne !== eq.nom) {
                route.vers = interne;
                const li = liaisons.find((l) => l.vrf === vrfSaut && ((l.a === eq.nom && l.b === interne) || (l.b === eq.nom && l.a === interne)));
                if (li) li.statiques.push(route);
            } else if (r.nh || r.interface) {
                const cle = `${vrfSaut}|${r.nh || `if:${r.interface}`}`;
                const sr = r.nh ? sousReseauDe(vrfSaut, r.nh) : null;
                const ext = externes.get(cle) || externes.set(cle, { cle, vrf: vrfSaut, ip: r.nh, interface: r.interface, sousReseau: sr, routes: [], equipements: new Set(), zone: '', raisons: [], descriptions: new Set() }).get(cle);
                ext.routes.push(route);
                ext.equipements.add(eq.nom);
                if (r.description) ext.descriptions.add(r.description.replace(/^via\s+/i, ''));
                route.externe = cle;
            }
            statiques.push(route);
        }
    }
    // Voisins eBGP hors parc sans route statique : aussi des voisins externes
    for (const [cle, p] of pairsBgp) {
        const [vrf, ip] = cle.split('|');
        if (proprietaires.has(`${vrf}|${ip}`) || p.as === p.local) continue;
        const ext = externes.get(cle) || externes.set(cle, { cle, vrf, ip, interface: '', sousReseau: sousReseauDe(vrf, ip), routes: [], equipements: new Set([p.equipement]), zone: '', raisons: [], descriptions: new Set() }).get(cle);
        ext.bgp = p.as;
    }
    // Nom d'un voisin externe : alias, sinon description de l'interface qui y mène, sinon l'adresse
    for (const ext of externes.values()) {
        const membre = ext.sousReseau?.membres[0];
        ext.nom = (ext.ip && alias.get(ext.ip)) || '';
        ext.detail = membre?.description || '';
        if (!ext.nom && ext.descriptions.size === 1) ext.nom = [...ext.descriptions][0];
    }

    // ---------- Classement WAN / MAN / LAN ----------
    const sousReseauxExternes = new Set([...externes.values()].map((e) => e.sousReseau && `${e.sousReseau.vrf}|${e.sousReseau.cidr}`).filter(Boolean));
    for (const ext of externes.values()) {
        const texte = sansAccent([ext.nom, ext.detail, ext.vrf, ...ext.descriptions].join(' '));
        const defaut = ext.routes.some((r) => r.longueur === 0);
        if (ext.bgp) ext.raisons.push(`voisin eBGP (AS ${ext.bgp})`);
        if (ext.ip && !adressePrivee(ext.ip)) ext.raisons.push(`adresse publique ${ext.ip}`);
        if (RE_WAN.test(texte)) ext.raisons.push(`« ${(texte.match(RE_WAN) || [])[0]} » dans les descriptions`);
        // Un voisin privé sans autre indice WAN (pare-feu d'un site, par exemple) reste dans la zone de son équipement,
        // même s'il reçoit la route par défaut
        ext.zone = ext.raisons.length ? 'WAN' : '';
        if (defaut && ext.zone) ext.raisons.push('route par défaut');
    }
    for (const sr of sousReseaux.values()) {
        if (new Set(sr.membres.map((m) => m.equipement)).size === 1 && !sousReseauxExternes.has(`${sr.vrf}|${sr.cidr}`)) equipements.get(sr.membres[0].equipement).lan.push(sr);
    }
    for (const eq of equipements.values()) {
        const versWan = [...externes.values()].filter((e) => e.zone === 'WAN' && e.equipements.has(eq.nom));
        const { lan } = eq;
        const imposee = zones.find((z) => z.motif.test(eq.nom));
        const nomSa = sansAccent(eq.nom);
        if (imposee) { eq.zone = imposee.zone; eq.raisons = [`règle « ${imposee.texte} = ${imposee.zone} »`]; continue; }
        if (versWan.length) {
            eq.zone = 'WAN';
            eq.raisons = [`relié à ${versWan.slice(0, 2).map((e) => e.nom || e.ip).join(', ')}${versWan.length > 2 ? '…' : ''} (${versWan[0].raisons[0]})`];
        } else if (RE_WAN.test(nomSa)) {
            eq.zone = 'WAN'; eq.raisons = [`nom « ${eq.nom} »`];
        } else if (RE_MAN.test(nomSa.replace(/[-_.]/g, ' '))) {
            eq.zone = 'MAN'; eq.raisons = [`nom « ${eq.nom} »`];
        } else if (eq.transit >= 2 && lan.length <= Math.max(2, eq.transit / 2)) {
            eq.zone = 'MAN'; eq.raisons = [`${pluriel(eq.transit, 'liaison de transit', 'liaisons de transit')}, ${pluriel(lan.length, 'réseau d\'extrémité', 'réseaux d\'extrémité')}`];
        } else {
            eq.zone = 'LAN'; eq.raisons = [lan.length ? `${pluriel(lan.length, 'réseau d\'extrémité', 'réseaux d\'extrémité')}${eq.transit ? `, ${pluriel(eq.transit, 'liaison de transit', 'liaisons de transit')}` : ''}` : 'aucun indice WAN ou MAN'];
        }
    }
    for (const ext of externes.values()) if (!ext.zone) {
        const zs = [...ext.equipements].map((e) => equipements.get(e)?.zone);
        ext.zone = zs.includes('LAN') ? 'LAN' : zs.includes('MAN') ? 'MAN' : 'WAN';
    }
    const zoneLiaison = (eqs, textes, cidr) => {
        const t = sansAccent(textes.join(' '));
        const z = eqs.map((e) => equipements.get(e).zone);
        if (RE_WAN.test(t) || !adressePrivee(cidr.split('/')[0]) || z.every((x) => x === 'WAN')) return 'WAN';
        if (RE_LAN.test(t) && z.every((x) => x === 'LAN')) return 'LAN';
        return z.every((x) => x === 'LAN') && !RE_MAN.test(t) ? 'LAN' : 'MAN';
    };
    for (const l of liaisons) l.zone = zoneLiaison([l.a, l.b], l.descriptions, l.cidr);
    for (const s of segments) s.zone = zoneLiaison(s.membres.map((m) => m.equipement), s.descriptions, s.cidr);

    const vrfs = [...new Set([...equipements.values()].flatMap((e) => [...e.vrfs]))].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b, 'fr'));
    const aires = new Map(); // vrf|aire → { vrf, aire, type, equipements: Set }
    for (const eq of equipements.values()) {
        for (const i of eq.interfaces) {
            if (!i.ospf || i.shutdown) continue;
            const cle = `${i.ospf.vrf || ''}|${i.ospf.aire}`;
            const a = aires.get(cle) || aires.set(cle, { vrf: i.ospf.vrf || '', aire: i.ospf.aire, type: '', equipements: new Set() }).get(cle);
            a.equipements.add(eq.nom);
            const o = eq.cfg.ospf.find((x) => x.processus === i.ospf.processus);
            const t = o?.aires.get(i.ospf.aire)?.type;
            if (t) a.type = t;
        }
    }
    const listeAires = [...aires.values()].sort((a, b) => (a.vrf === '') - (b.vrf === '') || a.vrf.localeCompare(b.vrf, 'fr') || ipEnNombre(a.aire) - ipEnNombre(b.aire));
    return { equipements, sousReseaux, liaisons, segments, externes, statiques, vrfs, aires: listeAires, alertes };
}

// ---------- Pages ----------

const nomPage = (...parties) => [PREFIXE_NIVEAU3, ...parties].join(' — ').slice(0, 100);
const iconeEquipement = (jeu, eq) => {
    const cat = eq.zone === 'WAN' ? 'routeur' : (categorieDuNom(eq.nom) === 'routeur' ? 'routeur' : 'commutateur-l3');
    return `${jeu}:${CATEGORIES_RESEAU[cat][jeu]}`;
};
function iconeExterne(jeu, ext) {
    const texte = [ext.nom, ext.detail, ...ext.descriptions].join(' ');
    if (ext.zone === 'WAN' && (ext.routes.some((r) => r.longueur === 0) || /internet|fai|isp/i.test(sansAccent(texte)) || (ext.ip && !adressePrivee(ext.ip)))) return jeu === 'illus' ? 'illus:box-internet' : 'picto:internet';
    const cat = categorieDuNom(ext.nom || '') || categorieDe(texte) || 'routeur';
    const c = CATEGORIES_RESEAU[CATEGORIES_RESEAU[cat]?.rang <= 1 ? cat : 'routeur'];
    return `${jeu}:${c[jeu]}`;
}
const texteExterne = (ext) => {
    const lignes = [ext.nom || ext.ip || `Interface ${ext.interface}`];
    if (ext.nom && ext.ip) lignes.push(ext.ip);
    if (ext.bgp) lignes.push(`AS ${ext.bgp}`);
    if (ext.detail && ext.detail !== ext.nom) lignes.push(`(${ext.detail})`);
    return lignes;
};
// Destinations d'un lot de routes : « défaut », puis les premiers sous-réseaux
function destinations(routes, max = 3) {
    const cidrs = [...new Set(routes.map((r) => (r.longueur === 0 ? 'défaut' : r.cidr)))];
    const secours = routes.length && routes.every((r) => r.preference > PREFERENCE_DEFAUT);
    return `statique${secours ? ' (secours)' : ''} : ${cidrs.slice(0, max).join(', ')}${cidrs.length > max ? ` +${cidrs.length - max}` : ''}`;
}
// Aire en décimal (« 0.0.0.10 » → « 10 »), comme on la nomme d'ordinaire
export const aireCourte = (aire) => String(ipEnNombre(aire) ?? aire);
const texteOspf = (aire) => (aire ? `OSPF aire ${aireCourte(aire)}` : '');

// Mise en page : Mermaid range les éléments dans le sens des liens. Un lien part donc de la zone la plus haute
// (WAN, puis MAN, puis LAN) ; un voisin WAN hors parc est placé au-dessus de son routeur, par un lien sans flèche.
const RANG_ZONE = { WAN: 0, MAN: 1, LAN: 2 };
function ordonner(an, a, b) {
    const [za, zb] = [an.equipements.get(a)?.zone, an.equipements.get(b)?.zone];
    return (RANG_ZONE[zb] ?? 1) < (RANG_ZONE[za] ?? 1) ? [b, a, true] : [a, b, false];
}
function lienExterne(ext, idEq, idExt, texte, secours) {
    return ext.zone === 'WAN'
        ? { de: idExt, vers: idEq, debut: '', fin: '', texte, trait: secours ? 'pointille' : 'plein', longueur: 1 }
        : { de: idEq, vers: idExt, debut: '', fin: '>', texte, trait: secours ? 'pointille' : 'plein', longueur: 1 };
}

function nouveauModele(sens) {
    return { preambule: [], couloirs: false, sens, noeuds: [], liens: [], groupes: [], styles: {}, brut: [] };
}
function lignesEquipement(an, eq, { vrf = null, aire = null, lan = true } = {}) {
    const lignes = [eq.nom];
    if (eq.loopbacks.length) lignes.push(`Loopback ${eq.loopbacks[0]}`);
    const vrfs = vrf === null ? [...eq.vrfs] : [vrf];
    const role = [];
    if (vrfs.some((v) => eq.abr.has(v))) role.push('ABR');
    if (vrfs.some((v) => eq.asbr.has(v))) {
        const imports = [...new Set(eq.cfg.ospf.filter((o) => vrfs.includes(o.vrf || '')).flatMap((o) => [...o.importe, ...(o.defaut ? ['défaut'] : [])]))];
        role.push(`ASBR${imports.length ? ` (${imports.join(', ')})` : ''}`);
    }
    if (role.length && aire !== false) lignes.push(role.join(' · '));
    if (lan) {
        const n = eq.lan.filter((sr) => vrf === null || sr.vrf === vrf).length;
        if (n) lignes.push(pluriel(n, 'réseau LAN', 'réseaux LAN'));
    }
    return lignes;
}

// Vue d'ensemble : un cadre par zone (WAN en haut, MAN, puis LAN), liaisons de transit fusionnées par paire
function pageEnsemble(an, { jeu }) {
    const m = nouveauModele('TD');
    const id = idsUniques();
    const ids = new Map();
    const cadres = new Map();
    const cadre = (zone) => {
        if (!cadres.has(zone)) {
            const g = id(`g_${zone}`);
            cadres.set(zone, g);
            m.groupes.push({ id: g, titre: { WAN: 'WAN', MAN: 'MAN', LAN: 'LAN' }[zone], parent: null, sens: null });
        }
        return cadres.get(zone);
    };
    for (const z of ZONES) for (const eq of [...an.equipements.values()].filter((e) => e.zone === z)) {
        const n = id(eq.nom);
        ids.set(eq.nom, n);
        m.noeuds.push({ id: n, texte: lignesEquipement(an, eq).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: cadre(z), classe: null, icone: iconeEquipement(jeu, eq) });
    }
    // Voisins hors parc : ceux du WAN, et ceux qui reçoivent une route par défaut
    for (const ext of an.externes.values()) {
        if (ext.zone !== 'WAN' && !ext.routes.some((r) => r.longueur === 0)) continue;
        const n = id(`x_${ext.nom || ext.ip}`);
        ids.set(ext.cle, n);
        m.noeuds.push({ id: n, texte: texteExterne(ext).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: cadre(ext.zone === 'WAN' ? 'WAN' : ext.zone), classe: null, icone: iconeExterne(jeu, ext) });
        for (const e of ext.equipements) {
            const routes = ext.routes.filter((r) => r.equipement === e);
            const lignes = [routes.length ? destinations(routes, 2) : '', ext.bgp ? `eBGP AS ${ext.bgp}` : '', ext.vrf ? libelleVrf(ext.vrf) : ''].filter(Boolean);
            m.liens.push(lienExterne(ext, ids.get(e), n, lignes.map(protegerTexte).join('\n'), routes.length && routes.every((r) => r.preference > PREFERENCE_DEFAUT)));
        }
    }
    // Liaisons de transit, fusionnées par paire d'équipements (une par VRF dans la configuration)
    const paires = new Map();
    for (const l of an.liaisons) {
        const cle = [l.a, l.b].sort().join('|');
        (paires.get(cle) || paires.set(cle, []).get(cle)).push(l);
    }
    for (const ls of paires.values()) {
        const l = ls[0];
        const aires = [...new Set(ls.map((x) => x.ospf).filter(Boolean))];
        const lignes = [ls.length > 1 ? pluriel(ls.length, 'sous-réseau') : l.cidr, aires.length ? aires.map(texteOspf).join(', ') : ls.some((x) => x.statiques.length) ? 'statique' : '',
            ls.some((x) => x.vrf) ? [...new Set(ls.map((x) => (x.vrf ? x.vrf : 'globale')))].join(', ') : ''].filter(Boolean);
        const [a, b] = ordonner(an, l.a, l.b);
        m.liens.push({ de: ids.get(a), vers: ids.get(b), debut: '', fin: '', texte: lignes.map(protegerTexte).join('\n'), trait: aires.length ? 'epais' : 'plein', longueur: 1 });
    }
    for (const s of an.segments) {
        const n = id(`s_${s.vrf}_${s.cidr}`);
        m.noeuds.push({ id: n, texte: [s.cidr, s.descriptions[0] || '', s.vrf ? libelleVrf(s.vrf) : '', texteOspf(s.ospf)].filter(Boolean).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: cadre(s.zone), classe: null, icone: `${jeu}:vlan` });
        for (const mb of s.membres) m.liens.push({ de: ids.get(mb.equipement), vers: n, debut: '', fin: '', texte: protegerTexte(abregerInterface(mb.interface)), trait: s.ospf ? 'epais' : 'plein', longueur: 1 });
    }
    return m;
}

// Page d'une VRF : équipements de la VRF, liaisons et segments, voisins hors parc et leurs routes, réseaux LAN
function pageVrf(an, vrf, { jeu, lanMax }) {
    const m = nouveauModele('TD');
    const id = idsUniques();
    const ids = new Map();
    const cadres = new Map();
    const cadre = (zone) => {
        if (!cadres.has(zone)) { const g = id(`g_${zone}`); cadres.set(zone, g); m.groupes.push({ id: g, titre: zone, parent: null, sens: null }); }
        return cadres.get(zone);
    };
    const dans = [...an.equipements.values()].filter((eq) => eq.interfaces.some((i) => (i.vrf || '') === vrf) || eq.cfg.routes.some((r) => (r.vrf || '') === vrf));
    for (const z of ZONES) for (const eq of dans.filter((e) => e.zone === z)) {
        const n = id(eq.nom);
        ids.set(eq.nom, n);
        m.noeuds.push({ id: n, texte: lignesEquipement(an, eq, { vrf, lan: false }).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: cadre(z), classe: null, icone: iconeEquipement(jeu, eq) });
        const lan = eq.lan.filter((sr) => sr.vrf === vrf);
        if (lan.length) {
            const nl = id(`lan_${eq.nom}`);
            const lignes = lan.slice(0, lanMax).map((sr) => {
                const mb = sr.membres[0];
                const nom = an.alias?.get(sr.cidr) || mb.description;
                return `${sr.cidr}${nom ? ` ${nom}` : ''}`;
            });
            if (lan.length > lanMax) lignes.push(`… et ${lan.length - lanMax} autres`);
            m.noeuds.push({ id: nl, texte: [`Réseaux LAN de ${eq.nom}`, ...lignes].map(protegerTexte).join('\n'), forme: 'rectangle', groupe: cadre(z), classe: null, icone: null });
            m.liens.push({ de: n, vers: nl, debut: '', fin: '', texte: '', trait: 'pointille', longueur: 1 });
        }
    }
    for (const l of an.liaisons.filter((x) => (x.vrf || '') === vrf)) {
        const [a, b, inverse] = ordonner(an, l.a, l.b);
        const ports = inverse ? `${abregerInterface(l.ifb)} – ${abregerInterface(l.ifa)}` : `${abregerInterface(l.ifa)} – ${abregerInterface(l.ifb)}`;
        const lignes = [l.cidr, ports, texteOspf(l.ospf), l.statiques.length ? destinations(l.statiques, 2) : ''].filter(Boolean);
        m.liens.push({ de: ids.get(a), vers: ids.get(b), debut: '', fin: '', texte: lignes.map(protegerTexte).join('\n'), trait: l.ospf ? 'epais' : 'plein', longueur: 1 });
    }
    for (const s of an.segments.filter((x) => (x.vrf || '') === vrf)) {
        const n = id(`s_${s.cidr}`);
        m.noeuds.push({ id: n, texte: [s.cidr, s.descriptions[0] || '', texteOspf(s.ospf)].filter(Boolean).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: cadre(s.zone), classe: null, icone: `${jeu}:vlan` });
        for (const mb of s.membres) if (ids.has(mb.equipement)) m.liens.push({ de: ids.get(mb.equipement), vers: n, debut: '', fin: '', texte: protegerTexte(`${abregerInterface(mb.interface)} .${mb.ip.split('.')[3]}`), trait: s.ospf ? 'epais' : 'plein', longueur: 1 });
    }
    for (const ext of [...an.externes.values()].filter((e) => (e.vrf || '') === vrf)) {
        const n = id(`x_${ext.nom || ext.ip || ext.interface}`);
        m.noeuds.push({ id: n, texte: texteExterne(ext).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: cadre(ext.zone), classe: null, icone: iconeExterne(jeu, ext) });
        for (const e of ext.equipements) {
            if (!ids.has(e)) continue;
            const routes = ext.routes.filter((r) => r.equipement === e);
            const lignes = [routes.length ? destinations(routes) : '', ext.bgp ? `eBGP AS ${ext.bgp}` : ''].filter(Boolean);
            m.liens.push(lienExterne(ext, ids.get(e), n, lignes.map(protegerTexte).join('\n'), routes.length && routes.every((r) => r.preference > PREFERENCE_DEFAUT)));
        }
    }
    // Routes statiques d'un équipement vers un autre du parc, sans liaison directe : flèche en pointillé
    for (const r of an.statiques.filter((x) => x.vers && (x.vrf || '') === vrf)) {
        if (an.liaisons.some((l) => (l.vrf || '') === vrf && ((l.a === r.equipement && l.b === r.vers) || (l.b === r.equipement && l.a === r.vers)))) continue;
        const deja = m.liens.find((l) => l.de === ids.get(r.equipement) && l.vers === ids.get(r.vers) && l.trait === 'pointille');
        if (deja) continue;
        const routes = an.statiques.filter((x) => x.equipement === r.equipement && x.vers === r.vers && (x.vrf || '') === vrf);
        if (ids.has(r.equipement) && ids.has(r.vers)) m.liens.push({ de: ids.get(r.equipement), vers: ids.get(r.vers), debut: '', fin: '>', texte: protegerTexte(destinations(routes)), trait: 'pointille', longueur: 1 });
    }
    return m;
}

// Page d'une aire OSPF : routeurs de l'aire (ABR, ASBR), adjacences, réseaux annoncés
function pageAire(an, aire, { jeu, lanMax }) {
    const m = nouveauModele('TD');
    const id = idsUniques();
    const ids = new Map();
    const g = id('g_aire');
    m.groupes.push({ id: g, titre: protegerTexte(`Aire ${aireCourte(aire.aire)}${aire.type ? ` (${aire.type})` : ''}`), parent: null, sens: null });
    for (const nom of [...aire.equipements].sort((a, b) => a.localeCompare(b, 'fr'))) {
        const eq = an.equipements.get(nom);
        const n = id(nom);
        ids.set(nom, n);
        const autres = [...eq.aires.keys()].filter((k) => k.startsWith(`${aire.vrf}|`) && k !== `${aire.vrf}|${aire.aire}`).map((k) => aireCourte(k.split('|')[1]));
        const lignes = lignesEquipement(an, eq, { vrf: aire.vrf, lan: false });
        if (autres.length) lignes.push(`aussi aire${autres.length > 1 ? 's' : ''} ${autres.join(', ')}`);
        m.noeuds.push({ id: n, texte: lignes.map(protegerTexte).join('\n'), forme: 'rectangle', groupe: g, classe: null, icone: iconeEquipement(jeu, eq) });
        // Réseaux de l'équipement annoncés dans l'aire sans voisin (interfaces silencieuses ou seules)
        const annonces = eq.interfaces.filter((i) => i.ospf && i.ospf.aire === aire.aire && (i.ospf.vrf || '') === aire.vrf && !i.shutdown)
            .flatMap((i) => i.adresses.map((a) => ({ a, i })))
            .filter(({ a, i }) => a.longueur < 32 && !an.liaisons.some((l) => l.cidr === a.cidr && (l.vrf || '') === (i.vrf || '')) && !an.segments.some((s) => s.cidr === a.cidr && (s.vrf || '') === (i.vrf || '')));
        if (annonces.length) {
            const nl = id(`ann_${nom}`);
            const lignes2 = annonces.slice(0, lanMax).map(({ a, i }) => `${a.cidr}${i.description ? ` ${i.description}` : ''}`);
            if (annonces.length > lanMax) lignes2.push(`… et ${annonces.length - lanMax} autres`);
            m.noeuds.push({ id: nl, texte: [`Réseaux annoncés par ${nom}`, ...lignes2].map(protegerTexte).join('\n'), forme: 'rectangle', groupe: g, classe: null, icone: null });
            m.liens.push({ de: n, vers: nl, debut: '', fin: '', texte: '', trait: 'pointille', longueur: 1 });
        }
    }
    for (const l of an.liaisons.filter((x) => x.ospf === aire.aire && (x.vrf || '') === aire.vrf)) {
        const [a, b, inverse] = ordonner(an, l.a, l.b);
        const ports = inverse ? `${abregerInterface(l.ifb)} – ${abregerInterface(l.ifa)}` : `${abregerInterface(l.ifa)} – ${abregerInterface(l.ifb)}`;
        m.liens.push({ de: ids.get(a), vers: ids.get(b), debut: '', fin: '', texte: [l.cidr, ports].map(protegerTexte).join('\n'), trait: 'epais', longueur: 1 });
    }
    for (const s of an.segments.filter((x) => x.ospf === aire.aire && (x.vrf || '') === aire.vrf)) {
        const n = id(`s_${s.cidr}`);
        m.noeuds.push({ id: n, texte: [s.cidr, s.descriptions[0] || ''].filter(Boolean).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: g, classe: null, icone: `${jeu}:vlan` });
        for (const mb of s.membres) if (ids.has(mb.equipement)) m.liens.push({ de: ids.get(mb.equipement), vers: n, debut: '', fin: '', texte: protegerTexte(abregerInterface(mb.interface)), trait: 'epais', longueur: 1 });
    }
    // Voisins hors parc dont les routes sont redistribuées par un ASBR de l'aire
    for (const ext of an.externes.values()) {
        if ((ext.vrf || '') !== aire.vrf) continue;
        const asbrs = [...ext.equipements].filter((e) => ids.has(e) && an.equipements.get(e).cfg.ospf.some((o) => (o.vrf || '') === aire.vrf && o.importe.includes('static')));
        if (!asbrs.length) continue;
        const n = id(`x_${ext.nom || ext.ip}`);
        m.noeuds.push({ id: n, texte: texteExterne(ext).map(protegerTexte).join('\n'), forme: 'rectangle', groupe: null, classe: null, icone: iconeExterne(jeu, ext) });
        for (const e of asbrs) m.liens.push(lienExterne(ext, ids.get(e), n, protegerTexte(`${destinations(ext.routes.filter((r) => r.equipement === e), 2)}, redistribuées`), true));
    }
    return m;
}

// an : analyserNiveau3(…) ; options : { ensemble, parVrf, parAire, jeu: 'illus'|'picto', lanMax }
// → { pages: [{ nom, code, equipements }], alertes }
export function produirePagesNiveau3(an, options = {}) {
    const { ensemble = true, parVrf = true, parAire = true, jeu = 'illus', lanMax = 12, alias = new Map() } = options;
    an.alias = alias;
    const alertes = [];
    const pages = [];
    const ajouter = (nom, modele) => pages.push({ nom, code: ecrirePage(modele, alertes, nom), equipements: modele.noeuds.length });
    if (!an.equipements.size) return { pages, alertes };
    if (ensemble) ajouter(nomPage('vue d\'ensemble WAN, MAN, LAN'), pageEnsemble(an, { jeu }));
    if (parVrf) for (const vrf of an.vrfs) {
        const m = pageVrf(an, vrf, { jeu, lanMax });
        if (m.noeuds.length) ajouter(nomPage(libelleVrf(vrf)), m);
    }
    if (parAire) for (const a of an.aires) ajouter(nomPage(`OSPF aire ${aireCourte(a.aire)}${a.vrf ? ` (${libelleVrf(a.vrf)})` : ''}`), pageAire(an, a, { jeu, lanMax }));
    return { pages, alertes };
}

// Réseau de niveau 3 enregistré avec le document (« Bout en bout ») : équipements du parc et voisins hors parc,
// liaisons de transit (le sous-réseau et les interfaces sur le lien)
export function topologieNiveau3(an) {
    const equipements = [...an.equipements.values()].map((e) => ({ cle: e.nom.toLowerCase(), nom: e.nom, icone: iconeEquipement('picto', e), passage: true }));
    const liaisons = an.liaisons.map((l) => ({ a: l.a.toLowerCase(), b: l.b.toLowerCase(), ports: `${abregerInterface(l.ifa)} – ${abregerInterface(l.ifb)} (${l.cidr})` }));
    return { equipements, liaisons };
}

