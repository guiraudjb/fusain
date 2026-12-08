// Tests de logique, sans navigateur :  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELES } from '../js/modeles.js';
import { editeurPour } from '../js/diagrammes/index.js';
import { typeDiagramme, nettoyerCode, nomFichierSur, nomEnregistrementSur, decoderCss, cssExterieur } from '../js/securite.js';
import { lireJson, serialiser } from '../js/fichier.js';
import { nouveauDocument } from '../js/etat.js';
import logigramme from '../js/diagrammes/logigramme.js';

test('aller-retour code → modèle → code stable pour chaque modèle éditable', () => {
    let n = 0;
    for (const m of MODELES) {
        const editeur = editeurPour(typeDiagramme(m.code));
        if (!editeur) continue;
        n += 1;
        const une = editeur.ecrire(editeur.analyser(m.code));
        const deux = editeur.ecrire(editeur.analyser(une));
        assert.equal(deux, une, `réécriture instable : ${m.id}`);
    }
    assert.ok(n >= 6);
});

test('logigramme : écritures de liens et de formes', () => {
    const m = logigramme.analyser(`graph LR
    A[Début] --> B{Choix}
    B -- oui --> C((Fin))
    B -.->|non| D[(Base)]
    C ==> E & F
    G --o H
    I <--> J
    subgraph zone [Ma zone]
        direction TB
        K --- L
    end
    style A fill:#fff,stroke:#000
    classDef rouge fill:#f00
    click A callback`);
    assert.equal(m.sens, 'LR');
    assert.deepEqual(m.liens.map((l) => [l.de, l.vers, l.trait, l.fin, l.texte]), [
        ['A', 'B', 'plein', '>', ''], ['B', 'C', 'plein', '>', 'oui'], ['B', 'D', 'pointille', '>', 'non'],
        ['C', 'E', 'epais', '>', ''], ['C', 'F', 'epais', '>', ''], ['G', 'H', 'plein', 'o', ''],
        ['I', 'J', 'plein', '>', ''], ['K', 'L', 'plein', '', ''],
    ]);
    assert.equal(m.liens[6].debut, '<');
    assert.equal(m.noeuds.find((n) => n.id === 'D').forme, 'cylindre');
    assert.equal(m.noeuds.find((n) => n.id === 'K').groupe, 'zone');
    assert.equal(m.groupes[0].sens, 'TD');
    const code = logigramme.ecrire(m);
    assert.ok(!code.includes('click'), 'les interactions sont retirées');
    assert.ok(code.includes('classDef rouge fill:#f00'));
    assert.equal(logigramme.ecrire(logigramme.analyser(code)), code);
});

test('logigramme : un libellé ne peut pas injecter d\'instruction', () => {
    const m = logigramme.analyser('flowchart TD\n    A[x]');
    logigramme.renommer(m, 'n:A', 'a"] --> Z\nclick A href "javascript:alert(1)"');
    const code = logigramme.ecrire(m);
    const relu = logigramme.analyser(code);
    assert.equal(relu.noeuds.length, 1);
    assert.equal(relu.liens.length, 0);
    assert.equal(code.split('\n').filter((l) => l.trim()).length, 2);
});

test('logigramme : écriture non gérée → bascule en code seul', () => {
    assert.throws(() => logigramme.analyser('flowchart LR\n    A@{ shape: cyl } --> B'), /pas gérée/);
});

test('directives : seules les clés sans risque sont conservées', () => {
    const code = nettoyerCode(`%%{init: {'securityLevel':'loose','theme':'forest','themeCSS':'*{x:y}','flowchart':{'htmlLabels':true,'curve':'basis'},'themeVariables':{'primaryColor':'#ff0000','x':'url(http://e.vil/a)'}}}%%\nflowchart LR\n A-->B`);
    assert.ok(!/securityLevel|htmlLabels|themeCSS|url\(/.test(code));
    assert.ok(code.includes('"curve":"basis"') && code.includes('"primaryColor":"#ff0000"'));
    assert.ok(!nettoyerCode('%%{init: pas du json}%%\npie').includes('%%{'));
    assert.equal(nettoyerCode('---\ntitle: Mon titre\nconfig:\n  securityLevel: loose\n---\npie'), '---\ntitle: Mon titre\n---\npie');
});

test('fichier : aller-retour et refus des entrées hostiles', () => {
    const doc = nouveauDocument(MODELES[0].code);
    const texte = serialiser(doc);
    assert.deepEqual(lireJson(texte).pages[0].code, doc.pages[0].code);
    const refuse = (modif, motif) => {
        const o = JSON.parse(texte);
        modif(o);
        assert.throws(() => lireJson(JSON.stringify(o)), motif);
    };
    refuse((o) => { o.pages[0].inconnu = 1; }, /Champ inconnu/);
    refuse((o) => { o.format = 'autre'; }, /pas un document FUSAIN/);
    refuse((o) => { o.formatVersion = 99; }, /plus récente/);
    refuse((o) => { o.pages[0].format = 'A0'; }, /non reconnue/);
    refuse((o) => { o.pages[0].margesMm = '15'; }, /hors limites/);
    refuse((o) => { o.pages[0].code = 'x'.repeat(50001); }, /trop long/);
    refuse((o) => { o.pages = []; }, /aucune page/);
    refuse((o) => { o.pages.push({ ...o.pages[0] }); }, /en double/);
    assert.throws(() => lireJson(texte.replace('"format": "fusain",', '"format": "fusain", "__proto__": {"a": 1},')), /interdits/);
    assert.throws(() => lireJson('{'), /JSON valide/);
    // Un fichier de la version 1 du format (sans sous-titre ni description) reste lisible
    const ancien = JSON.parse(texte);
    ancien.formatVersion = 1;
    delete ancien.pages[0].sousTitre;
    delete ancien.pages[0].description;
    const relu = lireJson(JSON.stringify(ancien));
    assert.equal(relu.formatVersion, 4);
    assert.equal(relu.pages[0].sousTitre, '');
    assert.equal(relu.pages[0].description, '');
});

test('analyse statique : aucune écriture HTML ni exécution dynamique dans le code de FUSAIN', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const INTERDITS = [/\.innerHTML\s*=/, /\.outerHTML\s*=/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new\s+Function\s*\(/, /setTimeout\s*\(\s*['"`]/, /setInterval\s*\(\s*['"`]/, /\son[a-z]+\s*=\s*["']/];
    const fichiers = [...readdirSync('js').filter((f) => f.endsWith('.js')).map((f) => `js/${f}`), ...readdirSync('js/diagrammes').map((f) => `js/diagrammes/${f}`), 'sw.js'];
    for (const f of fichiers) {
        const code = readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
        for (const motif of INTERDITS) assert.ok(!motif.test(code), `${f} contient une construction interdite : ${motif}`);
    }
    const html = readFileSync('index.html', 'utf8');
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'aucun script en ligne dans index.html');
    assert.ok(!/\son[a-z]+\s*=/.test(html.replace(/<meta[^>]*>/g, '')), 'aucun gestionnaire en ligne dans index.html');
    assert.ok(/require-trusted-types-for 'script'/.test(html) && /script-src 'self';/.test(html));
});

test('noms de fichiers nettoyés', () => {
    assert.equal(nomFichierSur('Été 2026 / ../../etc'), 'Ete-2026-etc');
    assert.equal(nomFichierSur('///'), 'document');
});

// ---------- Éditeurs ajoutés en 0.6.0 ----------

// Types arrivés avec Mermaid 12.3 et PlantUML : modèle et aide à la syntaxe, édition en code (ou conversion en un clic pour PlantUML)
// Depuis la 0.26.0, tous les types proposés ont un éditeur visuel ; la liste reste pour un futur type « code seul »
const EN_CODE_SEULEMENT = new Set([]);
test('tous les modèles proposés ont un éditeur visuel', () => {
    for (const m of MODELES) {
        const type = typeDiagramme(m.code);
        if (EN_CODE_SEULEMENT.has(type)) assert.ok(SYNTAXES[type], `sans aide à la syntaxe : ${m.id}`);
        else assert.ok(editeurPour(type), `sans éditeur : ${m.id}`);
    }
});

test('C4 dynamique et déploiement : nœuds de déploiement relus et réécrits à l\'identique', () => {
    const c4 = editeurPour('C4Deployment');
    assert.equal(c4, editeurPour('C4Dynamic'));
    const code = 'C4Deployment\n    Deployment_Node(poste, "Poste", "Navigateur web", "Poste de l\'usager") {\n        Container(web, "Portail", "HTML")\n    }\n    Deployment_Node(dc, "Centre") {\n        ContainerDb(db, "Base", "PostgreSQL")\n    }\n    Rel(web, db, "Lit")\n';
    assert.equal(c4.ecrire(c4.analyser(code)), code);
    for (const m of MODELES.filter((x) => /^C4(Dynamic|Deployment)/.test(x.code))) {
        assert.equal(c4.ecrire(c4.analyser(m.code)), c4.ecrire(c4.analyser(c4.ecrire(c4.analyser(m.code)))), m.id);
    }
});

test('historique de versions : une opération que Mermaid refuserait n\'est jamais écrite', () => {
    const editeur = editeurPour('gitGraph');
    const modele = editeur.analyser('gitGraph\n    commit id: "a"\n    branch x\n    commit id: "b"\n    checkout main\n    merge x\n');
    // supprimer la branche emporte son commit et sa fusion
    editeur.supprimer(modele, 'b:x');
    assert.equal(editeur.ecrire(modele), 'gitGraph\n    commit id: "a"\n    checkout main\n');
    // une branche qui pointe sur le même commit que main n'a rien à fusionner
    const memeTete = editeur.analyser('gitGraph\n    commit id: "a"\n    branch y\n    checkout main\n');
    assert.equal(editeur.relier(memeTete, 'b:y', 'b:main'), null);
    assert.equal(memeTete.ops.length, 3);
    // un libellé de commit reste unique
    const deux = editeur.analyser('gitGraph\n    commit id: "a"\n    commit id: "b"\n');
    editeur.renommer(deux, 'c:1', 'a');
    assert.ok(editeur.ecrire(deux).includes('commit id: "b"'));
});

test('diagramme de flux : ni circuit, ni accent, ni schéma vide', () => {
    const editeur = editeurPour('sankey');
    const modele = editeur.analyser('sankey-beta\n\nA,B,10\nB,C,5\n');
    assert.equal(editeur.relier(modele, 'n:2', 'n:0'), null, 'C → A fermerait un circuit');
    editeur.renommer(modele, 'n:0', 'Santé "publique"');
    assert.ok(editeur.ecrire(modele).includes('"Sante ""publique""",B,10'));
    editeur.supprimer(modele, 'l:0');
    editeur.supprimer(modele, 'l:0');
    assert.equal(modele.flux.length, 1);
});

test('structure de paquet : les positions suivent les tailles', () => {
    const editeur = editeurPour('packet');
    const modele = editeur.analyser('packet-beta\n    0-3: "a"\n    4-7: "b"\n    +8: "c"\n');
    modele.champs[0].bits = 1;
    assert.equal(editeur.ecrire(modele), 'packet-beta\n    0: "a"\n    1-4: "b"\n    5-12: "c"\n');
    assert.throws(() => editeur.analyser('packet-beta\n    0-3: "a"\n    8-9: "trou"\n'), /pas gérée/);
});

test('écritures avancées des nouveaux types → code seul', () => {
    for (const code of [
        'classDiagram\n    class A~T~\n',
        'classDiagram\n    note for A "x"\n',
        'erDiagram\n    A 1 to many B : x\n',
        'architecture-beta\n    junction j\n',
        'gitGraph\n    commit id: "a"\n    cherry-pick id: "a"\n',
        'xychart-beta\n    x-axis 0 --> 10\n    line [1, 2]\n',
        'journey\n    une ligne sans note\n',
    ]) assert.throws(() => editeurPour(typeDiagramme(code)).analyser(code), /pas gérée/, code);
});

// ---------- Éditeurs ajoutés en 0.7.0 ----------

test('C4 et blocs : ni limite ni groupe vides, toujours un élément', () => {
    const c4 = editeurPour('C4Container');
    assert.equal(c4, editeurPour('C4Context'));
    const modele = c4.analyser('C4Context\n    Boundary(b, "B") {\n        System(s, "S")\n    }\n    Person(p, "P")\n    Rel(p, s, "x")\n');
    c4.supprimer(modele, 'n:s');
    assert.equal(c4.ecrire(modele), 'C4Context\n    Person(p, "P")\n');
    c4.supprimer(modele, 'n:p');
    assert.equal(modele.items.length, 1);

    const blocs = editeurPour('block');
    const b = blocs.analyser('block-beta\n    a["A"]\n    block:g\n        c["C"]\n    end\n    a --> c\n');
    blocs.supprimer(b, 'n:c');
    assert.equal(blocs.ecrire(b), 'block-beta\n    a["A"]\n');
    blocs.supprimer(b, 'n:a');
    assert.equal(b.enfants.length, 1);
});

test('radar : valeurs nommées remises dans l\'ordre des axes, valeurs négatives refusées', () => {
    const radar = editeurPour('radar');
    const modele = radar.analyser('radar-beta\n    axis a, b, c\n    curve x{ c: 3, a: 1, b: 2 }\n');
    assert.deepEqual(modele.courbes[0].valeurs, [1, 2, 3]);
    radar.renommer(modele, 'v:0.1', '-4');
    assert.deepEqual(modele.courbes[0].valeurs, [1, 2, 3]);
    radar.supprimer(modele, 'c:0');
    assert.equal(radar.ecrire(modele), 'radar-beta\n    axis b, c\n    curve x{2, 3}\n');
});

test('exigences : les relations suivent le renommage, les deux écritures de flèche se lisent', () => {
    const editeur = editeurPour('requirementDiagram');
    const modele = editeur.analyser('requirementDiagram\n    requirement r1 {\n    id: 1\n    }\n    element e1 {\n    type: x\n    }\n    r1 <- satisfies - e1\n');
    assert.deepEqual(modele.relations[0], { de: 'e1', vers: 'r1', type: 'satisfies' });
    editeur.renommer(modele, 'n:0', 'Temps de réponse');
    assert.ok(editeur.ecrire(modele).includes('e1 - satisfies -> "Temps de réponse"'));
});

// ---------- Éditeurs ajoutés en 0.8.0 ----------

test('treemap : une case qui en reçoit d\'autres devient une rubrique, la hiérarchie se relit', () => {
    const editeur = editeurPour('treemap');
    const modele = editeur.analyser('treemap-beta\n"A"\n    "f": 4\n"g": 2\n');
    assert.equal(editeur.relier(modele, 't:1', 't:0.0'), 't:0.0.0');
    assert.equal(editeur.ecrire(modele), 'treemap-beta\n"A"\n    "f"\n        "g": 2\n');
    // ranger une rubrique dans l'une de ses propres cases est refusé
    assert.equal(editeur.relier(modele, 't:0', 't:0.0.0'), null);
    assert.throws(() => editeur.analyser('treemap-beta\n"A": 3\n    "f": 4\n'), /pas gérée/);
});

test('ZenUML : blocs imbriqués relus à l\'identique, renommage d\'un participant propagé', () => {
    const editeur = editeurPour('zenuml');
    const code = 'zenuml\n    @Actor A\n    A->B.traiter(x) {\n        if (ok) {\n            B->A: oui\n        } else {\n            B->A: non\n        }\n        return fin\n    }\n';
    const modele = editeur.analyser(code);
    assert.equal(editeur.ecrire(modele), code);
    assert.deepEqual(editeur.elements(modele).map((e) => e.cle), ['p:0', 'p:1', 'i:0', 'i:0.0.0', 'i:0.0.0.0.0', 'k:0.0.0.1', 'i:0.0.0.1.0', 'i:0.0.1']);
    editeur.renommer(modele, 'p:1', 'Service de paie');
    assert.ok(editeur.ecrire(modele).includes('A->"Service de paie".traiter(x) {') && editeur.ecrire(modele).includes('"Service de paie"->A: non'));
    assert.throws(() => editeur.analyser('zenuml\n    A->B.m() {\n        x = B->C.n()\n    }\n'), /pas gérée/);
});

// ---------- Diapositives de texte (0.9.0) ----------

test('diapositive : format lu et réécrit à l\'identique, textes sans effet sur la structure', async () => {
    const { DISPOSITIONS, codeInitial } = await import('../js/diagrammes/diapo.js');
    const editeur = editeurPour('diapo');
    for (const id of Object.keys(DISPOSITIONS)) assert.equal(editeur.ecrire(editeur.analyser(codeInitial(id))), codeInitial(id), id);
    const modele = editeur.analyser('diapo sommaire\ntitre: SOMMAIRE\n- A | a\n- B | b\n');
    // un retour à la ligne devient <br>, une barre verticale ne crée pas de champ
    editeur.renommer(modele, 'e:0.1', 'ligne 1\nligne 2 | intrus');
    editeur.renommer(modele, 'c:titre', 'x\n- faux élément');
    const code = editeur.ecrire(modele);
    assert.equal(code, 'diapo sommaire\ntitre: x<br>- faux élément\n- A | ligne 1<br>ligne 2 / intrus\n- B | b\n');
    assert.equal(editeur.analyser(code).items.length, 2);
    assert.throws(() => editeur.analyser('diapo inconnue\n'), /mise en page/);
    assert.throws(() => editeur.analyser('diapo titre\ncouleur: rouge\n'), /champ inconnu/);
});

test('diapositive libre : un paragraphe ne peut pas devenir un titre, une puce ou un tableau', () => {
    const editeur = editeurPour('diapo');
    const modele = editeur.analyser('diapo libre\n# Titre\nTexte\n- puce\n| a | b |\n');
    assert.deepEqual(modele.blocs.map((b) => b.t), ['h2', 'p', 'li', 'ligne']);
    editeur.renommer(modele, 'b:1', '# pas un titre');
    const relu = editeur.analyser(editeur.ecrire(modele));
    assert.deepEqual(relu.blocs.map((b) => [b.t, b.texte])[1], ['p', '# pas un titre']);
    // changer de mise en page conserve le titre
    assert.equal(typeDiagramme(editeur.ecrire(relu)), 'diapo');
});

test('chaque icône utilisée par un bouton est embarquée', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const lister = (dossier) => readdirSync(dossier, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lister(`${dossier}/${e.name}`) : [`${dossier}/${e.name}`]));
    const racine = (await import('node:url')).fileURLToPath(new URL('..', import.meta.url));
    const embarquees = new Set(lister(`${racine}libs/dsfr-v1.15.4/icons`).map((f) => f.split('/').pop().replace(/^fr--/, '').replace(/\.svg$/, '')));
    const absentes = new Set();
    for (const fichier of lister(`${racine}js`)) for (const m of readFileSync(fichier, 'utf8').matchAll(/icone: '([a-z0-9-]+-(?:line|fill))'/g)) if (!embarquees.has(m[1])) absentes.add(`${m[1]} (${fichier.split('/js/')[1]})`);
    assert.deepEqual([...absentes], []);
});

// ---------- Icônes du DSFR (0.10.0) ----------

test('jeu d\'icônes du DSFR : 1 038 icônes, noms uniques, tracés sans autre contenu', async () => {
    const { readFileSync } = await import('node:fs');
    const jeu = JSON.parse(readFileSync(new URL('../libs/dsfr-v1.15.4/icones-dsfr.json', import.meta.url), 'utf8'));
    const noms = Object.values(jeu.categories).flatMap((c) => Object.keys(c));
    assert.equal(noms.length, 1038);
    assert.equal(new Set(noms).size, noms.length);
    for (const categorie of Object.values(jeu.categories)) for (const [nom, trace] of Object.entries(categorie)) assert.ok(/^[a-z0-9-]+$/.test(nom) && /^[MmLlHhVvCcSsQqTtAaZz0-9eE\s,.+-]+$/.test(trace), nom);
    // une icône du DSFR se lit et se réécrit dans un schéma d'architecture
    const editeur = editeurPour('architecture');
    const code = 'architecture-beta\n    service a(dsfr:user-line)[Usager]\n    service b(blank)[B]\n';
    assert.equal(editeur.ecrire(editeur.analyser(code)), code);
});

// ---------- Icônes illustrées (0.11.0) ----------

test('icônes illustrées : index cohérent, empreintes exactes, images PNG seulement', async () => {
    const { readFileSync } = await import('node:fs');
    const { createHash } = await import('node:crypto');
    const dossier = new URL('../icones/illustrees/', import.meta.url);
    const { themes } = JSON.parse(readFileSync(new URL('index.json', dossier), 'utf8'));
    const ids = themes.flatMap((t) => t.icones.map(([id]) => id));
    assert.ok(ids.length >= 293);
    assert.equal(new Set(ids).size, ids.length);
    for (const theme of themes) {
        const brut = readFileSync(new URL(theme.fichier, dossier));
        assert.equal(`sha384-${createHash('sha384').update(brut).digest('base64')}`, theme.integrite, theme.id);
        const { icones } = JSON.parse(brut.toString('utf8'));
        assert.deepEqual(Object.keys(icones), theme.icones.map(([id]) => id));
        for (const [id, png] of Object.entries(icones)) {
            assert.ok(/^[a-z0-9-]+$/.test(id) && /^[A-Za-z0-9+/]+=*$/.test(png), id);
            // signature d'un fichier PNG
            assert.equal(Buffer.from(png.slice(0, 12), 'base64').subarray(0, 8).toString('hex'), '89504e470d0a1a0a', id);
        }
    }
    const editeur = editeurPour('architecture');
    const code = 'architecture-beta\n    service a(illus:routeur)[Routeur]\n';
    assert.equal(editeur.ecrire(editeur.analyser(code)), code);
});

// ---------- Pictogrammes en noir et blanc et modèles de réseaux (0.17.0) ----------

test('pictogrammes : formes simples, valeurs numériques, couleurs noir et blanc, empreinte exacte', async () => {
    const { readFileSync } = await import('node:fs');
    const { createHash } = await import('node:crypto');
    const brut = readFileSync(new URL('../icones/pictogrammes.json', import.meta.url));
    const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const empreinte = page.match(/id="fusain-pictogrammes" href="\.\/icones\/pictogrammes\.json" integrity="([^"]+)"/)[1];
    assert.equal(`sha384-${createHash('sha384').update(brut).digest('base64')}`, empreinte);
    const { categories, icones } = JSON.parse(brut.toString('utf8'));
    assert.ok(Object.keys(icones).length >= 50);
    for (const [id, icone] of Object.entries(icones)) {
        assert.ok(/^[a-z0-9-]+$/.test(id) && icone.nom && categories[icone.categorie], id);
        for (const [balise, attrs] of icone.elements) {
            assert.ok(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'].includes(balise), `${id} ${balise}`);
            for (const [k, v] of Object.entries(attrs)) {
                if (k === 'fill' || k === 'stroke') assert.ok(['none', '#161616', '#ffffff'].includes(v), `${id} ${k}=${v}`);
                else assert.ok(/^[0-9MmLlHhVvCcSsQqTtAaZz\s,.+-]+$/.test(v), `${id} ${k}=${v}`);
            }
        }
    }
});

test('pictogrammes : admis par le filtre, relus à l\'identique dans l\'architecture, le logigramme et les diapositives', () => {
    const filtre = nettoyerCode('flowchart LR\n    a@{ icon: "picto:routeur", label: "R", pos: "b" }\n    b@{ icon: "logos:aws", label: "X" }\n');
    assert.match(filtre, /icon: "picto:routeur"/);
    assert.doesNotMatch(filtre, /logos:aws/);
    const archi = 'architecture-beta\n    service a(picto:pare-feu)[Pare-feu]\n';
    assert.equal(editeurPour('architecture').ecrire(editeurPour('architecture').analyser(archi)), archi);
    const logi = 'flowchart LR\n    a@{ icon: "picto:routeur", label: "Routeur", pos: "b" }\n    b["B"]\n    a --> b\n';
    assert.equal(logigramme.ecrire(logigramme.analyser(logi)), logi);
    const diapo = editeurPour('diapo');
    const modele = diapo.analyser('diapo chiffres\n- [picto:vlan] 12 | VLAN\n- 7 | Sites\n');
    assert.equal(modele.items[0].icone, 'picto:vlan');
});

test('modèles de réseaux : rubrique dédiée, code relu à l\'identique par l\'éditeur d\'architecture', () => {
    const reseaux = MODELES.filter((m) => m.categorie === 'reseaux');
    assert.deepEqual(reseaux.map((m) => m.id), ['reseau-physique', 'reseau-logique', 'reseau-logique-illustre', 'reseau-sites']);
    const editeur = editeurPour('architecture');
    for (const m of reseaux) assert.equal(editeur.ecrire(editeur.analyser(m.code)), m.code, m.id);
});

// ---------- Icônes dans le logigramme et les diapositives (0.12.0) ----------

test('logigramme : étape-icône relue à l\'identique, seules les icônes embarquées franchissent le filtre', () => {
    const code = 'flowchart LR\n    a@{ icon: "illus:serveur", label: "Serveur #quot;A#quot; }", pos: "b" }\n    b["B"]\n    a --> b\n';
    const modele = logigramme.analyser(code);
    assert.equal(modele.noeuds[0].icone, 'illus:serveur');
    assert.equal(modele.noeuds[0].texte, 'Serveur "A" }');
    assert.equal(logigramme.ecrire(modele), code);
    assert.throws(() => logigramme.analyser('flowchart LR\n    a@{ icon: "fa:user", label: "x", pos: "b" }\n'), /pas gérée/);
    const filtre = nettoyerCode('flowchart LR\n A@{ label: "}", img: "https://exemple.invalid/i.png", icon: "fa:user" } --> B@{ icon: "dsfr:user-line", label: "ok", pos: "b" }');
    assert.ok(!/img|fa:user|exemple\.invalid/.test(filtre) && filtre.includes('icon: "dsfr:user-line"'), filtre);
});

test('diapositive : icône d\'un élément et bloc icône, sans confusion avec un texte entre crochets', () => {
    const editeur = editeurPour('diapo');
    const code = 'diapo chiffres\n- [illus:equipe] 42 | Agents\n- 7 | Sites\n';
    const modele = editeur.analyser(code);
    assert.equal(modele.items[0].icone, 'illus:equipe');
    assert.deepEqual([...modele.items[0]], ['42', 'Agents']);
    assert.equal(editeur.ecrire(modele), code);
    // un texte saisi qui ressemble à une icône reste un texte
    editeur.renommer(modele, 'e:1.0', '[dsfr:user-line] 7');
    const relu = editeur.analyser(editeur.ecrire(modele));
    assert.equal(relu.items[1].icone, '');
    assert.equal(relu.items[1][0], '[dsfr:user-line] 7');
    // une mise en page sans icône lit les crochets comme du texte
    assert.equal(editeur.analyser('diapo texte-colonnes\n- [dsfr:user-line] x\n').items[0][0], '[dsfr:user-line] x');
    const libre = editeur.analyser('diapo libre\n[dsfr:flag-line]\nTexte\n');
    assert.deepEqual(libre.blocs.map((b) => [b.t, b.texte]), [['icone', 'dsfr:flag-line'], ['p', 'Texte']]);
    editeur.renommer(libre, 'b:0', '<script>');
    editeur.renommer(libre, 'b:1', '[illus:serveur]');
    assert.deepEqual(editeur.analyser(editeur.ecrire(libre)).blocs.map((b) => [b.t, b.texte]), [['icone', 'dsfr:flag-line'], ['p', '[illus:serveur]']]);
});

// ---------- Import d'un réseau (exports IMC, API, LLDP fictifs : Documentation/exemples-reseau/) ----------
import * as reseau from '../js/reseau.js';
import { readFileSync as lireFichierReseau } from 'node:fs';
import { fileURLToPath as cheminReseau } from 'node:url';

const exportReseau = async (nom, champs) => reseau.tableau(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL(`../Documentation/exemples-reseau/${nom}`, import.meta.url))))), champs);
const relireToutes = (pages) => {
    for (const p of pages) {
        const m = logigramme.analyser(p.code);
        assert.equal(logigramme.ecrire(m), p.code, `page instable : ${p.nom}`);
    }
};

test('réseau : commutateur et périphériques (trois colonnes), agrégats en trait épais', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/commutateur-serveurs.csv', import.meta.url))))));
    assert.equal(lu.entete, true);
    assert.equal(lu.lignes.length, 5);
    const { pages, commutateurs, equipements } = reseau.produirePagesCommutateurs(lu, { jeu: 'picto' });
    assert.deepEqual([pages.length, commutateurs, equipements], [1, 1, 6]);
    assert.equal(pages[0].nom, 'Commutateur SW-SALLE-SERVEURS');
    const code = pages[0].code;
    assert.match(code, /icon: "picto:commutateur", label: "SW-SALLE-SERVEURS"/);
    assert.match(code, /icon: "picto:serveur", label: "SRV-COMPTA-01"/);
    assert.match(code, /===\|"Bridge-Aggregation100"\| e_SRV_COMPTA_01/, 'agrégat en trait épais');
    assert.match(code, /---\|"G1\/0\/48"\| e_SRV_MESSAGERIE/, 'lien simple en trait plein');
    assert.match(reseau.produirePagesCommutateurs(lu, { abreger: true }).pages[0].code, /\|"BAGG101"\|/);
    assert.doesNotMatch(reseau.produirePagesCommutateurs(lu, { liens: false }).pages[0].code, /\|"/);
    relireToutes(pages);
});

test('réseau : 48 serveurs sous un commutateur → répartis en rangées de 7', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/commutateur-48-serveurs.csv', import.meta.url))))));
    assert.equal(lu.lignes.length, 48);
    assert.ok(lu.lignes.some((l) => l.peripherique === 'SRV "PROD" #1'), 'champ CSV entre guillemets');
    const [page] = reseau.produirePagesCommutateurs(lu).pages;
    const m = logigramme.analyser(page.code);
    assert.equal(m.sens, 'TD');
    assert.equal(reseau.colonnesRangees(48), 7);
    const invisibles = m.liens.filter((l) => l.trait === 'invisible');
    assert.equal(invisibles.length, 41, 'chaque serveur sous celui de la rangée du dessus');
    const id = (nom) => m.noeuds.find((n) => n.texte === nom).id;
    assert.ok(invisibles.some((l) => l.de === id('SRV-WEB-01') && l.vers === id('SRV-AD-02')), '1er au-dessus du 8e');
    assert.equal(m.liens.filter((l) => l.trait === 'epais').length, 12);
    assert.equal(m.liens.filter((l) => l.trait === 'plein').length, 36);
    assert.equal(logigramme.ecrire(m), page.code);
    // Sur une seule rangée ou en colonne : aucun lien invisible
    for (const sens of ['TD', 'LR']) assert.doesNotMatch(reseau.produirePagesCommutateurs(lu, { sens }).pages[0].code, /~~~/);
    assert.match(reseau.produirePagesCommutateurs(lu, { sens: 'LR' }).pages[0].code, /^flowchart LR/);
    // À droite en plusieurs colonnes : LR et les mêmes liens invisibles (7 serveurs par colonne)
    const col = logigramme.analyser(reseau.produirePagesCommutateurs(lu, { sens: 'colonnes' }).pages[0].code);
    assert.equal(col.sens, 'LR');
    assert.equal(col.liens.filter((l) => l.trait === 'invisible').length, 41);
    // Nom du lien sous le nom du serveur : plus de texte sur les traits
    const sous = logigramme.analyser(reseau.produirePagesCommutateurs(lu, { placeLien: 'peripherique' }).pages[0].code);
    assert.equal(sous.noeuds.find((n) => n.texte.startsWith('SRV-WEB-01')).texte, 'SRV-WEB-01\nBridge-Aggregation101');
    assert.equal(sous.noeuds.find((n) => n.texte.startsWith('SRV-WEB-02')).texte, 'SRV-WEB-02\nG1/0/2');
    assert.ok(sous.liens.every((l) => !l.texte), 'aucun nom sur les traits');
    assert.equal(logigramme.ecrire(sous), reseau.produirePagesCommutateurs(lu, { placeLien: 'peripherique' }).pages[0].code);
    // Peu de périphériques : pas de rangées
    assert.doesNotMatch(reseau.produirePagesCommutateurs({ lignes: lu.lignes.slice(0, 12) }).pages[0].code, /~~~/);
});

test('réseau : 48 serveurs répartis sur plusieurs pages, par nombre et par type de lien', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/commutateur-48-serveurs.csv', import.meta.url))))));
    const compte = (p) => logigramme.analyser(p.code).noeuds.length - 1;
    const parNombre = reseau.produirePagesCommutateurs(lu, { parPage: 24 }).pages;
    assert.deepEqual(parNombre.map((p) => p.nom), ['Commutateur SW-SALLE-SERVEURS-01 (1/2) : périphériques 1 à 24 sur 48', 'Commutateur SW-SALLE-SERVEURS-01 (2/2) : périphériques 25 à 48 sur 48']);
    assert.deepEqual(parNombre.map(compte), [24, 24]);
    assert.match(parNombre[0].code, /label: "SRV-WEB-01"/);
    assert.match(parNombre[1].code, /label: "SRV-NTP-01"/);
    assert.match(parNombre[0].code, /~~~/, 'rangées dans chaque page');
    const parType = reseau.produirePagesCommutateurs(lu, { parType: true }).pages;
    assert.deepEqual(parType.map((p) => p.nom), ['Commutateur SW-SALLE-SERVEURS-01 — agrégats', 'Commutateur SW-SALLE-SERVEURS-01 — liens simples']);
    assert.deepEqual(parType.map(compte), [12, 36]);
    assert.doesNotMatch(parType[0].code, /---\|/, 'seulement des traits épais');
    assert.doesNotMatch(parType[1].code, /===\|/, 'seulement des traits pleins');
    const lesDeux = reseau.produirePagesCommutateurs(lu, { parType: true, parPage: 16 }).pages;
    assert.deepEqual(lesDeux.map(compte), [12, 16, 16, 4]);
    assert.equal(lesDeux[3].nom, 'Commutateur SW-SALLE-SERVEURS-01 — liens simples (3/3) : périphériques 33 à 36 sur 36');
    for (const p of [...parNombre, ...parType, ...lesDeux]) assert.equal(logigramme.ecrire(logigramme.analyser(p.code)), p.code);
    // Sans découpage : une seule page
    assert.equal(reseau.produirePagesCommutateurs(lu, { parPage: 0 }).pages.length, 1);
});

test('réseau : tri des périphériques par nom de lien (ordre naturel) ou par nom de serveur', () => {
    const l = (lien, peripherique) => ({ commutateur: 'SW1', lien, peripherique });
    // Fichier trié alphabétiquement sur le lien (G1/0/10 avant G1/0/2), comme un export d'équipement
    const lignes = [l('Bridge-Aggregation10', 'SRV-D'), l('Bridge-Aggregation9', 'SRV-A'), l('G1/0/10', 'srv-b'), l('G1/0/2', 'SRV-E'), l('G1/0/9', 'SRV-C')];
    const ordre = (tri, cle) => reseau.trierLignes(lignes, tri).map((x) => x[cle]);
    assert.deepEqual(ordre('fichier', 'lien'), lignes.map((x) => x.lien));
    assert.deepEqual(ordre('lien', 'lien'), ['Bridge-Aggregation9', 'Bridge-Aggregation10', 'G1/0/2', 'G1/0/9', 'G1/0/10']);
    assert.deepEqual(ordre('lien-inverse', 'lien'), ['G1/0/10', 'G1/0/9', 'G1/0/2', 'Bridge-Aggregation10', 'Bridge-Aggregation9']);
    assert.deepEqual(ordre('type', 'lien'), ['Bridge-Aggregation9', 'Bridge-Aggregation10', 'G1/0/2', 'G1/0/9', 'G1/0/10']);
    assert.deepEqual(ordre('peripherique', 'peripherique'), ['SRV-A', 'srv-b', 'SRV-C', 'SRV-D', 'SRV-E'], 'sans tenir compte de la casse');
    assert.deepEqual(ordre('peripherique-inverse', 'peripherique'), ['SRV-E', 'SRV-D', 'SRV-C', 'srv-b', 'SRV-A']);
    assert.deepEqual(lignes[0].lien, 'Bridge-Aggregation10', 'le fichier lu n\'est pas modifié');
    // Le tri s'applique aux pages : découpage par 2 → les deux premiers liens dans l'ordre naturel
    const [p1] = reseau.produirePagesCommutateurs({ lignes }, { tri: 'lien', parPage: 2 }).pages;
    assert.deepEqual(logigramme.analyser(p1.code).liens.filter((x) => x.trait !== 'invisible').map((x) => x.texte), ['Bridge-Aggregation9', 'Bridge-Aggregation10']);
});

test('réseau : deux data centers jumeaux (2 sites, 48 baies, 1 412 serveurs) → vue d\'ensemble par site, puis une page par commutateur', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/datacenter.csv', import.meta.url))))));
    assert.equal(lu.lignes.length, 1510, '1 461 lignes + 49 lignes côté fils');
    assert.equal(reseau.fusionnerReciproques(lu.lignes).fusions, 49, 'chaque lien entre commutateurs décrit des deux côtés');
    const r = reseau.produirePagesCommutateurs(lu, { placeLien: 'peripherique', abreger: true });
    assert.equal(r.unique, false);
    assert.deepEqual(r.alertes, []);
    assert.equal(r.pages.length, 51, 'vue d\'ensemble + 2 cœurs + 48 baies');
    const vue = logigramme.analyser(r.pages[0].code);
    const noeud = (m, debut) => m.noeuds.find((n) => n.texte.startsWith(debut));
    assert.equal(vue.noeuds.length, 51, 'les commutateurs et la liaison entre cœurs');
    // Un cadre par site, titré du nom du cœur ; chaque baie dans le cadre de son cœur
    assert.deepEqual(vue.groupes.map((g) => g.titre).sort(), ['CŒUR-DC-NORD', 'CŒUR-DC-SUD']);
    const cadre = (titre) => vue.groupes.find((g) => g.titre === titre).id;
    assert.equal(noeud(vue, 'SW-NORD-B15').groupe, cadre('CŒUR-DC-NORD'));
    assert.equal(noeud(vue, 'SW-SUD-B03').groupe, cadre('CŒUR-DC-SUD'));
    // Les deux cœurs ne sont pas reliés par un trait direct (l'un passerait sous l'autre) : un nœud de liaison sous les deux
    const liaison = vue.noeuds.find((n) => n.texte === 'Liaison CŒUR-DC-NORD ↔ CŒUR-DC-SUD\nBAGG1 – BAGG1');
    assert.ok(liaison && !liaison.icone);
    for (const c of ['CŒUR-DC-NORD', 'CŒUR-DC-SUD']) assert.ok(vue.liens.some((l) => l.vers === liaison.id && l.de === vue.noeuds.find((n) => n.id === vue.groupes.find((g) => g.titre === c).id.replace(/^e_g_/, 'e_'))?.id && l.trait === 'epais'), c);
    assert.equal(vue.liens.filter((l) => l.trait === 'epais').length, 50, '48 baies + 2 traits vers la liaison');
    assert.ok(vue.liens.filter((l) => l.trait === 'invisible').length > 0, 'baies en rangées dans chaque cadre');
    assert.match(noeud(vue, 'SW-NORD-B15').texte, /^SW-NORD-B15\nBAGG115 – BAGG1\n\d+ périphériques$/, 'port du cœur – port de la baie');
    assert.ok(vue.liens.every((l) => !l.texte));
    // Page d'un cœur : ses 24 baies en rangées, l'autre cœur à part
    const coeur = logigramme.analyser(r.pages.find((p) => p.nom === 'Commutateur CŒUR-DC-NORD').code);
    assert.equal(coeur.noeuds.length, 26);
    const invisiblesCoeur = coeur.liens.filter((l) => l.trait === 'invisible');
    assert.ok(invisiblesCoeur.length > 0 && invisiblesCoeur.every((l) => l.de !== noeud(coeur, 'CŒUR-DC-SUD').id && l.vers !== noeud(coeur, 'CŒUR-DC-SUD').id));
    // Page d'une baie : son cœur au-dessus d'elle, puis ses serveurs en rangées
    const pageBaie = r.pages.find((p) => p.nom === 'Commutateur SW-NORD-B15');
    const baie = logigramme.analyser(pageBaie.code);
    assert.ok(baie.liens.some((l) => l.de === noeud(baie, 'CŒUR-DC-NORD').id && l.vers === noeud(baie, 'SW-NORD-B15').id));
    assert.match(pageBaie.code, /SRV-WEB #60;DMZ#62; 15/);
    // Catégories d'après le nom : cœurs (« œ »), hyperviseurs ESX, NAS
    assert.match(r.pages[0].code, /icon: "illus:commutateur-niveau-3", label: "", pos/);
    assert.match(pageBaie.code, /icon: "illus:serveur", label: "ESX-N15-01/);
    assert.match(r.pages.map((p) => p.code).join(''), /icon: "illus:stockage-nas", label: "NAS-/);
    // Sans cadres, sans vue d'ensemble, sans rappel du cœur
    assert.equal(logigramme.analyser(reseau.produirePagesCommutateurs(lu, { encadrer: false }).pages[0].code).groupes.length, 0);
    const nu = reseau.produirePagesCommutateurs(lu, { ensemble: false, amont: false });
    assert.equal(nu.pages.length, 50);
    assert.doesNotMatch(nu.pages.find((p) => p.nom === 'Commutateur SW-NORD-B15').code, /CŒUR/);
    for (const p of [...r.pages, ...nu.pages]) assert.equal(logigramme.ecrire(logigramme.analyser(p.code)), p.code);
});

test('réseau : commutateur encadré relié par un seul agrégat → le nom du lien reste écrit sous son icône', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/plusieurs-commutateurs.csv', import.meta.url))))));
    const m = logigramme.analyser(reseau.produirePagesCommutateurs(lu, { presentation: 'unique', abreger: true, placeLien: 'peripherique' }).pages[0].code);
    assert.ok(m.noeuds.some((n) => n.texte === 'BAGG1 – BAGG1') && m.noeuds.some((n) => n.texte === 'BAGG2 – BAGG1'), 'port du cœur – port du commutateur d\'étage');
    assert.ok(m.groupes.some((g) => g.titre === 'SW-ÉTAGE-1'));
});

test('import IMC : deux data centers (1 444 liens) → découpage intelligent, rangées, nom du lien sous l\'équipement', async () => {
    const graphe = reseau.analyserReseau(await exportReseau('imc-datacenters.csv', reseau.CHAMPS_LIENS));
    assert.equal(graphe.noeuds.length, 1445);
    // Sans limite (comportement d'avant) : chaque site dépasse ce que Mermaid dessine
    assert.ok(reseau.produirePages(graphe).alertes.some((t) => /au-delà des 500/.test(t)));
    const r = reseau.produirePages(graphe, { parPage: 60, placeLien: 'peripherique', tri: 'lien' });
    assert.deepEqual(r.alertes, []);
    assert.equal(r.pages.length, 51, 'vue d\'ensemble, 2 sites, 48 pages de détail');
    assert.deepEqual(r.pages.slice(0, 3).map((p) => p.nom), ['Réseau : vue d\'ensemble', 'Réseau : DC Nord', 'Réseau : DC Nord — SW-NORD-B01']);
    assert.ok(r.pages.every((p) => p.equipements <= 60));
    // Page d'un site : les commutateurs, chacun avec son renvoi vers sa page de détail ; rangées par salle
    const site = logigramme.analyser(r.pages[1].code);
    const renvoi = site.noeuds.find((n) => n.texte.includes('→ page « SW-NORD-B01 »'));
    assert.match(renvoi.texte, /^\d+ équipements\n→ page « SW-NORD-B01 »$/);
    assert.ok(site.liens.some((l) => l.vers === renvoi.id && l.trait === 'pointille'));
    assert.ok(site.noeuds.some((n) => n.texte === 'SW-NORD-B01\nBAGG101 – BAGG1 · 20G'), 'lien sous le commutateur');
    // Page de détail : le cœur au-dessus, le commutateur, ses serveurs en rangées triés par interface
    const detail = logigramme.analyser(r.pages[2].code);
    const id = (debut) => detail.noeuds.find((n) => n.texte.startsWith(debut)).id;
    assert.ok(detail.liens.some((l) => l.de === id('CORE-NORD') && l.vers === id('SW-NORD-B01')));
    assert.ok(detail.liens.some((l) => l.trait === 'invisible'), 'rangées');
    const serveurs = detail.liens.filter((l) => l.de === id('SW-NORD-B01') && l.trait !== 'invisible').map((l) => detail.noeuds.find((n) => n.id === l.vers).texte.split('\n')[1]);
    assert.equal(serveurs[0], 'XGE1/0/1 – vmnic0 · 10G');
    assert.ok(serveurs.indexOf('XGE1/0/2 – vmnic0 · 10G') < serveurs.findIndex((t) => t.startsWith('XGE1/0/10 ')), 'ordre naturel des interfaces');
    // Limite basse : un commutateur chargé est découpé en tranches
    const tranches = reseau.produirePages(graphe, { parPage: 20 }).pages.filter((p) => p.nom.startsWith('Réseau : DC Nord — SW-NORD-B01'));
    assert.ok(tranches.length >= 2 && /\(1\/\d\) : 1 à 18 sur \d+$/.test(tranches[0].nom), tranches.map((p) => p.nom).join(' | '));
    for (const p of r.pages) assert.equal(logigramme.ecrire(logigramme.analyser(p.code)), p.code);
});

test('import IMC : petits exports inchangés par le découpage ; rangerModele (colonnes, sans nom de lien)', async () => {
    const graphe = reseau.analyserReseau(await exportReseau('imc-liens-sites.csv', reseau.CHAMPS_LIENS));
    assert.deepEqual(reseau.produirePages(graphe, { parPage: 60 }).pages.map((p) => p.nom), reseau.produirePages(graphe).pages.map((p) => p.nom));
    const m = { preambule: [], couloirs: false, sens: 'TD', noeuds: [{ id: 'sw', texte: 'SW', groupe: null }], liens: [], groupes: [], styles: {}, brut: [] };
    for (let i = 1; i <= 20; i += 1) { m.noeuds.push({ id: `s${i}`, texte: `S${i}`, groupe: null }); m.liens.push({ de: 'sw', vers: `s${i}`, texte: `G1/0/${21 - i}`, trait: 'plein', debut: '', fin: '', longueur: 1 }); }
    reseau.rangerModele(m, { sens: 'colonnes', tri: 'lien', placeLien: 'aucun' });
    assert.equal(m.sens, 'LR');
    assert.ok(m.liens.filter((l) => l.trait !== 'invisible').every((l) => !l.texte));
    assert.equal(m.liens[0].vers, 's20', 'G1/0/1 en premier');
    assert.equal(m.liens.filter((l) => l.trait === 'invisible').length, 20 - reseau.colonnesRangees(20));
});

test('module Data center : 4e colonne VLAN, vue d\'ensemble sur plusieurs pages, nœud VLAN sur chaque lien', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/datacenter-vlans.csv', import.meta.url))))));
    assert.equal(lu.entete, true);
    assert.equal(lu.avecVlans, true);
    assert.deepEqual(lu.colonnes, ['Commutateur', 'Lien', 'Périphérique', 'VLAN']);
    assert.equal(reseau.ecrireVlans(lu.lignes[0].vlans), '1, 10, 20, 30, 40, 50, 100-120, 200-210');
    const options = { presentation: 'commutateur', parPage: 40, parPageVue: 40, placeLien: 'peripherique', abreger: true, tri: 'lien' };
    const r = reseau.produirePagesCommutateurs(lu, { ...options, vlans: true });
    assert.deepEqual(r.alertes, []);
    assert.equal(r.pages.length, 77, 'cœurs + 2 sites + 74 commutateurs');
    assert.deepEqual(r.pages.slice(0, 3).map((p) => p.nom), ['Vue d\'ensemble : cœurs de réseau', 'Vue d\'ensemble : CŒUR-DC-NORD', 'Vue d\'ensemble : CŒUR-DC-SUD']);
    // Page des cœurs : liaison entre sites avec ses VLAN, total de chaque site
    const coeurs = logigramme.analyser(r.pages[0].code);
    assert.equal(coeurs.noeuds.length, 3);
    assert.match(coeurs.noeuds[1].texte, /^CŒUR-DC-SUD\n36 commutateurs/, 'le nom de la liaison n\'est pas répété sous le cœur');
    assert.match(coeurs.noeuds[0].texte, /^CŒUR-DC-NORD\n36 commutateurs · \d+ périphériques$/);
    const liaison = coeurs.noeuds.find((n) => n.texte.startsWith('Liaison'));
    assert.equal(liaison.texte, 'Liaison CŒUR-DC-NORD ↔ CŒUR-DC-SUD\nBAGG1 – BAGG1\nVLAN 1, 10, 20, 30, 40, 50, 100-120, 200-210');
    assert.equal(liaison.icone, 'illus:vlan');
    assert.equal(coeurs.liens.filter((l) => l.vers === liaison.id).length, 2, 'reliée aux deux cœurs');
    // Page d'un site (sans l'autre cœur) : la liaison est écrite sous le cœur
    assert.match(logigramme.analyser(r.pages[1].code).noeuds[0].texte, /^CŒUR-DC-NORD\n↔ CŒUR-DC-SUD : BAGG1 – BAGG1 · VLAN 1, 10/);
    // Vue d'un site : le cœur et ses 36 commutateurs, un nœud VLAN sur chaque lien, rangées
    const site = logigramme.analyser(r.pages[1].code);
    const vlan = site.noeuds.filter((n) => n.icone === 'illus:vlan');
    assert.equal(vlan.length, 36);
    assert.equal(site.noeuds.length, 73);
    const b01 = site.noeuds.find((n) => n.texte.startsWith('SW-NORD-B01')).id;
    const v01 = site.liens.find((l) => l.vers === b01 && l.trait !== 'invisible').de;
    assert.match(site.noeuds.find((n) => n.id === v01).texte, /^VLAN 1, 10, 20, 30, 40, 50, 100, 101$/);
    assert.ok(site.liens.some((l) => l.trait === 'invisible' && vlan.some((n) => n.id === l.vers)), 'rangée suivante posée sous le commutateur, par son nœud VLAN');
    // Page d'un commutateur : un ESX en trunk, un serveur en accès
    const b = r.pages.find((p) => p.nom === 'Commutateur SW-NORD-B01').code;
    assert.match(b, /label: "VLAN 10, 20, 30, 40, 100, 101"/);
    assert.match(b, /label: "VLAN 10", pos/);
    // Sans l'option : aucun nœud VLAN ; un fichier à 3 colonnes n'a pas de VLAN
    assert.doesNotMatch(reseau.produirePagesCommutateurs(lu, options).pages.map((p) => p.code).join(''), /:vlan"/);
    const trois = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/datacenter.csv', import.meta.url))))));
    assert.equal(trois.avecVlans, false);
    // Vue d'ensemble sans limite : une seule page, comme avant
    assert.equal(reseau.produirePagesCommutateurs(trois, { parPageVue: 0 }).pages[0].nom, 'Vue d\'ensemble des commutateurs');
    // Colonne 4 illisible : signalée
    assert.equal(reseau.lireCommutateurs([['SW', 'G1', 'SRV', 'tous']]).bilan.vlansIllisibles, 1);
    for (const p of r.pages) assert.equal(logigramme.ecrire(logigramme.analyser(p.code)), p.code);
});

test('data center à trois niveaux (cœur → distribution → accès) : sites, ordre des pages, ports des deux côtés', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/datacenter-cascade.csv', import.meta.url))))));
    const { niveau } = reseau.niveauxCommutateurs(lu.lignes);
    // Niveaux (clés : noms en minuscules) : 0 les cœurs, 1 la distribution, 2 l'accès
    assert.deepEqual(['CŒUR-DC-NORD', 'CŒUR-DC-SUD', 'SW-DIST-NORD-1', 'SW-ACC-N1-01'].map((n) => niveau.get(n.toLowerCase())), [0, 0, 1, 2]);
    assert.equal(reseau.fusionnerReciproques(lu.lignes).fusions, 57, 'chaque lien entre commutateurs, côté parent');
    const r = reseau.produirePagesCommutateurs(lu, { presentation: 'commutateur', parPage: 40, parPageVue: 40, placeLien: 'peripherique', abreger: true, tri: 'lien', vlans: true });
    assert.deepEqual(r.alertes, []);
    const noms = r.pages.map((p) => p.nom.replace(/^Commutateur /, ''));
    assert.deepEqual(noms.slice(0, 7), ['Vue d\'ensemble : cœurs de réseau', 'Vue d\'ensemble : CŒUR-DC-NORD', 'Vue d\'ensemble : CŒUR-DC-SUD', 'CŒUR-DC-NORD', 'SW-DIST-NORD-1', 'SW-ACC-N1-01', 'SW-ACC-N1-02'], 'pages dans l\'ordre de l\'arbre');
    assert.equal(noms.indexOf('SW-DIST-NORD-2'), 11);
    assert.ok(noms.indexOf('CŒUR-DC-SUD') > noms.indexOf('SW-ACC-N4-06'));
    // Les commutateurs de distribution ne sont pas pris pour des cœurs : une seule liaison entre pairs
    const coeurs = logigramme.analyser(r.pages[0].code);
    assert.equal(coeurs.noeuds.length, 3);
    assert.match(coeurs.noeuds[0].texte, /^CŒUR-DC-NORD\n28 commutateurs · \d+ périphériques$/);
    // Vue d'un site : le cœur, 4 distributions, 24 accès (et un nœud VLAN par lien) ; rangées par commutateur de distribution
    const site = logigramme.analyser(r.pages[1].code);
    assert.equal(site.noeuds.filter((n) => n.icone !== 'illus:vlan').length, 29);
    const n101 = site.noeuds.find((n) => n.texte.startsWith('SW-ACC-N1-01'));
    assert.match(n101.texte, /^SW-ACC-N1-01\nBAGG101 – BAGG1\n18 périphériques$/);
    const invisibles = site.liens.filter((l) => l.trait === 'invisible');
    assert.equal(invisibles.length, 12, '4 groupes de 6 sur 3 colonnes : 3 liens chacun');
    // Page d'un commutateur de distribution : le cœur au-dessus, ses 6 commutateurs d'accès
    const d = logigramme.analyser(r.pages[4].code);
    assert.ok(d.noeuds.some((n) => n.texte === 'CŒUR-DC-NORD'));
    assert.equal(d.noeuds.filter((n) => n.texte.startsWith('SW-ACC-N1-')).length, 6);
    for (const p of r.pages) assert.equal(logigramme.ecrire(logigramme.analyser(p.code)), p.code);
});

test('liaison de bout en bout : réseau relu sur les pages, chemin le plus court, traits animés de couleur', async () => {
    const lu = reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/datacenter-cascade.csv', import.meta.url))))));
    const pages = reseau.produirePagesCommutateurs(lu, { presentation: 'commutateur', parPage: 40, parPageVue: 40, placeLien: 'peripherique', abreger: true, tri: 'lien', vlans: true }).pages;
    const g = reseau.grapheReseau(pages);
    assert.equal(g.equipements.size, 1278, '58 commutateurs et 1 220 serveurs');
    assert.equal(g.aretes.size, 1277, 'un arbre : deux sites reliés par leurs cœurs');
    assert.deepEqual(g.aretes.get('cœur-dc-nord|cœur-dc-sud'), { de: 'cœur-dc-nord', vers: 'cœur-dc-sud', ports: 'BAGG1 – BAGG1', vlans: '1, 10, 20, 30, 40, 50, 100-120, 200-210' });
    assert.equal(g.equipements.get('sw-dist-nord-1').passage, true);
    assert.equal(g.equipements.get('esx-n101-01').passage, false);
    const chemin = reseau.cheminReseau(g, 'esx-n101-01', 'ESX-S401-03');
    assert.deepEqual(chemin, ['esx-n101-01', 'sw-acc-n1-01', 'sw-dist-nord-1', 'cœur-dc-nord', 'cœur-dc-sud', 'sw-dist-sud-4', 'sw-acc-s4-01', 'esx-s401-03']);
    assert.equal(reseau.cheminReseau(g, 'ESX-N101-01', 'INCONNU'), null);
    assert.equal(reseau.cheminReseau(g, 'ESX-N101-01', 'esx-n101-01'), null);
    const r = reseau.pageBoutEnBout(g, [{ a: 'ESX-N101-01', b: 'ESX-S401-03', couleur: '#e1000f' }, { a: 'ESX-N101-02', b: 'ESX-N203-01', couleur: '#18753c', animation: 'rapide' }]);
    assert.deepEqual(r.alertes, []);
    assert.equal(r.nom, 'Bout en bout : ESX-N101-01 ↔ ESX-S401-03 ; ESX-N101-02 ↔ ESX-N203-01');
    const m = logigramme.analyser(r.code);
    assert.equal(m.sens, 'LR');
    assert.equal(m.noeuds.length, 12);
    assert.equal(m.liens.length, 11, '7 + 6 tronçons, les 2 tronçons communs fusionnés');
    assert.equal(m.liens.filter((l) => /stroke:#e1000f/.test(l.style) && /animation:dash 20s/.test(l.style)).length, 7);
    assert.equal(m.liens.filter((l) => /stroke:#18753c/.test(l.style) && /animation:dash 8s/.test(l.style)).length, 4, 'tronçons communs de la couleur de la 1re liaison');
    // Ports dans le sens du chemin (côté accès – côté distribution), VLAN du tronçon
    const acces = m.liens.find((l) => l.de === 'e_SW_ACC_N1_01' && l.vers === 'e_SW_DIST_NORD_1' && l.texte);
    assert.equal(acces.texte, 'BAGG1 – BAGG101\nVLAN 10, 20, 30, 40, 50, 100');
    assert.equal(m.liens.filter((l) => l.de === 'e_SW_ACC_N1_01' && l.vers === 'e_SW_DIST_NORD_1').length, 1);
    // Liaisons fusionnées si elles passent par un même équipement (de proche en proche), sinon un schéma chacune
    const liaisons = [{ a: 'ESX-N101-01', b: 'ESX-N101-02' }, { a: 'ESX-S401-01', b: 'ESX-S401-02' }, { a: 'INCONNU', b: 'ESX-N101-01' }, { a: 'ESX-S401-03', b: 'ESX-N203-01' }];
    assert.deepEqual(reseau.groupesBoutEnBout(g, liaisons), [[0], [1, 3], [2]], 'SW-ACC-S4-01 commun aux liaisons 2 et 4 ; liaison sans chemin seule');
    assert.deepEqual(reseau.groupesBoutEnBout(g, [...liaisons, { a: 'ESX-N101-01', b: 'ESX-S401-01' }]), [[0, 1, 3, 4], [2]], 'une liaison qui rejoint les deux groupes les fusionne');
    const fusion = logigramme.analyser(reseau.pageBoutEnBout(g, [liaisons[1], liaisons[3]]).code);
    assert.equal(fusion.noeuds.filter((n) => n.texte === 'SW-ACC-S4-01').length, 1);
    assert.equal(fusion.liens.length, 2 + 7, 'un équipement commun, aucun tronçon commun : rien de doublé');
    assert.equal(fusion.noeuds.length, 3 + 8 - 1);
    assert.equal(logigramme.ecrire(m), r.code);
    // Sans VLAN ; une page de bout en bout n'est pas relue comme page réseau
    assert.doesNotMatch(reseau.pageBoutEnBout(g, [{ a: 'ESX-N101-01', b: 'ESX-N101-02' }], { vlans: false }).code, /VLAN/);
    assert.equal(reseau.grapheReseau([...pages, r]).aretes.size, 1277);
    // Un serveur relié à deux commutateurs n'est pas un passage
    const l = (commutateur, lien, peripherique) => ({ commutateur, lien, peripherique, vlans: new Set() });
    const petit = reseau.produirePagesCommutateurs({ lignes: [l('SW-A', 'G1', 'SRV-DOUBLE'), l('SW-B', 'G1', 'SRV-DOUBLE'), l('SW-A', 'G2', 'R-1'), l('R-1', 'G3', 'ROUTEUR-2'), l('ROUTEUR-2', 'G4', 'SW-B'), l('SW-A', 'G5', 'PC-1'), l('SW-B', 'G6', 'PC-2')] }, { presentation: 'commutateur' }).pages;
    const gp = reseau.grapheReseau(petit);
    assert.deepEqual(reseau.cheminReseau(gp, 'PC-1', 'PC-2'), ['pc-1', 'sw-a', 'r-1', 'routeur-2', 'sw-b', 'pc-2']);
});

test('liaison de bout en bout : tout le réseau déclaré à l\'import, avec ou sans page ; réseaux sans lien expliqués', async () => {
    const lire = async (f) => reseau.lireCommutateurs(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL(`../Documentation/exemples-reseau/${f}`, import.meta.url))))));
    const dc = reseau.produirePagesCommutateurs(await lire('datacenter.csv'), { presentation: 'commutateur', abreger: true });
    const salle = reseau.produirePagesCommutateurs(await lire('commutateur-48-serveurs.csv'), { presentation: 'commutateur' });
    assert.equal(dc.topologie.equipements.length, 1462, '50 commutateurs et 1 412 serveurs');
    assert.equal(dc.topologie.liaisons.length, 1461);
    assert.deepEqual(dc.topologie.equipements[0], ['CŒUR-DC-NORD', 'illus:commutateur-niveau-3', 1]);
    const reseaux = [{ nom: 'datacenter.csv', ...dc.topologie }, { nom: 'commutateur-48-serveurs.csv', ...salle.topologie }];
    // Une seule page gardée (vue d'ensemble) : tous les équipements restent joignables
    const g = reseau.grapheReseau([dc.pages[0]], reseaux);
    assert.equal(g.reseaux, 2);
    assert.equal(g.equipements.size, 1462 + 49);
    const chemin = reseau.cheminReseau(g, 'SRV-MAIL-N15-06', 'ESX-S01-01');
    assert.deepEqual(chemin?.[0], 'srv-mail-n15-06');
    assert.ok(chemin.includes('cœur-dc-nord') && chemin.includes('cœur-dc-sud'));
    assert.equal(g.aretes.get('sw-nord-b15|srv-mail-n15-06'.split('|').sort().join('|')).ports, 'XGE1/0/6');
    // Deux réseaux importés sans lien entre eux : la raison est donnée
    assert.equal(reseau.cheminReseau(g, 'SRV-MAIL-N15-06', 'SRV-PAIE-01'), null);
    assert.equal(reseau.raisonSansChemin(g, 'srv-mail-n15-06', 'srv-paie-01'), 'SRV-MAIL-N15-06 (datacenter.csv) et SRV-PAIE-01 (commutateur-48-serveurs.csv) sont dans deux réseaux qu\'aucun lien ne relie.');
    // Un même nom dans deux fichiers les relie : seul chemin, par un serveur, signalé
    const homonyme = { nom: 'homonyme.csv', ...reseau.topologie([{ cle: 'sw-x', nom: 'SW-X', icone: 'illus:commutateur-switch', passage: true }, { cle: 'srv-paie-01', nom: 'SRV-PAIE-01', icone: 'illus:serveur', passage: false }, { cle: 'esx-s01-01', nom: 'ESX-S01-01', icone: 'illus:serveur', passage: false }],
        [{ a: 'sw-x', b: 'srv-paie-01' }, { a: 'sw-x', b: 'esx-s01-01' }]) };
    const g3 = reseau.grapheReseau([], [...reseaux, homonyme]);
    assert.deepEqual(reseau.cheminReseau(g3, 'SRV-MAIL-N15-06', 'SRV-AD-01').slice(-5), ['esx-s01-01', 'sw-x', 'srv-paie-01', 'sw-salle-serveurs-01', 'srv-ad-01']);
    assert.match(reseau.pageBoutEnBout(g3, [{ a: 'SRV-MAIL-N15-06', b: 'SRV-AD-01' }]).alertes[0], /ni un commutateur/);
    // Sans aucune page : le réseau déclaré suffit
    assert.ok(reseau.pageBoutEnBout(reseau.grapheReseau([], reseaux), [{ a: 'SRV-PAIE-01', b: 'SRV-AD-01' }]).code.includes('SW-SALLE-SERVEURS-01'));
    // Import IMC : les terminaux résumés (« 12 serveurs ») sont dans la topologie
    const imc = reseau.analyserReseau(reseau.tableau(await reseau.lireEnregistrements(new Uint8Array(lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/imc-datacenters.csv', import.meta.url))))), reseau.CHAMPS_LIENS));
    const ri = reseau.produirePages(imc, { parPage: 60 });
    assert.equal(ri.topologie.equipements.length, imc.noeuds.length);
    assert.ok(reseau.cheminReseau(reseau.grapheReseau([], [{ nom: 'imc', ...ri.topologie }]), 'SRV-MAIL-N15-06', 'CORE-SUD'));
    // Enregistré avec le document (format 3), relu à l'identique ; contrôles du fichier
    const doc = { format: 'fusain', formatVersion: 3, application: 'x', document: { titre: 't', creeLe: '2026-11-19T00:00:00.000Z', modifieLe: '2026-11-19T00:00:00.000Z', theme: 'bleu-france' },
        pages: [{ id: 'p1', nom: 'P', format: 'A4', orientation: 'paysage', margesMm: 10, titre: '', sousTitre: '', piedDePage: '', description: '', ajustement: { mode: 'page', echelle: 100, alignement: 'centre' }, code: 'flowchart TD\n    A --> B\n' }], reseaux };
    const relu = lireJson(serialiser(doc));
    assert.deepEqual(relu.reseaux, reseaux);
    assert.equal(lireJson(serialiser({ ...doc, reseaux: [] })).reseaux, undefined);
    const casse = (modif) => assert.throws(() => lireJson(JSON.stringify(modif(structuredClone(doc)))));
    casse((d) => { d.reseaux[0].equipements[0][1] = 'javascript:alert(1)'; return d; });
    casse((d) => { d.reseaux[0].liaisons[0][1] = 99999; return d; });
    casse((d) => { d.reseaux[0].autre = 1; return d; });
    casse((d) => { d.reseaux[0].equipements[0][2] = 2; return d; });
});

test('réseau : lien entre commutateurs décrit des deux côtés → un seul trait, port du parent – port du fils', () => {
    const l = (commutateur, lien, peripherique) => ({ commutateur, lien, peripherique, vlans: new Set() });
    const lignes = [
        l('SW-ACCES', 'GE1/0/48', 'CŒUR'), l('SW-ACCES', 'GE1/0/1', 'PC-1'), // le fils d'abord : le parent reste le cœur
        l('CŒUR', 'XGE1/0/1', 'SW-ACCES'), l('CŒUR', 'XGE1/0/2', 'SW-B'), l('CŒUR', 'XGE1/0/3', 'SW-C'),
        l('SW-B', 'GE1/0/47', 'SW-C'), l('SW-B', 'GE1/0/48', 'SW-C'), l('SW-C', 'GE1/0/47', 'SW-B'), // deux liens physiques, un seul retour
        l('SW-C', 'GE1/0/1', 'PC-2'),
    ];
    const { lignes: f, fusions } = reseau.fusionnerReciproques(lignes);
    assert.equal(fusions, 2);
    assert.equal(f.length, 7);
    const acces = f.find((x) => x.peripherique === 'SW-ACCES');
    assert.equal(acces.commutateur, 'CŒUR');
    assert.ok(!f.some((x) => x.commutateur === 'SW-ACCES' && x.peripherique === 'CŒUR'));
    const r = reseau.produirePagesCommutateurs({ lignes }, { presentation: 'commutateur', placeLien: 'peripherique' });
    assert.equal(r.fusions, 2);
    assert.match(r.pages.find((p) => p.nom === 'Commutateur CŒUR').code, /label: "SW-ACCES<br\/>XGE1\/0\/1 – GE1\/0\/48"/);
    // SW-B → SW-C : le 1er lien apparié, le 2e (sans retour) garde son seul port
    const b = r.pages.find((p) => p.nom === 'Commutateur SW-B').code;
    assert.match(b, /\|"GE1\/0\/47 – GE1\/0\/47"\|/);
    assert.match(b, /\|"GE1\/0\/48"\|/);
    lignes.forEach((x) => assert.ok(!x.lien.includes('\u0000')), 'les lignes lues ne sont pas modifiées');
});

test('réseau : trois colonnes sans intitulés, noms avec les caractères de la syntaxe de Mermaid', () => {
    const noms = ['A "x" `y`', 'B [1] (2) {3}', 'C | D ; E : F', 'G <h> & i', 'J #35; k #l', 'end', 'M --> N', 'O\nP', 'Q %% R', 'S @{ t }'];
    const lignes = noms.map((n, i) => ['SW <1> & "x"', `${n} lien`, n]).concat([['SW <1> & "x"', 'A "x" `y` lien', 'A "x" `y`'], ['SW-2', '', 'SW <1> & "x"'], ['', 'x', 'y']]);
    const lu = reseau.lireCommutateurs(lignes);
    assert.equal(lu.entete, false);
    assert.deepEqual(lu.bilan, { lignes: 13, ignorees: 1, doublons: 1, colonnesEnTrop: false, vlansIllisibles: 0 });
    const unique = reseau.produirePagesCommutateurs(lu, { presentation: 'unique' });
    const parPage = reseau.produirePagesCommutateurs(lu, { presentation: 'commutateur' });
    assert.equal(parPage.pages.length, 3, 'vue d\'ensemble + 2 commutateurs');
    assert.equal(parPage.pages[0].nom, 'Vue d\'ensemble des commutateurs');
    for (const { code } of [...unique.pages, ...parPage.pages]) {
        const m = logigramme.analyser(code);
        assert.equal(logigramme.ecrire(m), code);
        // Chaque nom se relit tel qu'il a été protégé : aucun n'a cassé l'analyse
        assert.ok(!/</.test(code.replace(/<br\/>/g, '')) && !/&/.test(code), 'chevrons et esperluettes en entités');
    }
    const mu = logigramme.analyser(unique.pages[0].code);
    const textes = mu.noeuds.map((n) => n.texte);
    // Un commutateur encadré : son nom est le titre du cadre, pas répété sous son icône
    assert.ok(mu.groupes.some((g) => g.titre === 'SW #60;1#62; #38; "x"'));
    assert.ok(!textes.includes('SW #60;1#62; #38; "x"'));
    assert.ok(parPage.pages.some((p) => logigramme.analyser(p.code).noeuds.some((n) => n.texte === 'SW #60;1#62; #38; "x"')), 'sans cadre, le nom reste sous l\'icône');
    assert.ok(textes.includes('J #35;35; k #l'));
    assert.ok(textes.includes('O P'), 'un nom tient sur une ligne');
    assert.equal(reseau.protegerTexte('&quot; #lt; <b>'), '#38;quot; #35;lt; #60;b#62;');
    assert.equal(reseau.protegerTexte('*g* _i_ SW_A_B'), '#42;g#42; #95;i#95; SW_A_B');
});

test('réseau : export « Gestion des liens » d\'IMC avec la liste des équipements', async () => {
    const liens = await exportReseau('imc-liens.csv', reseau.CHAMPS_LIENS);
    assert.equal(liens.association.source, 'Left Node');
    assert.equal(liens.association.vlansCible, 'Right Interface Allowed VLAN');
    assert.equal(liens.association.debit, 'Link Speed(bps)');
    const equipements = await exportReseau('imc-equipements.csv', reseau.CHAMPS_EQUIPEMENTS);
    const graphe = reseau.analyserReseau(liens, equipements);
    const cat = Object.fromEntries(graphe.noeuds.map((x) => [x.nom, x.categorie]));
    assert.deepEqual([cat['FW-SIEGE'], cat['RT-SIEGE'], cat['CORE-SIEGE'], cat['SW-SIEGE-1'], cat['SRV-FICHIERS'], cat['AP-SIEGE-1']],
        ['pare-feu', 'routeur', 'commutateur-l3', 'commutateur', 'serveur', 'wifi']);
    assert.ok(graphe.avecVlans);
    const { pages, mode } = reseau.produirePages(graphe, { jeu: 'picto' });
    assert.equal(mode, 'lieu');
    assert.deepEqual(pages.map((p) => p.nom), ['Réseau physique', 'Réseau logique (VLAN)']);
    const [physique, logique] = pages.map((p) => p.code);
    assert.match(physique, /subgraph \w+ \["Agence de Lyon"\]/);
    // Les locaux techniques sont des cadres dans le cadre de leur site ; les bornes suivent leur commutateur
    assert.equal(equipements.association.local, 'Local technique');
    assert.match(physique, /subgraph \w+ \["Siège"\]\n {8}subgraph \w+ \["Salle serveurs"\]\n {12}e_FW_SIEGE/);
    assert.match(physique, / {8}subgraph \w+ \["LT étage 1"\]\n {12}e_SW_SIEGE_1[^\n]*\n {12}e_sw_siege_1_wifi/);
    assert.match(physique, /\["LT étage 2"\]\n {12}e_SW_SIEGE_2[^\n]*\n {12}e_AP_SIEGE_3/);
    assert.match(physique, /icon: "picto:pare-feu", label: "FW-SIEGE"/);
    assert.match(physique, /e_CORE_SIEGE ===\|"BAGG1 – BAGG1 · 2 liens × 10G"\| e_SW_SIEGE_1/);
    assert.match(physique, /label: "2 bornes Wi-Fi"/);
    assert.match(physique, /e_SW_SIEGE_2 -\.-\|/, 'lien en panne en pointillé');
    assert.match(logique, /"trunk : VLAN 1, 10, 20, 30"/);
    assert.doesNotMatch(logique, /AP-SIEGE/);
    relireToutes(pages);
    // Le même tableau enregistré en .xlsx donne le même schéma
    const xlsx = await exportReseau('imc-liens.xlsx', reseau.CHAMPS_LIENS);
    assert.deepEqual(reseau.produirePages(reseau.analyserReseau(xlsx, equipements), { jeu: 'picto' }).pages, pages);
});

test('réseau : liens de l\'API REST d\'IMC et rapport de voisins LLDP', async () => {
    const api = reseau.analyserReseau(await exportReseau('imc-api.csv', reseau.CHAMPS_LIENS));
    assert.deepEqual(api.bilan, { lignes: 4, ignorees: 0, doublons: 1 });
    const [page] = reseau.produirePages(api).pages;
    assert.match(page.code, /e_core_a ---\|"XGE1\/0\/49 – XGE1\/0\/51 · 10G"\| e_acc_a1/);
    const lldp = reseau.analyserReseau(await exportReseau('lldp-voisins.csv', reseau.CHAMPS_LIENS));
    const cat = Object.fromEntries(lldp.noeuds.map((x) => [x.nom, x.categorie]));
    assert.deepEqual([cat['CORE-1'], cat['SW-ETAGE-1'], cat.SEP001122334455, cat['borne-etage1']], ['commutateur-l3', 'commutateur', 'telephone', 'wifi']);
    const pages = reseau.produirePages(lldp, { resumer: true }).pages;
    assert.equal(pages.length, 1);
    assert.match(pages[0].code, /icon: "illus:telephone-ip", label: "3 téléphones IP"/);
    assert.match(reseau.produirePages(lldp, { resumer: false }).pages[0].code, /label: "SEP001122334466"/);
    relireToutes(pages);
});

test('réseau : colonnes « Site » et « Local technique » → cadres imbriqués, même nom de local dans deux sites', () => {
    const liens = { colonnes: [], association: { source: 'a', cible: 'b' }, lignes: [
        { a: 'RT-A', b: 'SW-A1' }, { a: 'RT-A', b: 'SW-A2' }, { a: 'RT-A', b: 'RT-B' }, { a: 'RT-B', b: 'SW-B1' }] };
    const equipements = reseau.tableau([
        ['Device Label', 'Device Category', 'Location', 'Site', 'Local technique'],
        ['RT-A', 'Routers', 'Paris, bât. A', 'Paris', 'Salle serveurs'],
        ['SW-A1', 'Switches', '', 'Paris', 'Étage 1'],
        ['SW-A2', 'Switches', '', 'Paris', 'Étage 2'],
        ['RT-B', 'Routers', '', 'Lyon', ''],
        ['SW-B1', 'Switches', '', 'Lyon', 'Étage 1']], reseau.CHAMPS_EQUIPEMENTS);
    assert.deepEqual([equipements.association.site, equipements.association.local, equipements.association.lieu], ['Site', 'Local technique', 'Location']);
    const graphe = reseau.analyserReseau(liens, equipements);
    const { pages, mode } = reseau.produirePages(graphe, { jeu: 'picto' });
    assert.equal(mode, 'lieu');
    const m = logigramme.analyser(pages[0].code);
    const titre = (id) => m.groupes.find((g) => g.id === id)?.titre ?? null;
    const place = (nom) => { const g = m.groupes.find((x) => x.id === m.noeuds.find((n) => n.texte === nom).groupe); return [titre(g.parent), g.titre]; };
    assert.deepEqual(['RT-A', 'SW-A1', 'SW-A2', 'SW-B1'].map(place), [['Paris', 'Salle serveurs'], ['Paris', 'Étage 1'], ['Paris', 'Étage 2'], ['Lyon', 'Étage 1']]);
    assert.equal(titre(m.noeuds.find((n) => n.texte === 'RT-B').groupe), 'Lyon', 'sans local : directement dans le site');
    assert.equal(m.groupes.filter((g) => g.titre === 'Étage 1').length, 2);
    // Sans regroupement, pas de cadre de local
    assert.doesNotMatch(reseau.produirePages(graphe, { regroupement: 'aucun' }).pages[0].code, /subgraph/);
    relireToutes(pages);
});

test('réseau : site et local technique lus dans le fichier des liens, sans liste des équipements', async () => {
    const liens = await exportReseau('imc-liens-sites.csv', reseau.CHAMPS_LIENS);
    assert.deepEqual(['siteSource', 'localSource', 'siteCible', 'localCible'].map((k) => liens.association[k]),
        ['Left Site', 'Left Local technique', 'Right Site', 'Right Local technique']);
    assert.equal(liens.association.portSource, 'Left Interface');
    const graphe = reseau.analyserReseau(liens);
    const { pages, mode } = reseau.produirePages(graphe, { jeu: 'picto' });
    assert.equal(mode, 'lieu');
    const m = logigramme.analyser(pages[0].code);
    const titre = (id) => m.groupes.find((g) => g.id === id)?.titre ?? null;
    const place = (nom) => { const g = m.groupes.find((x) => x.id === m.noeuds.find((n) => n.texte === nom).groupe); return [titre(g.parent), g.titre]; };
    assert.deepEqual(['CORE-PARIS', 'SW-PARIS-E2', 'SW-LYON-E1'].map(place), [['Paris', 'Salle serveurs'], ['Paris', 'LT étage 2'], ['Lyon', 'LT étage 1']]);
    assert.equal(titre(m.noeuds.find((n) => n.texte === 'RT-LYON').groupe), 'Lyon');
    // La liste des équipements garde la priorité
    const equipements = reseau.tableau([['Device Label', 'Site', 'Local technique'], ['SW-LYON-E1', 'Lyon', 'LT étage 3']], reseau.CHAMPS_EQUIPEMENTS);
    const m2 = logigramme.analyser(reseau.produirePages(reseau.analyserReseau(liens, equipements)).pages[0].code);
    assert.equal(m2.groupes.find((g) => g.id === m2.noeuds.find((n) => n.texte === 'SW-LYON-E1').groupe).titre, 'LT étage 3');
    relireToutes(pages);
});

test('réseau : grand réseau multi-sites → vue d\'ensemble et une page par site', () => {
    const lignes = [];
    for (const site of ['PAR', 'LYO', 'MRS']) {
        lignes.push({ a: `${site}-RT-1`, pa: 'GE0/0', b: 'WAN-CORE', pb: `GE0/${site.length}` });
        for (let i = 1; i <= 12; i += 1) lignes.push({ a: `${site}-RT-1`, pa: `GE1/0/${i}`, b: `${site}-SW-${i}`, pb: 'GE1/0/52' });
    }
    const t = { colonnes: ['a', 'pa', 'b', 'pb'], lignes, association: { source: 'a', portSource: 'pa', cible: 'b', portCible: 'pb' } };
    const graphe = reseau.analyserReseau(t);
    const { pages, mode } = reseau.produirePages(graphe);
    assert.equal(mode, 'prefixe');
    assert.deepEqual(pages.map((p) => p.nom), ['Réseau : vue d\'ensemble', 'Réseau : PAR', 'Réseau : Sans groupe', 'Réseau : LYO', 'Réseau : MRS']);
    assert.match(pages[0].code, /"PAR \(13 équipements\)"/);
    assert.match(pages[1].code, /subgraph \w+ \["Autres sites"\]/);
    relireToutes(pages);
});

test('réseau : lecture des valeurs (nom et IP, interfaces, débits, VLAN, catégories)', () => {
    assert.deepEqual(reseau.nomEtIp('SW-01(10.0.0.1)'), { nom: 'SW-01', ip: '10.0.0.1' });
    assert.deepEqual(reseau.nomEtIp(' SW 01 [10.0.0.1/24] '), { nom: 'SW 01', ip: '10.0.0.1' });
    assert.equal(reseau.abregerInterface('Ten-GigabitEthernet1/0/49 Interface'), 'XGE1/0/49');
    assert.equal(reseau.abregerInterface('Port-channel12'), 'Po12');
    assert.deepEqual(['1000000000', '100000000', '10 Gbps', '1000', '2.5G', 'auto'].map(reseau.debitLisible), ['1G', '100M', '10G', '1G', '2.5G', 'auto']);
    assert.equal(reseau.ecrireVlans(reseau.lireVlans('1 to 4094')), 'tous');
    assert.equal(reseau.ecrireVlans(reseau.lireVlans('10,11,12, 20 30-31')), '10-12, 20, 30, 31');
    assert.deepEqual(['Routers', 'Switches', 'Bridge, Router', 'Bridge, Telephone', 'WLAN Access Point', 'Security', 'Voice', 'Desktops', 'Servers', 'B, R'].map((c) => reseau.categorieDe(c)),
        ['routeur', 'commutateur', 'commutateur-l3', 'telephone', 'wifi', 'pare-feu', 'telephone', 'poste', 'serveur', 'commutateur-l3']);
    // Un nom hostile reste du texte : identifiants nettoyés, guillemets échappés
    const t = { colonnes: ['a', 'b'], lignes: [{ a: 'end', b: 'x"]; click x call alert(1) %%' }], association: { source: 'a', cible: 'b' } };
    const code = reseau.produirePages(reseau.analyserReseau(t)).pages[0].code;
    assert.doesNotMatch(code, /^\s*click/m);
    assert.equal(logigramme.ecrire(logigramme.analyser(code)), code);
});

test('réseau : fichier Excel 97-2003 refusé avec un conseil', async () => {
    await assert.rejects(reseau.lireEnregistrements(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])), /\.xlsx ou en CSV/);
});

// ---------- Zoom et déplacement dans la scène ----------
import * as navigation from '../js/navigation.js';

test('navigation : molette, pincement, pavé tactile, bornes', () => {
    const roue = (o) => ({ deltaMode: 0, deltaX: 0, deltaY: 0, ctrlKey: false, metaKey: false, ...o });
    // un cran de souris : environ ×1,16 vers le bas comme vers le haut, symétrique
    const avant = navigation.facteurMolette(roue({ deltaY: -100 }));
    const arriere = navigation.facteurMolette(roue({ deltaY: 100 }));
    assert.ok(avant > 1.1 && avant < 1.25, String(avant));
    assert.ok(Math.abs(avant * arriere - 1) < 1e-9);
    // en lignes (Firefox) : même ordre de grandeur
    assert.ok(Math.abs(navigation.facteurMolette(roue({ deltaMode: 1, deltaY: -3 })) - navigation.facteurMolette(roue({ deltaY: -48 }))) < 1e-9);
    // pincement du pavé tactile (Ctrl, petits deltas) : sensible, plafonné
    assert.ok(navigation.facteurMolette(roue({ ctrlKey: true, deltaY: -10 })) > 1.09);
    assert.ok(navigation.facteurMolette(roue({ deltaY: -100000 })) <= Math.E + 1e-9);
    // la souris zoome, le pavé tactile glissé à deux doigts défile
    assert.equal(navigation.estPaveTactile(roue({ deltaY: 100 })), false);
    assert.equal(navigation.estPaveTactile(roue({ deltaY: 3.5 })), true);
    assert.equal(navigation.estPaveTactile(roue({ deltaX: 4, deltaY: 1 })), true);
    assert.equal(navigation.estPaveTactile(roue({ ctrlKey: true, deltaY: 3.5 })), false);
    assert.deepEqual([0.01, 1, 500].map(navigation.borner), [navigation.ZOOM_MIN, 1, navigation.ZOOM_MAX]);
});

test('navigation : le point visé reste sous le pointeur', () => {
    const avant = { left: 100, top: 50, width: 400, height: 300 };
    const point = { x: 300, y: 200 }; // au milieu de la feuille
    // la feuille double de taille depuis le même coin : le milieu est désormais 200 px plus loin
    assert.deepEqual(navigation.ancrer(avant, { left: 100, top: 50, width: 800, height: 600 }, point), { dx: 200, dy: 150 });
    // feuille recentrée par la mise en page : la correction en tient compte
    const r = navigation.ancrer(avant, { left: -100, top: -100, width: 800, height: 600 }, point);
    assert.ok(Math.abs(-100 + 0.5 * 800 - r.dx - point.x) < 1e-9 && Math.abs(-100 + 0.5 * 600 - r.dy - point.y) < 1e-9);
    // point hors de la feuille (fond gris) : il reste fixe lui aussi
    const dehors = navigation.ancrer(avant, { left: 100, top: 50, width: 800, height: 600 }, { x: 50, y: 20 });
    assert.deepEqual(dehors, { dx: -50, dy: -30 });
});

// ---------- Export Visio ----------
import { lireTrace, aplatir, traceRectangle, echapperXml, construireVsdx, pageXml } from '../js/visio-format.js';
import { ecrireZip, lireZip, crc32 } from '../js/zip.js';

const IDENTITE = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const proche = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

test('visio : lecture des tracés SVG (absolus, relatifs, H/V, Z, courbes, arcs)', () => {
    const [a] = lireTrace('M10 10 h20 v10 H10 z');
    assert.deepEqual(a.depart, [10, 10]);
    assert.deepEqual(a.segments.map((s) => s.p), [[30, 10], [30, 20], [10, 20]]);
    assert.equal(a.ferme, true);
    // Coordonnées implicites après M : des LineTo ; relatifs enchaînés
    const [b] = lireTrace('m0 0 10 0 0 10');
    assert.deepEqual(b.segments.map((s) => s.p), [[10, 0], [10, 10]]);
    // Nombres collés, exposants
    const [c] = lireTrace('M0,0L1e1-5.5.5');
    assert.deepEqual(c.segments.map((s) => s.p), [[10, -5.5]]);
    assert.equal(lireTrace('M0 0').length, 0);
    // Q et S convertis en cubiques, T reflète le point de contrôle
    const [q] = lireTrace('M0 0Q10 10 20 0T40 0');
    assert.equal(q.segments.length, 2);
    assert.ok(q.segments.every((s) => s.t === 'C'));
    assert.deepEqual(q.segments[1].p, [40, 0]);
    // Demi-cercle par un arc aux drapeaux collés : tous les points à distance r du centre
    const arc = lireTrace('M0 0a10 10 0 0110 10');
    const [plat] = aplatir(arc, IDENTITE, 0.001);
    assert.deepEqual(plat.points.at(-1), [10, 10]);
    for (const [x, y] of plat.points) assert.ok(proche(Math.hypot(x - 0, y - 10), 10, 0.01), `point hors du cercle : ${x}, ${y}`);
    // Tracé tronqué : la partie lisible est gardée
    assert.equal(lireTrace('M0 0L10 10L5').length, 1);
});

test('visio : aplatissement transformé et rectangle arrondi', () => {
    const [r] = aplatir(traceRectangle(0, 0, 10, 4), { a: 2, b: 0, c: 0, d: 2, e: 5, f: 1 });
    assert.equal(r.ferme, true);
    assert.deepEqual(r.points, [[5, 1], [25, 1], [25, 9], [5, 9]]);
    const arrondi = aplatir(traceRectangle(0, 0, 10, 10, 3), IDENTITE, 0.01)[0];
    assert.ok(arrondi.points.length > 8);
    for (const [x, y] of arrondi.points) assert.ok(x >= -1e-9 && x <= 10 + 1e-9 && y >= -1e-9 && y <= 10 + 1e-9);
});

test('visio : échappement XML d\'un libellé hostile', () => {
    const hostile = '</Text><Shape ID="9"/>&amp; "x"\u0001￾\uD800';
    const e = echapperXml(hostile);
    assert.ok(!/[<>]/.test(e));
    assert.ok(!/[\u0000-\u0008￾\uD800]/.test(e));
    assert.equal(e, '&lt;/Text&gt;&lt;Shape ID=&quot;9&quot;/&gt;&amp;amp; &quot;x&quot;');
    const { xml } = pageXml([{ genre: 'texte', centre: [10, 10], largeur: 20, hauteur: 5, angle: 0, texte: hostile, police: {} }], 100, new Map());
    assert.equal((xml.match(/<Shape /g) || []).length, 1);
});

test('visio : unités, axe Y inversé, connecteur collé', () => {
    const carre = (x) => ({ genre: 'groupe', enfants: [{ genre: 'geo', chemins: [{ ferme: true, points: [[x, 10], [x + 25.4, 10], [x + 25.4, 35.4], [x, 35.4]] }], style: { remplissage: '#ffffff', trait: '#000000', epaisseur: 0.3 } }], texte: { centre: [x + 12.7, 22.7], largeur: 10, hauteur: 4, texte: 'Nœud', police: {} } });
    const a = carre(0);
    const b = carre(100);
    const lien = { genre: 'connecteur', points: [[25.4, 22.7], [100, 22.7]], style: { trait: '#000000', epaisseur: 0.3, fin: 13 }, debut: a, fin: b, texte: null };
    const { xml, formes, connecteurs } = pageXml([a, b, lien], 254, new Map());
    assert.equal(formes, 5);
    assert.equal(connecteurs, 2);
    // Groupe a : 1 pouce de côté, centré à (0,5 ; (254 − 22,7) / 25,4) pouces
    assert.match(xml, /<Shape ID="1" Type="Group"[^>]*><Cell N="PinX" V="0.5"\/><Cell N="PinY" V="9.106299"\/><Cell N="Width" V="1"/);
    assert.match(xml, /<Connect FromSheet="5" FromCell="BeginX" FromPart="9" ToSheet="1" ToCell="PinX" ToPart="3"\/>/);
    assert.match(xml, /<Connect FromSheet="5" FromCell="EndX" FromPart="12" ToSheet="3"/);
    assert.match(xml, /_XFTRIGGER\(Sheet\.3!EventXFMod\)/);
    assert.match(xml, /<Cell N="EndArrow" V="13"\/>/);
    // Visio refuse un fichier dont une forme écrit son texte après ses sous-formes (LibreOffice l'accepte)
    assert.match(xml, /<\/Section><Text>Nœud<\/Text><Shapes>/);
    assert.doesNotMatch(xml, /<\/Shapes><Text>/);
});

test('visio : paquet complet relu par le lecteur ZIP', async () => {
    const pages = [
        { nom: 'Réseau / siège', largeurMm: 297, hauteurMm: 210, formes: [{ genre: 'image', centre: [50, 50], largeur: 20, hauteur: 20, angle: 0, media: 'image1.png' }] },
        { nom: 'Deux', largeurMm: 210, hauteurMm: 297, formes: [] },
    ];
    const medias = new Map([['image1.png', { octets: new Uint8Array([137, 80, 78, 71, 1, 2, 3]), type: 'png' }]]);
    const { fichiers } = construireVsdx({ titre: 'Essai <&>', pages, medias });
    const archive = await ecrireZip(fichiers);
    const lire = await lireZip(archive);
    const texte = async (nom) => new TextDecoder().decode(await lire(nom));
    assert.match(await texte('[Content_Types].xml'), /PartName="\/visio\/pages\/page2.xml"/);
    assert.match(await texte('visio/pages/pages.xml'), /Name="Réseau - siège"[\s\S]*PrintPageOrientation" V="2"[\s\S]*PrintPageOrientation" V="1"/);
    assert.match(await texte('visio/pages/page1.xml'), /Type="Foreign"[\s\S]*CompressionType="PNG"><Rel r:id="rId1"\/>/);
    assert.match(await texte('visio/pages/_rels/page1.xml.rels'), /Target="..\/media\/image1.png"/);
    assert.match(await texte('docProps/core.xml'), /<dc:title>Essai &lt;&amp;&gt;<\/dc:title>/);
    // Attribut de police au nom exact du format (Visio refuse un attribut inconnu)
    assert.match(await texte('visio/document.xml'), /<FaceName NameU="Marianne" UnicodeRanges="[^"]*" CharSets="[^"]*" Panose="[^"]*" Flags="\d+"\/>/);
    assert.deepEqual([...await lire('visio/media/image1.png')], [137, 80, 78, 71, 1, 2, 3]);
    assert.equal(await lire('absent.xml'), null);
    for (const f of fichiers) {
        const relu = await lire(f.nom);
        const brut = typeof f.donnees === 'string' ? new TextEncoder().encode(f.donnees) : f.donnees;
        assert.equal(crc32(relu), crc32(brut), f.nom);
    }
    assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

// ---------- Diagnostic des erreurs de syntaxe (0.21.0) ----------
import { SYNTAXES, TYPES_AIDE, objetDe } from '../js/syntaxes.js';
import { diagnostiquer, localiser, lignesConservees, distance, plusProche } from '../js/diagnostic.js';

const erreurJison = (ligne, colonne = 0) => ({ message: `Parse error on line ${ligne}:\n...`, hash: { loc: { first_line: ligne, first_column: colonne } } });

test('syntaxes : chaque type a un nom, un en-tête et des objets complets ; chaque exemple est reconnu', () => {
    assert.ok(TYPES_AIDE.length >= 28);
    for (const t of TYPES_AIDE) {
        const def = SYNTAXES[t];
        assert.ok(def.nom && def.entete.length && def.objets.length, t);
        for (const o of def.objets) {
            assert.ok(o.id && o.nom && o.syntaxe.length && o.exemple && o.reconnait instanceof RegExp, `${t}/${o.id}`);
            // La première ligne de l'exemple est reconnue comme un objet du type (la ligne d'en-tête exceptée)
            const premiere = o.exemple.split('\n')[0];
            if (!def.entete.some((e) => premiere.startsWith(e.split(' ')[0]))) assert.ok(objetDe(t, premiere), `${t}/${o.id} : exemple non reconnu`);
        }
    }
    // Les exemples des types à éditeur visuel sont relus par l'éditeur, hors écritures qu'il laisse au code
    const contexte = new Set(['classDiagram/membre', 'erDiagram/attribut', 'requirementDiagram/propriete', 'venn/titre', 'venn/union', 'diapo/element', 'diapo/bloc']);
    for (const t of TYPES_AIDE) {
        const editeur = editeurPour(t);
        if (!editeur) continue;
        for (const o of SYNTAXES[t].objets) {
            if (['commentaire', 'fin'].includes(o.id) || contexte.has(`${t}/${o.id}`)) continue;
            const tete = t === 'gantt' ? 'gantt\n    dateFormat YYYY-MM-DD\n    section S' : t === 'carte' ? 'carte region\nzone: 84' : SYNTAXES[t].entete[0];
            const decale = ['diapo', 'carte', 'treemap'].includes(t) ? '' : '    ';
            try { editeur.analyser(`${tete}\n${o.exemple.split('\n').map((l) => decale + l).join('\n')}\n`); } catch (e) {
                assert.match(e.message, /n'est pas géré(e)? par l'édition visuelle/, `${t}/${o.id} : ${e.message}`);
            }
        }
    }
});

test('diagnostic : ligne réelle malgré le bloc de tête, les commentaires et les lignes vides', () => {
    const code = '\n---\ntitle: Essai\nconfig:\n  theme: base\n---\n%% note\n%%{init: {"theme":"base"}}%%\nflowchart TD\n    %% autre\n    A --> B\n\n    B -> C\n';
    assert.deepEqual(lignesConservees(code).map((i) => i + 1), [9, 11, 12, 13, 14]);
    assert.equal(localiser(code, erreurJison(4, 5)).ligne, 13);
    // Fin du code atteinte : dernière ligne écrite
    assert.deepEqual(localiser('flowchart TD\n    A --> B\n\n', erreurJison(4)), { ligne: 2, colonne: null, finDeCode: true });
    // Erreurs de l'analyseur Langium (camembert, architecture…) et des écritures de FUSAIN
    assert.equal(localiser('pie\n    "A" : 1,5\n', { message: 'Parsing failed: Lexer error on line 2, column 13: x' }).ligne, 2);
    assert.equal(localiser('carte monde\npalete: theme\n', { message: 'Ligne 2 : option inconnue « palete ».' }).ligne, 2);
    // Le diagramme de flux ne numérote pas ses lignes vides
    assert.equal(localiser('sankey-beta\n\nA,B,1\nC,D,x\n', erreurJison(3)).ligne, 4);
});

test('diagnostic : objet visé, cause et réparation attendue sur un corpus de fautes', () => {
    const cas = [
        ['flowchart TD\n    A --> B\n    B -> C\n', erreurJison(3), 3, 'lien', '    B --> C'],
        ['flowchart LR\n    A => B\n', erreurJison(2), 2, 'lien', '    A ==> B'],
        ['flowchart TD\n    A[Texte (détail)] --> B\n', erreurJison(2), 2, 'etape', '    A["Texte (détail)"] --> B'],
        ['flowchart TD\n    A["Texte] --> B\n', erreurJison(2), 2, 'lien', '    A["Texte"] --> B'],
        ['flowchart TD\n    A -->|oui B\n', erreurJison(2), 2, 'lien', '    A -->|oui| B'],
        ['flowchart TD\n    A[“Texte (x)”] --> B\n', erreurJison(2), 2, 'lien', '    A["Texte (x)"] --> B'],
        ['flowchart TD\n    subgrap g [G]\n        A --> B\n    end\n', erreurJison(2), 2, 'groupe', '    subgraph g [G]'],
        ['sequenceDiagram\n    A->>B texte\n', erreurJison(2), 2, 'message', '    A->>B: texte'],
        ['sequenceDiagram\n    A=>B: texte\n', erreurJison(2), 2, 'message', '    A->>B: texte'],
        ['sequenceDiagram\n    participan A as Agent\n', erreurJison(2), 2, 'participant', '    participant A as Agent'],
        ['sequenceDiagram\n    A->>B: x\n    Note A: texte\n', erreurJison(3), 3, 'note', '    Note right of A: texte'],
        ['stateDiagram-v2\n    A -> B\n', erreurJison(2), 2, 'transition', '    A --> B'],
        ['erDiagram\n    A ||--o{ B\n', erreurJison(2), 2, 'relation', '    A ||--o{ B : ""'],
        ['erDiagram\n    A 1--* B : a\n', erreurJison(2), 2, 'relation', '    A ||--o{ B : a'],
        ['erDiagram\n    A {\n        nom\n    }\n', erreurJison(3), 3, 'attribut', '        string nom'],
        ['pie\n    Agents : 12,5\n', { message: 'Parsing failed: Lexer error on line 2, column 13' }, 2, 'part', '    "Agents" : 12.5'],
        ['gantt\n    dateFormat YYYY-MM-DD\n    section S\n    Tache t1, 2026-01-05, 3 jours\n', erreurJison(4), 4, 'tache', '    Tache :t1, 2026-01-05, 3d'],
        ['architecture-beta\n    service a(server)[A]\n    service b(server)[B]\n    a -- b\n', { message: 'Parsing failed: Parse error on line 4, column 9' }, 4, 'liaison', '    a:R -- L:b'],
        ['sankey-beta\n\nBudget,Santé publique,400\n', erreurJison(2), 3, 'flux', 'Budget,Sante publique,400'],
        ['gitGraph\n    commit id: v1\n', { message: 'Parsing failed: Parse error on line 2, column 16' }, 2, 'commit', '    commit id: "v1"'],
        ['packet-beta\n    0-3 "Version"\n', { message: 'Parsing failed: Parse error on line 2, column 9' }, 2, 'champ', '    0-3: "Version"'],
        ['requirementDiagram\n    requirement r {\n        risk: élevé\n    }\n', erreurJison(3), 3, 'propriete', '        risk: high'],
        ['C4Context\n    Rel(a, b)\n', erreurJison(2), 2, 'relation', '    Rel(a, b, "")'],
        ['carte monde\npalete: theme\n', { message: 'Ligne 2 : option inconnue « palete ».' }, 2, 'option', 'palette: theme'],
        ['diapo titre\ntitr: Bonjour\n', { message: 'Ligne 2 : champ inconnu pour la mise en page « Page de titre ».' }, 2, 'champ', 'titre: Bonjour'],
    ];
    for (const [code, erreur, ligne, objet, attendue] of cas) {
        const d = diagnostiquer(code, erreur);
        const nom = code.split('\n')[1].trim();
        assert.equal(d.ligne, ligne, `${nom} : ligne`);
        assert.equal(d.objet?.id, objet, `${nom} : objet`);
        assert.ok(d.cause, `${nom} : cause`);
        assert.ok(d.propositions.some((p) => p.apres === attendue), `${nom} : ${JSON.stringify(d.propositions.map((p) => p.apres))}`);
        // Une réparation ne touche que la ligne fautive
        const p = d.propositions.find((x) => x.apres === attendue);
        const avant = code.split('\n');
        const apres = p.code.split('\n');
        assert.equal(apres.length, avant.length);
        assert.equal(apres.filter((l, k) => l !== avant[k]).length, 1, nom);
        // Dernier recours : mise en commentaire (Mermaid) ou suppression (écritures de FUSAIN)
        assert.ok(d.propositions.some((x) => x.apres.trim().startsWith('%%') || x.libelle === 'Supprimer cette ligne'), `${nom} : recours`);
    }
});

test('diagnostic : la ligne précédant celle désignée est contrôlée aussi', () => {
    const erreurLigne = (n) => ({ message: `Parse error on line ${n}:`, hash: { loc: { first_line: n, first_column: 0 } } });
    // Camembert : guillemet non fermé ligne 3, signalé par Mermaid à la ligne 4
    const pie = 'pie\n  "A" : 10\n  "B : 20\n\n  %% note\n  "C" : 5';
    const d = diagnostiquer(pie, erreurLigne(4));
    assert.equal(d.ligne, 4);
    assert.equal(d.precedente?.ligne, 3);
    assert.ok(d.cause.includes('ligne 3'), d.cause);
    const r = d.propositions.find((p) => p.ligne === 3);
    assert.equal(r?.apres.trim(), '"B" : 20');
    assert.match(r.libelle, /^Ligne 3 : /);
    assert.equal(r.code.split('\n')[5], '  "C" : 5');
    // Ligne précédente correcte : rien n'est ajouté
    const d2 = diagnostiquer('flowchart LR\n  A --> B\n  B -> C', erreurLigne(3));
    assert.equal(d2.precedente, undefined);
    assert.ok(d2.propositions.every((p) => p.ligne === 3));
    // L'en-tête n'est jamais la « ligne précédente »
    assert.ok(diagnostiquer('pie\n  "B : 20', erreurLigne(2)).propositions.every((p) => p.ligne === 2));
    // Libellé entre guillemets abandonné : guillemet et crochet fermés ensemble
    const d3 = diagnostiquer('flowchart LR\n  A --> B["Texte\n  B --> C', erreurLigne(2));
    assert.ok(d3.propositions.map((p) => p.apres.trim()).includes('A --> B["Texte"]'));
});

test('diagnostic : en-tête, sens, blocs ouverts ou fermés en trop, carte mentale', () => {
    let d = diagnostiquer('flowchar TD\n    A --> B\n', { message: 'No diagram type detected matching given configuration' });
    assert.equal(d.ligne, 1);
    assert.equal(d.propositions[0].apres, 'flowchart TD');
    d = diagnostiquer('sequence\n    A->>B: x\n', { message: 'No diagram type detected' });
    assert.equal(d.propositions[0].apres, 'sequenceDiagram');
    d = diagnostiquer('flowchart TOP\n    A --> B\n', erreurJison(1));
    assert.deepEqual(d.propositions.map((p) => p.apres), ['flowchart TD', 'flowchart LR']);
    // end manquant : désigné à l'ouverture du groupe, fermeture proposée en fin de code et après le contenu décalé
    d = diagnostiquer('flowchart TD\n    subgraph g [G]\n        A --> B\n    C --> D\n', erreurJison(6));
    assert.equal(d.ligne, 2);
    assert.equal(d.objet.id, 'groupe');
    assert.deepEqual(d.propositions.map((p) => p.code.split('\n').indexOf('    end')), [4, 3]);
    // end en trop : la ligne est désignée, sa suppression proposée
    d = diagnostiquer('flowchart TD\n    A --> B\n    end\n    C --> D\n', erreurJison(3));
    assert.equal(d.ligne, 3);
    assert.equal(d.propositions[0].code, 'flowchart TD\n    A --> B\n    C --> D\n');
    // Accolade jamais fermée, erreur signalée sur la dernière ligne
    d = diagnostiquer('stateDiagram-v2\n    state A {\n        B --> C\n', erreurJison(3));
    assert.equal(d.ligne, 2);
    assert.ok(d.propositions.some((p) => p.apres === '    }'));
    // Boucle de séquence non fermée
    d = diagnostiquer('sequenceDiagram\n    loop Chaque jour\n        A->>B: x\n', erreurJison(4));
    assert.equal(d.objet.id, 'bloc');
    // Carte mentale : une seule racine
    d = diagnostiquer('mindmap\n  racine\n  autre\n', { message: 'There can be only one root. No parent could be found for ("autre")' });
    assert.equal(d.ligne, 3);
    assert.equal(d.propositions[0].apres, '    autre');
    // « end » comme identifiant : renommé dans tout le code
    d = diagnostiquer('flowchart TD\n    A --> end\n    end --> B\n', erreurJison(2));
    assert.ok(d.propositions.some((p) => p.code === 'flowchart TD\n    A --> fin\n    fin --> B\n'));
});

test('diagnostic : libellé hostile, distances, aucun diagnostic hors de propos', () => {
    const hostile = 'flowchart TD\n    A[<img src=x onerror=alert(1)> (x)] --> B\n';
    const d = diagnostiquer(hostile, erreurJison(2));
    // La réparation reste du texte, mis entre guillemets, sans rien perdre ni ajouter
    assert.ok(d.propositions.some((p) => p.apres === '    A["<img src=x onerror=alert(1)> (x)"] --> B'));
    assert.ok(d.propositions.every((p) => typeof p.code === 'string' && typeof p.libelle === 'string'));
    assert.equal(distance('flowchar', 'flowchart'), 1);
    assert.equal(distance('ab', 'ba'), 1);
    assert.equal(plusProche('participan', ['participant', 'actor']), 'participant');
    assert.equal(plusProche('xyz', ['participant', 'actor']), null);
    // Erreur sans position (limite de taille) : pas de ligne inventée
    assert.equal(diagnostiquer('flowchart TD\n    A --> B\n', { message: 'Maximum text size in diagram exceeded' }).ligne, null);
});

test('CSS : les échappements ne contournent pas le filtre des ressources extérieures', () => {
    assert.equal(decoderCss('\\75 rl(x)'), 'url(x)');
    assert.equal(decoderCss('@\\69mport'), '@import');
    assert.equal(decoderCss('a\\:b'), 'a:b');
    assert.equal(decoderCss('fill:red'), 'fill:red');
    assert.ok(cssExterieur('fill:\\75rl(https://exemple.fr/x.png)'));
    assert.ok(cssExterieur('background:image-set("https://exemple.fr/x.png" 1x)'));
    assert.ok(cssExterieur('@\\69mport "https://exemple.fr/a.css"'));
    assert.ok(!cssExterieur('fill:url(#degrade)'));
    assert.ok(!cssExterieur('fill:#ff0000;stroke-width:2px'));
});

test('directives : en-tête avec espaces, directive non fermée, clé « img » entre guillemets', () => {
    const tete = nettoyerCode('--- \nconfig:\n  flowchart:\n    htmlLabels: true\n---\nflowchart TD\n  A --> B');
    assert.ok(!tete.includes('htmlLabels'));
    assert.throws(() => nettoyerCode('---\nconfig:\n  logLevel: 0\nflowchart TD\n  A --> B'));
    const ouverte = nettoyerCode('flowchart TD\n  A --> B\n%%{init: {"flowchart":{"htmlLabels":true}}');
    assert.ok(!ouverte.includes('%%{'));
    const fermee = nettoyerCode('%%{init: {"theme":"forest"}}%%\nflowchart TD\n  A --> B');
    assert.ok(fermee.includes('%%{init: {"theme":"forest"}}%%'));
    const image = nettoyerCode('flowchart TD\n  A@{ "img": "https://exemple.fr/p.png", label: "x" }');
    assert.ok(!image.includes('exemple.fr'));
    assert.ok(nettoyerCode('flowchart TD\n  A@{ icon: "dsfr:user-line" }').includes('dsfr:user-line'));
});

test('diagnostic : une ligne très longue ne fige pas le diagnostic', async () => {
    const { diagnostiquer } = await import('../js/diagnostic.js');
    const debut = Date.now();
    diagnostiquer('pie\n  1' + ' '.repeat(20000) + '"', new Error('Parse error on line 2'));
    diagnostiquer('treemap-beta\n  a' + ' '.repeat(20000) + '"x', new Error('Parse error on line 2'));
    assert.ok(Date.now() - debut < 2000);
});

test('édition visuelle : une ligne longue et piégée ne fige pas la lecture (S11, S12)', async () => {
    const { controlerCode } = await import('../js/controles.js');
    const { ligneTropLongue, LIGNE_MAX_EDITION } = await import('../js/securite.js');
    const sequence = editeurPour('sequence');
    const pieges = [
        ['flowchart', 'flowchart TD\n  A@{ ' + ' '.repeat(20000) + '!'],
        ['flowchart', 'flowchart TD\n  A@{ ' + '\t'.repeat(20000) + '!'],
        ['sequence', 'sequenceDiagram\n  A->' + ' '.repeat(20000) + 'x'],
        ['sequence', 'sequenceDiagram\n  A' + ' '.repeat(5000) + '->' + ' '.repeat(5000) + 'B' + ' '.repeat(5000)],
        ['sequence', 'sequenceDiagram\n  A' + '->'.repeat(10000)],
    ];
    for (const [type, code] of pieges) {
        const debut = Date.now();
        try { editeurPour(type).analyser(code); } catch { /* refus attendu */ }
        controlerCode(code);
        assert.ok(Date.now() - debut < 2000, `lecture trop lente : ${type} ${JSON.stringify(code.slice(0, 30))}`);
    }
    // Sous la limite de longueur, les lectures elles-mêmes restent rapides
    const debut = Date.now();
    try { logigramme.analyser('flowchart TD\n  A@{ ' + ' '.repeat(LIGNE_MAX_EDITION - 10) + '!'); } catch { /* refus attendu */ }
    try { sequence.analyser('sequenceDiagram\n  A->' + ' '.repeat(LIGNE_MAX_EDITION - 10) + 'x'); } catch { /* refus attendu */ }
    assert.ok(Date.now() - debut < 500);
    // Garde : numéro de la première ligne trop longue, 0 sinon
    assert.equal(ligneTropLongue('a\nb'), 0);
    assert.equal(ligneTropLongue('a\n' + 'b'.repeat(LIGNE_MAX_EDITION + 1) + '\nc'), 2);
    assert.equal(ligneTropLongue('x'.repeat(LIGNE_MAX_EDITION)), 0);
    // Lectures inchangées
    assert.deepEqual(logigramme.analyser('flowchart TD\n  A e1@--> B\n  e1@{   animation: fast   }').liens[0].proprietes, 'animation: fast');
    const m = sequence.analyser('sequenceDiagram\n  Alice->>+Bob: Bonjour : ça va\n  Bob-->>-Alice:Oui\n  A-B->C: t\n  A<<-->>B: d');
    assert.deepEqual(m.items.map((i) => [i.de, i.fleche, i.activation, i.vers, i.texte]), [
        ['Alice', '->>', '+', 'Bob', 'Bonjour : ça va'], ['Bob', '-->>', '-', 'Alice', 'Oui'], ['A-B', '->', '', 'C', 't'], ['A', '<<-->>', '', 'B', 'd'],
    ]);
    assert.throws(() => sequence.analyser('sequenceDiagram\n  A->>B sans texte'), /n'est pas gérée par l'édition visuelle/);
});

test('éditeurs : accTitle/accDescr gardés, entités gardées, « %% » protégé, linkStyle suivi', () => {
    const etats = editeurPour('stateDiagram');
    const e = etats.ecrire(etats.analyser('stateDiagram-v2\n  accTitle: Cycle\n  [*] --> A'));
    assert.ok(e.includes('accTitle: Cycle') && !e.includes('as accTitle'));
    const lg = editeurPour('flowchart');
    const m = lg.analyser('flowchart TD\n  A --> B\n  B --> C\n  C --> D\n  linkStyle 2 stroke:red');
    m.liens.splice(0, 1);
    const ecrit = lg.ecrire(m);
    assert.ok(ecrit.includes('linkStyle 1 stroke:red') && !ecrit.includes('linkStyle 2'));
    const st = lg.ecrire(lg.analyser('flowchart TD\n  A --> B\n  style A font-family:Marianne,arial,stroke:#000'));
    assert.ok(st.includes('font-family:Marianne,arial'));
    // Entité écrite dans le code : gardée telle quelle à la réécriture
    const coeur = lg.ecrire(lg.analyser('flowchart TD\n    A[Avec #quot;guillemets#quot; et #9829;] --> B'));
    assert.ok(coeur.includes('#9829;'));
    const g = editeurPour('gantt');
    const gm = g.analyser('gantt\n  dateFormat YYYY-MM-DD\n  section S\n  Tache :2026-01-01, 2d');
    gm.lignes.find((l) => l.t === 'tache').nom = '%% revoir';
    assert.ok(!/^\s*%%/m.test(g.ecrire(gm).split('\n').slice(3).join('\n')));
    assert.throws(() => etats.analyser('stateDiagram-v2\n  [*] --> Still:::lent'));
});

test('ZIP : une archive dont le contenu dépasse la taille admise est arrêtée', async () => {
    const { ecrireZip, lireZip } = await import('../js/zip.js');
    const archive = await ecrireZip([{ nom: 'a.txt', donnees: 'a'.repeat(200000) }]);
    const lire = await lireZip(archive, { tailleMax: 1000 });
    await assert.rejects(() => lire('a.txt'));
    assert.equal((await (await lireZip(archive))('a.txt')).length, 200000);
});

test('PlantUML : traduction des familles et compatibilité avec l\'édition visuelle', async () => {
    const { traduirePlantUml, detecterFamillePlantUml } = await import('../js/plantuml.js');
    const exemples = [
        ['sequence', '@startuml\nactor "Usager" as u\nparticipant "Portail" as p\nu -> p : Dépôt\np --> u : Accusé\n@enduml'],
        ['classDiagram', '@startuml\nclass Dossier {\n  +id : String\n  +valider()\n}\nclass Piece\nDossier "1" *-- "0..*" Piece : contient\n@enduml'],
        ['stateDiagram', '@startuml\n[*] --> Brouillon\nBrouillon --> Instruit : déposer\nInstruit --> [*]\n@enduml'],
        ['erDiagram', '@startuml\nentity "DOSSIER" as d {\n  * id : int <<PK>>\n  statut : string\n}\nentity "PIECE" as p\nd ||--o{ p : "comporte"\n@enduml'],
        ['activity', '@startuml\nstart\n:Recevoir le dossier;\nif (Complet ?) then (oui)\n  :Instruire;\nelse (non)\n  :Relancer;\nendif\nstop\n@enduml'],
        ['component', '@startuml\npackage "Socle" {\n  [Portail] --> [API]\n  [API] --> (Instruction)\n}\n@enduml'],
        ['c4', '@startuml\nPerson(u, "Usager", "Citoyen")\nSystem(s, "FUSAIN", "Éditeur")\nRel(u, s, "Utilise")\n@enduml'],
        ['mindmap', '@startmindmap\n* FUSAIN\n** Éditeur\n*** Visuel\n*** Code\n** Diaporama\n@endmindmap'],
        ['gantt', '@startgantt\nProject starts 2026-01-05\n-- Cadrage --\n[Analyse] as [a] lasts 5 days\n[Recette] lasts 3 days\n[a] -> [Recette]\n@endgantt'],
    ];
    for (const [familleAttendue, puml] of exemples) {
        assert.equal(typeDiagramme(puml), 'plantuml');
        assert.equal(detecterFamillePlantUml(puml), familleAttendue);
        const traduit = traduirePlantUml(puml);
        const typeCible = typeDiagramme(traduit);
        const editeur = editeurPour(typeCible);
        assert.ok(editeur, `pas d'éditeur pour la traduction de ${familleAttendue} (${typeCible})`);
        const modele = editeur.analyser(traduit);
        assert.ok(editeur.ecrire(modele).length > 10, familleAttendue);
    }
    assert.throws(() => traduirePlantUml('@startuml\nA -> B : test'), /non fermé/);
});

test('diapo : taille de police et alignement (@style gauche, centre, droite, justifie)', async () => {
    const diapo = editeurPour('diapo');
    const m = diapo.analyser('diapo colonnes\n- Colonne A | Texte A\n- Colonne B | Texte B\n');
    assert.deepEqual(diapo.lireStyle(m, 'defaut'), { taille: null, align: '' });
    diapo.definirStyle(m, 'defaut', { taille: 18, align: 'justifie' });
    diapo.definirStyle(m, 'e:0.0', { taille: 26, align: 'centre' });
    diapo.definirStyle(m, 'e:1.1', { taille: 14, align: 'droite' });
    const code = diapo.ecrire(m);
    assert.ok(code.includes('@style defaut taille=18 align=justifie'));
    assert.ok(code.includes('@style e:0.0 taille=26 align=centre'));
    assert.ok(code.includes('@style e:1.1 taille=14 align=droite'));
    const relu = diapo.analyser(code);
    assert.equal(diapo.ecrire(relu), code);
    assert.deepEqual(diapo.lireStyle(relu, 'defaut'), { taille: 18, align: 'justifie' });
    assert.deepEqual(diapo.lireStyle(relu, 'e:0.0'), { taille: 26, align: 'centre' });
    assert.deepEqual(diapo.lireStyle(relu, 'e:1.1'), { taille: 14, align: 'droite' });

    const libre = diapo.analyser('diapo libre\n# Titre\nParagraphe libre\n- Puce\n@style b:1 taille=22 align=gauche\n');
    assert.deepEqual(diapo.lireStyle(libre, 'b:1'), { taille: 22, align: 'gauche' });
    assert.equal(diapo.ecrire(diapo.analyser(diapo.ecrire(libre))), diapo.ecrire(libre));
});

// ---------- 0.26.0 : édition visuelle de tout le document de démonstration ----------

test('document de démonstration : accepté par le lecteur de fichiers (sinon l\'application ouvre en silence un document vide)', async () => {
    const { readFileSync } = await import('node:fs');
    const doc = lireJson(readFileSync(new URL('../presentation-fusain.fusain.json', import.meta.url), 'utf8'));
    assert.ok(doc.pages.length >= 80);
    assert.ok(doc.alias.length > 0, 'alias du routage Comware gardés dans le document');
});

test('document de démonstration : chaque page a un éditeur visuel, et sa réécriture est stable', async () => {
    const { readFileSync } = await import('node:fs');
    const doc = JSON.parse(readFileSync(new URL('../presentation-fusain.fusain.json', import.meta.url), 'utf8'));
    for (const [i, page] of doc.pages.entries()) {
        if (!page.code.trim()) continue;
        const editeur = editeurPour(typeDiagramme(page.code));
        assert.ok(editeur, `page ${i + 1} sans éditeur visuel (${typeDiagramme(page.code)})`);
        const une = editeur.ecrire(editeur.analyser(page.code));
        assert.equal(editeur.ecrire(editeur.analyser(une)), une, `page ${i + 1} : réécriture instable`);
        // Rien n'est laissé de côté : chaque ligne du code d'origine se retrouve, à la mise en forme près
        const lignes = (c) => c.split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).filter(Boolean);
        const relu = lignes(une);
        const perdues = lignes(page.code).filter((l) => !relu.includes(l)
            && !/^(localiser|valide|FICHIER_FUSAIN|PAGE|"Code Mermaid)|\[\d\.\d0\]|\s0\.\d0$/.test(l)); // chaînes de liens et nombres réécrits
        assert.deepEqual(perdues, [], `page ${i + 1} : lignes perdues`);
    }
});

test('logigramme : style d\'un lien (couleur, épaisseur, animation) réglé sans perdre le reste', async () => {
    const { reglerStyleLien, animationLien, lireStyleLien } = await import('../js/diagrammes/logigramme.js');
    let st = reglerStyleLien('stroke:#000091,stroke-width:3px,opacity:0.5', 'animation', 'rapide');
    assert.equal(animationLien(st), 'rapide');
    assert.ok(st.includes('animation:dash 8s linear infinite') && st.includes('opacity:0.5'));
    st = reglerStyleLien(st, 'animation', '');
    assert.equal(st, 'stroke:#000091,stroke-width:3px,opacity:0.5');
    st = reglerStyleLien(st, 'stroke', '#c9191e');
    assert.deepEqual(lireStyleLien(st)[0], ['stroke', '#c9191e']);
    assert.equal(reglerStyleLien('stroke-width:2px', 'stroke-width', ''), null);
    const m = logigramme.analyser('flowchart LR\n    A --> B\n    B --> C\n    linkStyle 1 stroke:#297254,stroke-width:3px\n');
    m.liens[0].style = reglerStyleLien(null, 'animation', 'lente');
    const code = logigramme.ecrire(m);
    assert.match(code, /linkStyle 0 stroke-dasharray:9 5,stroke-dashoffset:900,animation:dash 20s linear infinite/);
    assert.match(code, /linkStyle 1 stroke:#297254,stroke-width:3px/);
});

test('flux d\'agents (agentflow-beta) : natures d\'étape, agents, zone commune et liens relus et réécrits', () => {
    const agents = editeurPour('agentflow');
    assert.equal(agents, logigramme);
    const code = 'agentflow-beta LR\n    a["Demande"]@{ shape: input }\n    flow accueil["Agent d\'accueil"]\n        t["Trier"]@{ shape: task }\n        d{"Complet ?"}@{ shape: decision }\n    end\n    global\n        g["Guide"]@{ shape: refdoc }\n    end\n    a --> accueil\n    t -.- g\n    d --x t\n    d -->|"oui"| a\n';
    const m = agents.analyser(code);
    assert.equal(m.agents, true);
    assert.deepEqual(m.noeuds.map((n) => n.nature), ['input', 'task', 'decision', 'refdoc']);
    assert.deepEqual(m.groupes.map((g) => [g.titre, Boolean(g.global)]), [['Agent d\'accueil', false], ['', true]]);
    const une = agents.ecrire(m);
    assert.match(une, /^agentflow-beta LR\n/);
    assert.match(une, /flow accueil\["Agent d'accueil"\]/);
    assert.match(une, /\n {4}global\n/);
    assert.match(une, /d\{"Complet \?"\}@\{ shape: decision \}/);
    assert.equal(agents.ecrire(agents.analyser(une)), une);
    assert.throws(() => agents.analyser('agentflow-beta TB\n    a["A"]@{ shape: inconnue }\n'), /pas gérée/);
});

test('C4 : UpdateRelStyle rattaché à sa relation, suivi lors d\'une inversion, retiré avec la couleur', () => {
    const c4 = editeurPour('C4Context');
    const code = 'C4Context\n    Person(a, "A")\n    System(b, "B")\n    Rel(a, b, "Utilise")\n    UpdateRelStyle(a, b, $lineColor="#000091", $textColor="#000091")\n    UpdateElementStyle(a, $bgColor="red")\n';
    const m = c4.analyser(code);
    assert.deepEqual(m.relations[0].style, { lineColor: '#000091', textColor: '#000091' });
    assert.deepEqual(m.brut, ['UpdateElementStyle(a, $bgColor="red")']);
    assert.equal(c4.ecrire(c4.analyser(c4.ecrire(m))), c4.ecrire(m));
    [m.relations[0].de, m.relations[0].vers] = [m.relations[0].vers, m.relations[0].de];
    assert.match(c4.ecrire(m), /UpdateRelStyle\(b, a, \$lineColor="#000091"/);
    delete m.relations[0].style;
    assert.doesNotMatch(c4.ecrire(m), /UpdateRelStyle/);
});

test('architecture : la barre oblique et la parenthèse restent dans les libellés', () => {
    const archi = editeurPour('architecture');
    const code = 'architecture-beta\n    service imp(server)[Imprimante A3/A4 (couleur)]\n';
    assert.equal(archi.ecrire(archi.analyser(code)), code);
});

test('cadre Cynefin : domaines, situations et passages', () => {
    const cy = editeurPour('cynefin');
    const code = 'cynefin-beta\n    title Situations\n    complex\n        "Explorer"\n    clear\n        "Appliquer"\n    complex --> clear : "Stabilisé"\n';
    const m = cy.analyser(code);
    assert.equal(cy.ecrire(m), code);
    cy.renommer(m, 's:0', 'Texte "cité"');
    cy.relier(m, 'd:clear', 'd:chaotic');
    const une = cy.ecrire(m);
    assert.match(une, /"Texte ”cité”"/);
    assert.match(une, /clear --> chaotic\n/);
    assert.equal(cy.ecrire(cy.analyser(une)), une);
});

test('carte de Wardley : position [visibilité, évolution], déplacement et renommage suivi par les liens', () => {
    const w = editeurPour('wardley');
    const code = 'wardley-beta\n    title Carte\n    anchor "Usager" [0.95, 0.50]\n    component "Démarche" [0.70, 0.40] (build)\n    "Usager" -> "Démarche"\n    evolve "Démarche" 0.80\n    note "Mutualiser" [0.30, 0.70]\n';
    const m = w.analyser(code);
    assert.equal(w.ecrire(m), code);
    w.deplacer(m, 'c:1', 0.25, 0.6);
    w.renommer(m, 'c:1', 'Démarche en ligne');
    const une = w.ecrire(m);
    assert.match(une, /component "Démarche en ligne" \[0\.60, 0\.25\] \(build\)/);
    assert.match(une, /"Usager" -> "Démarche en ligne"/);
    assert.match(une, /evolve "Démarche en ligne" 0\.80/);
    w.supprimer(m, 'c:1');
    assert.doesNotMatch(w.ecrire(m), /Démarche|->|evolve/);
});

test('cas d\'utilisation : acteurs, limites, relations et textes nettoyés', () => {
    const uc = editeurPour('usecase');
    const code = 'usecase-beta\n    direction LR\n    actor Agent("Agent instructeur")\n    systemBoundary "Téléservice"\n        Deposer("Déposer")\n        Joindre["Joindre"]\n    end\n    Agent -- dépose --> Deposer\n    Deposer ..> : include Joindre\n    Joindre --|> Deposer\n';
    const m = uc.analyser(code);
    assert.equal(uc.ecrire(m), code);
    uc.renommer(m, 'r:0', 'lit -- <b>(tout)</b>');
    uc.renommer(m, 'a:0', '`Agent "instructeur"');
    const une = uc.ecrire(m);
    assert.match(une, /Agent -- lit b tout \/b --> Deposer/);
    uc.renommer(m, 'r:0', 'a:::b');
    assert.equal(m.relations[0].texte, 'a::b');
    assert.match(une, /actor Agent\("’Agent ”instructeur”"\)/);
    uc.supprimer(m, 'b:0');
    assert.doesNotMatch(uc.ecrire(m), /systemBoundary/);
    assert.match(uc.ecrire(m), /\n {4}Deposer\("Déposer"\)/);
    assert.throws(() => uc.analyser('usecase-beta\n    actor A\n    A --> Inconnu\n'), /pas gérée par l'édition visuelle/);
});

test('modélisation par événements : identifiants sûrs, renumérotation et liens « ->> » suivis', () => {
    const ev = editeurPour('eventmodeling');
    const code = 'eventmodeling\n    tf 01 ui Ecran\n    tf 02 cmd Deposer { usager: texte }\n    tf 03 evt Depose\n    tf 04 rmo Liste ->> 03\n';
    const m = ev.analyser(code);
    assert.equal(ev.ecrire(m), code);
    ev.renommer(m, 'e:0', 'title écran d\'accueil');
    ev.renommer(m, 'e:2', '59 déposé');
    ev.supprimer(m, 'e:1');
    const une = ev.ecrire(m);
    assert.match(une, /tf 01 ui TitleEcranDAccueil/);
    assert.match(une, /tf 02 evt E59Depose/);
    assert.match(une, /tf 03 rmo Liste ->> 02/);
});

test('diagramme syntaxique : règles sur une ou plusieurs lignes, renommage reporté dans les expressions', () => {
    const rr = editeurPour('railroad-ebnf');
    assert.equal(rr, editeurPour('railroad-peg'));
    const code = 'railroad-ebnf-beta\n    title "Numéro"\n    numero = annee "-" rang ;\n    annee = chiffre chiffre ;\n    rang = chiffre+ ;\n    chiffre = "0" | "1" ;\n';
    const m = rr.analyser(code);
    assert.equal(rr.ecrire(m), code);
    rr.renommer(m, 'r:3', 'title chiffre');
    const une = rr.ecrire(m);
    assert.match(une, /annee = r_title_chiffre r_title_chiffre ;/);
    assert.match(une, /"0" \| "1"/);
    assert.equal(rr.analyser('railroad-ebnf-beta\n    a = "x"\n        | "y" ;\n').regles[0].expr, '"x" | "y"');
    const peg = rr.analyser('railroad-peg-beta\n    a <- "x" b ;\n    b <- "y" ;\n');
    assert.equal(rr.ecrire(peg), 'railroad-peg-beta\n    a <- "x" b ;\n    b <- "y" ;\n');
});

test('PlantUML : un diagramme de séquence s\'édite sans quitter PlantUML', async () => {
    const { traduirePlantUml } = await import('../js/plantuml.js');
    const pu = editeurPour('plantuml');
    const code = '@startuml\ntitle Dépôt\nautonumber\nactor "Usager" as u\ndatabase "Base" as bdd\nu -> bdd ++ : Déposer\n== Instruction ==\nnote right of bdd : Contrôle\nreturn Numéro\n@enduml';
    const m = pu.analyser(code);
    assert.deepEqual(m.participants.map((p) => p.forme), ['actor', 'database']);
    assert.equal(m.items.filter((x) => x.t === 'message').length, 2);
    const une = pu.ecrire(m);
    assert.match(une, /^@startuml\ntitle Dépôt\nautonumber\nactor "Usager" as u\ndatabase "Base" as bdd\n/);
    assert.match(une, /u -> bdd \+\+ : Déposer\n== Instruction ==\nnote right of bdd : Contrôle\nreturn Numéro\n@enduml/);
    assert.equal(pu.ecrire(pu.analyser(une)), une);
    // Les messages et notes repérés sur le dessin sont ceux de la traduction, dans le même ordre
    const traduit = editeurPour('sequence').analyser(traduirePlantUml(une));
    assert.equal(traduit.items.filter((x) => x.t === 'message').length, 2);
    assert.equal(traduit.items.filter((x) => x.t === 'note').length, 2);
    m.versMermaid = true;
    assert.equal(typeDiagramme(pu.ecrire(m)), 'sequence');
    assert.throws(() => pu.analyser('@startuml\nclass A\nclass B\nA <|-- B\n@enduml'), /Convertissez-le/);
});

test('séquence : supprimer un bloc retire tout son cadre, supprimer un participant retire ses activations', () => {
    const seq = editeurPour('sequence');
    const m = seq.analyser('sequenceDiagram\n    participant A\n    participant B\n    alt Oui\n        A->>B: un\n    else Non\n        A->>B: deux\n    end\n    activate B\n    B->>A: trois\n    deactivate B\n');
    seq.supprimer(m, 'i:2');
    assert.deepEqual(m.items.map((x) => x.ligne || x.texte), ['un', 'deux', 'activate B', 'trois', 'deactivate B']);
    seq.renommer(m, 'i:2', 'ignoré');
    assert.equal(m.items[2].ligne, 'activate B');
    seq.supprimer(m, 'i:2');
    assert.deepEqual(m.items.map((x) => x.ligne || x.texte), ['un', 'deux', 'trois']);
    const n = seq.analyser('sequenceDiagram\n    participant A\n    participant B\n    loop Chaque jour\n        A->>B: x\n    end\n    activate A\n    deactivate A\n');
    assert.equal(seq.texte(n, 'i:0'), 'Chaque jour');
    seq.renommer(n, 'i:0', 'Chaque nuit; vite');
    assert.equal(n.items[0].ligne, 'loop Chaque nuit, vite');
    seq.supprimer(n, 'p:0');
    assert.ok(!n.items.some((x) => /activate/.test(x.ligne || '')));
});

test('logigramme : libellé sur plusieurs lignes, identifiants et propriétés de liens, pointillé à texte fermé par « -.- »', async () => {
    const { proprieteLien } = await import('../js/diagrammes/logigramme.js');
    const code = 'flowchart LR\n    A@{ icon: "picto:serveur", label: "Ligne 1\nLigne 2", pos: "b" }\n    B\n    C\n    B e4@-.- C\n    e4@{ animation: fast}\n    A e1@-. un texte -.-  B\n    e1@{ animation: fast }\n';
    const m = logigramme.analyser(code);
    assert.equal(m.noeuds.find((n) => n.id === 'A').texte, 'Ligne 1\nLigne 2');
    assert.deepEqual(m.liens.map((l) => [l.id, l.trait, l.longueur, l.texte, proprieteLien(l, 'animation')]), [['e4', 'pointille', 1, '', 'fast'], ['e1', 'pointille', 1, 'un texte', 'fast']]);
    const une = logigramme.ecrire(m);
    assert.match(une, /label: "Ligne 1<br\/>Ligne 2"/);
    assert.match(une, /\n {4}B e4@-\.- C\n/);
    assert.match(une, /\n {4}A e1@-\.-\|"un texte"\| B\n/);
    assert.match(une, /\n {4}e4@\{ animation: fast \}\n {4}e1@\{ animation: fast \}\n/);
    assert.equal(logigramme.ecrire(logigramme.analyser(une)), une);
    assert.throws(() => logigramme.analyser('flowchart LR\n    A & B e1@--> C\n'), /identifiant de lien en double/);
    // Des propriétés qui ne visent plus aucun lien ne bloquent pas l'édition : la ligne est gardée telle quelle
    const orphelin = logigramme.analyser('flowchart LR\n    A --> B\n    e9@{ animation: fast }\n');
    assert.deepEqual(orphelin.brut, ['e9@{ animation: fast }']);
});

test('aide au débogage : lignes orphelines en rouge, énoncés découpés en jaune, sans fausse alerte sur la démonstration', async () => {
    const { controlerCode } = await import('../js/controles.js');
    const code = 'flowchart LR\n    A@{ icon: "picto:serveur", label: "Ligne 1\nLigne 2", pos: "b" }\n    B["B"]\n    C["Seul"]\n    A e1@--> B\n    e1@{ animation: fast }\n    e9@{ animation: fast }\n';
    assert.deepEqual(controlerCode(code).map((c) => [c.niveau, c.debut, c.fin]), [['decoupee', 2, 3], ['orpheline', 5, 5], ['orpheline', 8, 8]]);
    assert.match(controlerCode(code)[2].message, /« e9 »/);
    // Un nœud rangé dans un groupe relié n'est pas isolé ; un guillemet jamais fermé est signalé
    assert.deepEqual(controlerCode('flowchart LR\n    subgraph G ["G"]\n        X\n    end\n    Y --> G\n'), []);
    assert.equal(controlerCode('flowchart LR\n    A["ouvert\n    B --> C\n')[0].niveau, 'orpheline');
    const { readFileSync } = await import('node:fs');
    const doc = JSON.parse(readFileSync(new URL('../presentation-fusain.fusain.json', import.meta.url), 'utf8'));
    for (const page of doc.pages) assert.deepEqual(controlerCode(page.code), [], page.nom);
    for (const m of MODELES) assert.deepEqual(controlerCode(m.code), [], m.id);
});

test('placement à la souris : architecture — côtés de la liaison, liaison créée au besoin, rangement dans un groupe', async () => {
    const architecture = (await import('../js/diagrammes/architecture.js')).default;
    const m = architecture.analyser('architecture-beta\n    group g(cloud)[G]\n    service a(server)[A]\n    service b(server)[B]\n    service c(server)[C] in g\n    a:R --> L:b\n');
    architecture.placer(m, 'n:a', 'n:b', 'dessous');
    assert.deepEqual([m.liens.length, m.liens[0].coteDe, m.liens[0].coteVers, m.liens[0].flecheVers], [1, 'T', 'B', true]);
    architecture.placer(m, 'n:c', 'n:a', 'droite');
    assert.equal(m.services.find((x) => x.id === 'c').parent, '');
    assert.match(architecture.ecrire(m), /a:R -- L:c/);
    architecture.placer(m, 'n:b', 'g:g', 'dans');
    assert.equal(m.services.find((x) => x.id === 'b').parent, 'g');
    architecture.placer(m, 'n:b', null, null);
    assert.equal(m.services.find((x) => x.id === 'b').parent, '');
    assert.deepEqual(architecture.analyser(architecture.ecrire(m)), m);
});

test('placement à la souris : logigramme — liens invisibles selon le sens, même rang, groupes', async () => {
    const { default: logigramme } = await import('../js/diagrammes/logigramme.js');
    const m = logigramme.analyser('flowchart LR\n    A --> B\n    C\n    subgraph G ["G"]\n        D\n    end\n');
    logigramme.placer(m, 'n:C', 'n:B', 'droite');
    assert.match(logigramme.ecrire(m), /B ~~~ C/);
    logigramme.placer(m, 'n:C', 'n:A', 'gauche');
    let code = logigramme.ecrire(m);
    assert.ok(!code.includes('B ~~~ C') && code.includes('C ~~~ A'), code);
    // En LR, « en dessous » = même rang que B : mêmes prédécesseurs, écrit juste après B
    logigramme.placer(m, 'n:C', 'n:B', 'dessous');
    code = logigramme.ecrire(m);
    assert.ok(code.includes('A ~~~ C') && !code.includes('C ~~~ A'), code);
    assert.deepEqual(m.noeuds.map((n) => n.id), ['A', 'B', 'C', 'D']);
    // Placé à côté d'une étape d'un groupe, il rejoint ce groupe ; lâché dans le vide, il en sort
    logigramme.placer(m, 'n:C', 'n:D', 'droite');
    assert.equal(m.noeuds.find((n) => n.id === 'C').groupe, 'G');
    logigramme.placer(m, 'n:C', null, null);
    assert.equal(m.noeuds.find((n) => n.id === 'C').groupe, null);
    logigramme.placer(m, 'n:A', 'g:G', 'dans');
    assert.equal(m.noeuds.find((n) => n.id === 'A').groupe, 'G');
    // Les liens visibles ne sont jamais retirés ; un groupe ne se range pas dans lui-même
    assert.ok(m.liens.some((l) => l.de === 'A' && l.vers === 'B' && l.trait === 'plein'));
    logigramme.placer(m, 'g:G', 'g:G', 'dans');
    assert.equal(m.groupes[0].parent, null);
    const relu = logigramme.analyser(logigramme.ecrire(m));
    assert.equal(logigramme.ecrire(relu), logigramme.ecrire(m));
});

// ---------- Routage d'un commutateur Comware (ip route-static) et alias ----------
import * as routage from '../js/routage.js';

const ROUTES_FICTIVES = `ip route-static vpn-instance VRF_PROD 10.10.10.0 255.255.255.0 192.168.254.1 description via FW-PROD-ACTIF_App-Metier

ip route-static vpn-instance VRF_PROD 10.10.20.0 255.255.254.0 192.168.254.1 description via FW-PROD-ACTIF_BDD-Oracle
ip route-static vpn-instance VRF_PROD 10.10.30.0 255.255.255.128 192.168.254.2 description via FW-PARTENAIRES_Flux-SFTP
ip route-static vpn-instance VRF_PROD 10.10.10.0 255.255.255.0 192.168.254.1 description via FW-PROD-ACTIF_App-Metier
ip route-static vpn-instance VRF_DMZ_EXT 172.16.10.0 255.255.255.0 192.168.254.10 description via FW-DMZ-FRONT_Reverse-Proxy
ip route-static vpn-instance VRF_DMZ_EXT 172.16.20.0 255.255.255.240 192.168.254.10 description via FW-DMZ-FRONT_Portail-Client
ip route-static vpn-instance VRF_DMZ_EXT 172.16.30.0 255.255.255.0 192.168.254.11 description via FW-WAF_API-Publique
ip route-static vpn-instance VRF_ADMIN 10.250.1.0 255.255.255.0 192.168.254.50 description via FW-BASTION_Administration-Linux
ip route-static vpn-instance VRF_ADMIN 10.250.2.0 255.255.255.0 192.168.254.50 description via FW-BASTION_Hyperviseurs-ESXi
ip route-static vpn-instance VRF_ADMIN 10.250.99.0 255.255.255.192 192.168.254.51 description via FW-SEC_Sondes-SIEM-Logs
ip route-static vpn-instance VRF_VOIP 10.45.0.0 255.255.0.0 192.168.254.80 description via SBC-TELEPHONIE_Trunk-SIP
ip route-static vpn-instance VRF_VOIP 10.46.12.0 255.255.252.0 192.168.254.81 description via FW-TOIP_Postes-IP-Siege
ip route-static vpn-instance VRF_IOT_BATIMENT 172.22.5.0 255.255.255.0 192.168.254.90 description via FW-GTB_Controle-Acces-Badges
ip route-static vpn-instance VRF_IOT_BATIMENT 172.22.6.0 255.255.255.0 192.168.254.90 description via FW-GTB_Cameras-Videosurveillance
ip route-static 0.0.0.0 0.0.0.0 192.168.254.254 description via FW-INTERNET_Sortie-Par-Defaut`;

test('routage : routes statiques Comware → 14 routes, 1 doublon, 5 VRF et la table globale, masques en CIDR', () => {
    const lu = routage.lireRoutesComware(ROUTES_FICTIVES);
    assert.equal(lu.routes.length, 14);
    assert.equal(lu.bilan.doublons, 1);
    assert.deepEqual(lu.bilan.invalides, []);
    assert.deepEqual([...new Set(lu.routes.map((r) => r.vrf))], ['VRF_PROD', 'VRF_DMZ_EXT', 'VRF_ADMIN', 'VRF_VOIP', 'VRF_IOT_BATIMENT', '']);
    assert.deepEqual([...new Set(lu.routes.map((r) => r.longueur))].sort((a, b) => a - b), [0, 16, 22, 23, 24, 25, 26, 28]);
    const oracle = lu.routes.find((r) => r.cidr === '10.10.20.0/23');
    assert.equal(oracle.nh, '192.168.254.1');
    assert.equal(oracle.description, 'via FW-PROD-ACTIF_BDD-Oracle');
    assert.equal(lu.routes.at(-1).cidr, '0.0.0.0/0');
    assert.equal(lu.commutateur, '');
});

test('routage : autres syntaxes (longueur, interface, VRF du prochain saut, préférence, bits d\'hôte, refus)', () => {
    const l = routage.lireLigneRoute;
    const a = l('ip route-static 10.1.2.3 24 Vlan-interface10 192.168.1.1 preference 10 tag 5 description lien  de secours');
    assert.equal(a.cidr, '10.1.2.0/24');
    assert.equal(a.corrige, true);
    assert.equal(a.interface, 'Vlan-interface10');
    assert.equal(a.nh, '192.168.1.1');
    assert.equal(a.preference, 10);
    assert.equal(a.tag, 5);
    assert.equal(a.description, 'lien de secours');
    const b = l('ip route-static vpn-instance A 10.0.0.0 8 vpn-instance B 1.1.1.1 bfd echo-packet bfd-source 2.2.2.2');
    assert.equal(b.vrf, 'A');
    assert.equal(b.nhVrf, 'B');
    assert.equal(b.nh, '1.1.1.1');
    assert.equal(l('ip route-static 192.0.2.0 24 NULL0').interface, 'NULL0');
    assert.equal(l('ip route-static 10.0.0.0 255.0.255.0 1.1.1.1').erreur, 'masque non contigu');
    assert.equal(l('ip route-static 10.0.0.0 255.0.0.0').erreur, 'prochain saut manquant');
    assert.equal(l('ip route-static 300.0.0.0 8 1.1.1.1').erreur, 'réseau ou masque illisible');
    assert.equal(l('interface Vlan-interface10'), null);
    const lu = routage.lireRoutesComware(' sysname CŒUR-01\nipv6 route-static 2001:db8:: 32 NULL0\nundo ip route-static 10.0.0.0 8 1.1.1.1\nip route-static 10.0.0.0 255.0.255.0 1.1.1.1\nip route-static 10.0.0.0 8 1.1.1.1');
    assert.equal(lu.commutateur, 'CŒUR-01');
    assert.equal(lu.routes.length, 1);
    assert.equal(lu.bilan.ipv6, 1);
    assert.equal(lu.bilan.undo, 1);
    assert.deepEqual(lu.bilan.invalides.map((x) => x.ligne), [4]);
});

test('routage : alias « adresse = nom » (IP, CIDR, masque pointé), relus et réécrits', () => {
    const { alias, invalides } = routage.lireAlias('# commentaire\n192.168.254.1 = FW-PROD-ACTIF\n10.10.20.0 255.255.254.0 = Bases Oracle\n10.10.10.0/24;Applications métier\n10.10.30.0 25\tFlux SFTP\npas une adresse = x\n10.0.0.0/33 = y');
    assert.equal(alias.get('192.168.254.1'), 'FW-PROD-ACTIF');
    assert.equal(alias.get('10.10.20.0/23'), 'Bases Oracle');
    assert.equal(alias.get('10.10.10.0/24'), 'Applications métier');
    assert.equal(alias.get('10.10.30.0/25'), 'Flux SFTP');
    assert.deepEqual(invalides.map((x) => x.ligne), [6, 7]);
    assert.equal(routage.cleAlias('10.10.20.0 255.255.254.0'), routage.cleAlias('10.10.20.0/23'));
    assert.deepEqual(Object.fromEntries(routage.lireAlias(routage.ecrireAlias(alias)).alias), Object.fromEntries(alias));
    assert.ok(routage.ecrireAlias(alias).startsWith('192.168.254.1 = FW-PROD-ACTIF\n'));
});

test('routage : pages (vue d\'ensemble puis une page par VRF), alias sur les nœuds, secours en pointillé', async () => {
    const cfg = lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/comware-routes.cfg', import.meta.url)), 'utf8');
    const al = lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/comware-alias.txt', import.meta.url)), 'utf8');
    const lu = routage.lireRoutesComware(cfg);
    const { alias } = routage.lireAlias(al);
    assert.equal(lu.commutateur, 'CŒUR-DC-01');
    const r = routage.produirePagesRoutage(lu, alias);
    assert.deepEqual(r.pages.map((p) => p.nom), ['Routage — CŒUR-DC-01 : vue d\'ensemble', 'Routage — VRF_PROD', 'Routage — VRF_DMZ_EXT', 'Routage — VRF_ADMIN', 'Routage — VRF_VOIP', 'Routage — VRF_IOT_BATIMENT', 'Routage — Table globale']);
    assert.deepEqual(r.alertes, []);
    relireToutes(r.pages);
    const prod = r.pages[1].code;
    assert.ok(prod.includes('label: "FW-PROD-ACTIF<br/>192.168.254.1"'));
    assert.ok(prod.includes('label: "Bases Oracle<br/>10.10.20.0/23"'));
    assert.ok(prod.includes('label: "10.10.30.0/25"'), 'sans alias : le CIDR seul');
    // 10.10.40.0/24 : routé par deux pare-feu, un seul nœud ; la route de préférence 70 est en pointillé
    assert.equal((prod.match(/Recette<br\/>10\.10\.40\.0\/24/g) || []).length, 1);
    assert.match(prod, /-\.->\|"FW-PROD-SECOURS_Recette<br\/>préférence 70"\|/);
    assert.ok(r.pages[6].code.includes('illus:box-internet') && r.pages[6].code.includes('Internet<br/>0.0.0.0/0'));
    assert.ok(r.pages[6].code.includes('Interface NULL0'));
    assert.ok(r.pages[0].code.includes('label: "FW-PROD-ACTIF<br/>192.168.254.1<br/>3 sous-réseaux routés"'), 'vue d\'ensemble : décompte sous le prochain saut');
    assert.ok(!r.pages[0].code.includes('10.10.20.0/23'), 'la vue d\'ensemble ne détaille pas les sous-réseaux');
    // Sans description, une seule page, pictogrammes
    const u = routage.produirePagesRoutage(lu, alias, { presentation: 'unique', descriptions: false, jeu: 'picto' });
    assert.equal(u.pages.length, 1);
    assert.ok(!u.pages[0].code.includes('FW-PROD-ACTIF_App-Metier') && u.pages[0].code.includes('picto:internet'));
    // Découpe par prochain saut au-delà de parPage sous-réseaux
    const beaucoup = Array.from({ length: 50 }, (_, i) => `ip route-static vpn-instance V 10.${i}.0.0 16 192.168.0.${1 + (i % 2)}`).join('\n');
    const d = routage.produirePagesRoutage(routage.lireRoutesComware(beaucoup), new Map(), { parPage: 20 });
    assert.deepEqual(d.pages.map((p) => p.nom), ['Routage — Commutateur : vue d\'ensemble', 'Routage — V — 192.168.0.1 (1/2)', 'Routage — V — 192.168.0.1 (2/2)', 'Routage — V — 192.168.0.2 (1/2)', 'Routage — V — 192.168.0.2 (2/2)']);
    assert.ok(d.pages[0].code.includes('25 sous-réseaux routés<br/>→ 2 pages « Routage — V — 192.168.0.1 »'));
});

test('routage : noms piégés protégés, alias gardés avec le document (format 4)', () => {
    const lu = routage.lireRoutesComware('sysname SW <A> & "B"\nip route-static vpn-instance V_*1* 10.0.0.0 8 1.1.1.1 description via _a_ #x; | b');
    const r = routage.produirePagesRoutage(lu, new Map([['1.1.1.1', 'FW *x* <y>'], ['10.0.0.0/8', 'Réseau & #35; _z_']]));
    relireToutes(r.pages);
    const code = r.pages.map((p) => p.code).join('\n');
    assert.ok(!/<A>|<y>|\*x\*|&/.test(code.replace(/<br\/>/g, '')), code);
    const doc = { format: 'fusain', formatVersion: 3, application: 'x', document: { titre: 't', creeLe: '2026-11-28T00:00:00.000Z', modifieLe: '2026-11-28T00:00:00.000Z', theme: 'bleu-france' },
        pages: [{ id: 'p1', nom: 'P', format: 'A4', orientation: 'paysage', margesMm: 10, titre: '', sousTitre: '', piedDePage: '', description: '', ajustement: { mode: 'page', echelle: 100, alignement: 'centre' }, code: 'flowchart TD\n    A --> B\n' }] };
    assert.equal(lireJson(JSON.stringify(doc)).alias, undefined, 'un document de version 3 reste lisible, sans alias');
    const alias = [['192.168.254.1', 'FW-PROD-ACTIF'], ['10.10.20.0/23', 'Bases Oracle']];
    const relu = lireJson(serialiser({ ...doc, alias }));
    assert.equal(relu.formatVersion, 4);
    assert.deepEqual(relu.alias, alias);
    assert.equal(lireJson(serialiser({ ...doc, alias: [] })).alias, undefined);
    const casse = (a) => assert.throws(() => lireJson(JSON.stringify({ ...doc, alias: a })));
    casse([['10.10.20.5/23', 'bits d\'hôte']]);
    casse([['10.10.20.0 255.255.254.0', 'masque pointé : non normalisé']]);
    casse([['javascript:alert(1)', 'x']]);
    casse([['1.1.1.1', '']]);
    casse([['1.1.1.1', 'a\nb']]);
    casse([['1.1.1.1', 'a'], ['1.1.1.1', 'b']]);
    casse([['1.1.1.1', 'a', 'c']]);
    casse({ '1.1.1.1': 'a' });
});

// ---------- Texte riche des diapositives : gras, italique, barré, couleur, stabilo ----------
import * as riche from '../js/texte-riche.js';

test('texte riche : marques lues (gras, italique, barré, stabilo, couleur), imbriquées, sur plusieurs lignes', () => {
    const lire = (t) => riche.analyserTexteRiche(t).map((m) => [m.t, ['gras', 'italique', 'barre'].filter((k) => m[k]).join('+'), m.couleur, m.stabilo]);
    assert.deepEqual(lire('a **b** *c* ~~d~~ ==e=='), [['a ', '', '', ''], ['b', 'gras', '', ''], [' ', '', '', ''], ['c', 'italique', '', ''], [' ', '', '', ''], ['d', 'barre', '', ''], [' ', '', '', ''], ['e', '', '', '#fff200']]);
    assert.deepEqual(lire('[rouge]{rouge} [x]{#00F stabilo-vert gras italique barre}'), [['rouge', '', '#e1000f', ''], [' ', '', '', ''], ['x', 'gras+italique+barre', '#0000ff', '#8cf58c']]);
    assert.deepEqual(lire('**gras [et rouge]{rouge} *ital***'), [['gras ', 'gras', '', ''], ['et rouge', 'gras', '#e1000f', ''], [' ', 'gras', '', ''], ['ital', 'gras+italique', '', '']]);
    assert.deepEqual(lire('[ligne 1<br>ligne 2]{bleu}'), [['ligne 1<br>ligne 2', '', '#000091', '']]);
    // Restent du texte : marques entourées d'espaces, non fermées, réglage inconnu, échappements
    for (const t of ['5 * 3 = 15', 'a == b', '~~ seul', '*pas fermé', '[crochets] {accolades}', '[x]{fuchsia}', '[x]{stabilo-noir}', 'a*b c']) assert.deepEqual(lire(t), [[t, '', '', '']], t);
    assert.deepEqual(lire('\\*pas italique\\* \\[x\\]{rouge} \\=\\=x\\=\\='), [['*pas italique* [x]{rouge} ==x==', '', '', '']]);
    // « ** » non fermé : gras jusqu'au bout, comme avant cette syntaxe
    assert.deepEqual(lire('a **b'), [['a ', '', '', ''], ['b', 'gras', '', '']]);
    assert.equal(riche.texteSansMarques('Un **gros** [mot]{rouge} ==ici=='), 'Un gros mot ici');
    assert.equal(riche.aDesMarques('rien à voir'), false);
});

test('texte riche : écriture des morceaux, relue à l\'identique', () => {
    const V = riche.STYLE_VIDE;
    const m = (t, st = {}) => ({ ...V, t, ...st });
    const ecrit = riche.ecrireTexteRiche([m('Un '), m('mot gras ', { gras: true }), m('puis '), m('rouge', { couleur: '#e1000f' }), m(', '), m('surligné', { stabilo: '#fff200' }), m(', '), m('vert', { stabilo: '#8cf58c' }), m(', '), m('tout', { gras: true, italique: true, barre: true, couleur: '#123456', stabilo: '#fff200' })]);
    assert.equal(ecrit, 'Un **mot gras** puis [rouge]{rouge}, ==surligné==, [vert]{stabilo-vert}, [tout]{gras italique barre #123456 stabilo}');
    const relu = riche.analyserTexteRiche(ecrit);
    assert.equal(riche.ecrireTexteRiche(relu), ecrit);
    assert.equal(riche.ecrireTexteRiche([m('a*b [c]', { italique: true })], { echapper: true }), '*a\\*b \\[c\\]*');
    assert.deepEqual(riche.analyserTexteRiche('*a\\*b \\[c\\]*').map((x) => [x.t, x.italique]), [['a*b [c]', true]]);
    // Aller-retour sur un corpus de textes marqués
    for (const t of ['**a** *b* ~~c~~ ==d==', '[x]{vert} et [y]{stabilo-rose}', '**[gras rouge]{rouge}**', 'a<br>**b<br>c**']) {
        const une = riche.ecrireTexteRiche(riche.analyserTexteRiche(t));
        assert.equal(riche.ecrireTexteRiche(riche.analyserTexteRiche(une)), une, t);
        assert.equal(riche.texteSansMarques(une), riche.texteSansMarques(t), t);
    }
});

test('texte riche : couleurs reconnues, refus de tout ce qui n\'est pas une couleur', () => {
    assert.equal(riche.couleurTexte('ROUGE'), '#e1000f');
    assert.equal(riche.couleurTexte('#ABC'), '#aabbcc');
    for (const t of ['url(x)', 'red;fill:url(#a)', '#12345', 'javascript:', 'expression(1)']) assert.equal(riche.couleurTexte(t), '', t);
    assert.equal(riche.couleurStabilo('rose'), '#ff99dd');
    // Le code d'une diapositive garde les marques telles quelles : pas d'effet sur la structure
    const editeur = editeurPour('diapo');
    const code = 'diapo libre\n# Titre *en italique*\nUn [paragraphe]{rouge} avec ==stabilo== et ~~barré~~\n- [puce]{stabilo-bleu}\n';
    assert.equal(editeur.ecrire(editeur.analyser(code)), code);
});

test('Enregistrer sous : nom de fichier saisi', () => {
    assert.equal(nomEnregistrementSur('Schéma réseau été 2026'), 'Schéma réseau été 2026.fusain.json');
    assert.equal(nomEnregistrementSur('  plan.fusain.json '), 'plan.fusain.json');
    assert.equal(nomEnregistrementSur('plan.fusain'), 'plan.fusain.json');
    assert.equal(nomEnregistrementSur('sauvegarde.JSON'), 'sauvegarde.JSON');
    assert.equal(nomEnregistrementSur('../../etc/passwd'), 'etc-passwd.fusain.json');
    assert.equal(nomEnregistrementSur('a:b*c?"d"<e>|f\\g'), 'a-b-c-d-e-f-g.fusain.json');
    assert.equal(nomEnregistrementSur('ligne\nsuivante'), 'ligne-suivante.fusain.json');
    assert.equal(nomEnregistrementSur('plan.'), 'plan.fusain.json');
    for (const vide of ['', '   ', '...', '///', ' - ', null]) assert.equal(nomEnregistrementSur(vide), null, String(vide));
    assert.equal(nomEnregistrementSur('.cache'), 'cache.fusain.json');
    const long = nomEnregistrementSur('x'.repeat(300));
    assert.ok(long.length <= 120 && long.endsWith('.fusain.json'));
});

test('étape liée : choisie parmi les équipements du réseau du document', () => {
    const reseaux = [{ nom: 'essai.csv', equipements: [['SW-CŒUR', 'picto:commutateur', 1], ['SRV<A&B>', 'picto:serveur', 0], ['NAS-1', 'picto:stockage-nas', 0]], liaisons: [[0, 1, 'Gi1/0/1 – eth0', '']] }];
    const graphe = reseau.grapheReseau([], reseaux);
    assert.deepEqual(reseau.equipementsDuReseau(graphe).map((e) => e.nom), ['NAS-1', 'SRV<A&B>', 'SW-CŒUR']);
    const m = logigramme.analyser('flowchart TD\n    A@{ icon: "picto:commutateur", label: "SW-CŒUR", pos: "b" }\n    B["NAS-1"]\n');
    // Liaison connue : le lien porte les ports ; nom protégé pour Mermaid, icône reprise
    const etape = reseau.etapeEquipement(graphe, m, 'A', 'srv<a&b>');
    assert.deepEqual(etape, { nom: 'SRV<A&B>', texte: 'SRV#60;A#38;B#62;', icone: 'picto:serveur', lien: 'Gi1/0/1 – eth0', existant: null });
    const cle = logigramme.ajouterEtapeLiee(m, 'n:A', etape);
    const n = m.noeuds.find((x) => `n:${x.id}` === cle);
    assert.equal(n.icone, 'picto:serveur');
    const code = logigramme.ecrire(m);
    assert.match(code, /icon: "picto:serveur", label: "SRV#60;A#38;B#62;"/);
    assert.match(code, /A -->\|"Gi1\/0\/1 – eth0"\| n\d+/);
    // Équipement déjà sur la page : relié, pas recréé ; inconnu : rien
    const deja = reseau.etapeEquipement(graphe, m, 'A', 'NAS-1');
    assert.equal(deja.existant, 'B');
    const avant = m.noeuds.length;
    assert.equal(logigramme.ajouterEtapeLiee(m, 'n:A', deja), 'n:B');
    assert.equal(m.noeuds.length, avant);
    assert.ok(m.liens.some((l) => l.de === 'A' && l.vers === 'B' && l.texte === ''));
    assert.equal(reseau.etapeEquipement(graphe, m, 'A', 'inconnu'), null);
    // Sans choix : étape vierge, comme avant
    const vierge = logigramme.ajouterEtapeLiee(m, 'n:A', null);
    assert.equal(m.noeuds.find((x) => `n:${x.id}` === vierge).texte, 'Nouvelle étape');
});

test('étape liée : équipements intermédiaires du chemin, ports dans le sens du chemin', () => {
    const reseaux = [{ nom: 'cascade.csv', equipements: [['CŒUR', 'picto:commutateur-niveau-3', 1], ['DIST', 'picto:commutateur', 1], ['ACC', 'picto:commutateur', 1], ['SRV', 'picto:serveur', 0]],
        liaisons: [[1, 0, 'g1 – c1', ''], [1, 2, 'g2 – a1', ''], [2, 3, 'a5 – eth0', '']] }];
    const graphe = reseau.grapheReseau([], reseaux);
    const m = logigramme.analyser('flowchart TD\n    A@{ icon: "picto:commutateur-niveau-3", label: "CŒUR", pos: "b" }\n');
    const r = reseau.etapesVersEquipement(graphe, m, 'A', 'srv');
    assert.deepEqual(r.chemin, ['CŒUR', 'DIST', 'ACC', 'SRV']);
    assert.deepEqual(r.etapes.map((e) => [e.nom, e.lien]), [['DIST', 'c1 – g1'], ['ACC', 'g2 – a1'], ['SRV', 'a5 – eth0']]);
    // Sans intermédiaires : une étape, lien sans nom (pas de liaison directe)
    const seul = reseau.etapesVersEquipement(graphe, m, 'A', 'SRV', { intermediaires: false });
    assert.deepEqual(seul.etapes.map((e) => [e.nom, e.lien]), [['SRV', '']]);
    // Ajout en chaîne ; ACC déjà sur la page : relié, pas recréé, pas de lien doublé
    const m2 = logigramme.analyser('flowchart TD\n    A@{ icon: "picto:commutateur-niveau-3", label: "CŒUR", pos: "b" }\n    X@{ icon: "picto:commutateur", label: "ACC", pos: "b" }\n');
    const r2 = reseau.etapesVersEquipement(graphe, m2, 'A', 'SRV');
    assert.deepEqual(r2.etapes.map((e) => e.existant), [null, 'X', null]);
    const cle = logigramme.ajouterEtapeLiee(m2, 'n:A', r2.etapes);
    const code = logigramme.ecrire(m2);
    assert.equal(m2.noeuds.length, 4);
    assert.match(code, /A -->\|"c1 – g1"\| n1/);
    assert.match(code, /n1 -->\|"g2 – a1"\| X/);
    assert.match(code, /X -->\|"a5 – eth0"\| n2/);
    assert.equal(cle, 'n:n2');
    assert.equal(logigramme.ajouterEtapeLiee(m2, 'n:A', reseau.etapesVersEquipement(graphe, m2, 'A', 'SRV').etapes), 'n:n2');
    assert.equal(m2.liens.length, 3, 'chemin déjà tracé : rien de doublé');
    // L'équipement de l'étape sélectionnée elle-même : rien à ajouter
    assert.deepEqual(reseau.etapesVersEquipement(graphe, m, 'A', 'cœur').etapes, []);
});

// ---------- Niveau 3 d'un parc Comware (Documentation/exemples-reseau/parc-niveau3/, configurations fictives) ----------
test('niveau 3 : lecture d\'une configuration Comware (VRF, interfaces, OSPF, BGP, vue BGP à « # » indentés)', async () => {
    const n3 = await import('../js/niveau3.js');
    const texte = lireFichierReseau(cheminReseau(new URL('../Documentation/exemples-reseau/parc-niveau3/RTR-WAN-PARIS.cfg', import.meta.url))).toString();
    const cfg = n3.lireConfigComware(texte, 'RTR-WAN-PARIS.cfg');
    assert.equal(cfg.nom, 'RTR-WAN-PARIS');
    assert.ok(cfg.vrfs.has('VRF_ADMIN'));
    assert.deepEqual(cfg.interfaces.map((i) => i.nom), ['LoopBack0', 'GigabitEthernet1/0/1', 'GigabitEthernet1/0/2', 'GigabitEthernet1/0/3', 'GigabitEthernet1/0/4']);
    assert.equal(cfg.interfaces[1].adresses[0].cidr, '203.0.113.0/30');
    assert.equal(cfg.ospf[0].routerId, '10.255.0.1');
    assert.deepEqual(cfg.ospf[0].importe, ['static']);
    assert.ok(cfg.ospf[0].defaut);
    assert.equal(cfg.ospf[0].aires.get('0.0.0.0').reseaux.length, 3);
    assert.deepEqual(cfg.bgp, { as: 65010, pairs: [{ ip: '203.0.113.1', as: 3215, vrf: '' }] });
    assert.equal(cfg.routes.length, 3);
    // Sans indentation (configuration recollée) : les vues se lisent quand même ; « ospf 1 area » d'interface n'ouvre pas de vue
    const plat = n3.lireConfigComware('sysname R1\ninterface Vlan-interface10\nip address 10.1.1.1 255.255.255.0\nospf 1 area 10\n#\nospf 1\narea 10\nnetwork 10.1.1.0 0.0.0.255\n#\nip route-static 0.0.0.0 0 10.1.1.254\n');
    assert.equal(plat.interfaces[0].ospf.aire, '0.0.0.10');
    assert.equal(plat.ospf[0].aires.get('0.0.0.10').reseaux.length, 1);
    assert.equal(plat.routes.length, 1);
    assert.equal(n3.aireOspf('20'), '0.0.0.20');
    assert.equal(n3.aireCourte('0.0.0.20'), '20');
    assert.ok(n3.adressePrivee('10.1.2.3') && n3.adressePrivee('100.64.1.1') && !n3.adressePrivee('203.0.113.1'));
});

test('niveau 3 : parc d\'exemple → liaisons, aires, classement WAN / MAN / LAN, pages', async () => {
    const n3 = await import('../js/niveau3.js');
    const noms = ['RTR-WAN-PARIS', 'RTR-WAN-SECOURS', 'CORE-MAN-A', 'CORE-MAN-B', 'SITE-NORD-L3', 'SITE-SUD-L3', 'SITE-EST-L3'];
    const configs = noms.map((n) => n3.lireConfigComware(lireFichierReseau(cheminReseau(new URL(`../Documentation/exemples-reseau/parc-niveau3/${n}.cfg`, import.meta.url))).toString(), `${n}.cfg`));
    const an = n3.analyserNiveau3(configs);
    const zone = (n) => an.equipements.get(n).zone;
    assert.deepEqual(noms.map(zone), ['WAN', 'WAN', 'MAN', 'MAN', 'LAN', 'LAN', 'LAN']);
    assert.equal(an.liaisons.length, 9);
    const est = an.liaisons.find((l) => l.cidr === '10.0.1.12/30');
    assert.equal(est.ospf, null, 'SITE-EST sans OSPF');
    assert.equal(est.statiques.length, 2, 'routes statiques dans les deux sens');
    assert.equal(an.liaisons.find((l) => l.cidr === '10.0.1.0/30').ospf, '0.0.0.10');
    assert.deepEqual(an.segments.map((s) => [s.vrf, s.cidr, s.membres.length, s.ospf]), [['VRF_ADMIN', '10.90.0.0/28', 4, '0.0.0.0']]);
    // Voisins hors parc : FAI et MPLS en WAN (adresse publique, eBGP) ; pare-feu privé des invités : LAN
    const ext = (ip) => [...an.externes.values()].find((e) => e.ip === ip);
    assert.equal(ext('203.0.113.1').bgp, 3215);
    assert.equal(ext('203.0.113.1').zone, 'WAN');
    assert.equal(ext('10.10.98.1').zone, 'LAN');
    assert.ok(an.equipements.get('CORE-MAN-A').abr.has(''));
    assert.ok(an.equipements.get('RTR-WAN-PARIS').asbr.has(''));
    // Interface éteinte : pas de réseau LAN ; interfaces silencieuses : réseaux annoncés sans voisin
    assert.equal(an.equipements.get('SITE-EST-L3').lan.length, 2);
    assert.equal(an.aires.find((a) => a.aire === '0.0.0.10').type, 'stub');
    // Classement imposé
    const impose = n3.analyserNiveau3(configs, { zones: n3.lireZones('SITE-* = MAN').regles });
    assert.equal(impose.equipements.get('SITE-SUD-L3').zone, 'MAN');
    const r = n3.produirePagesNiveau3(an, {});
    assert.deepEqual(r.pages.map((p) => p.nom), ['Niveau 3 — vue d\'ensemble WAN, MAN, LAN', 'Niveau 3 — VRF_ADMIN', 'Niveau 3 — VRF_INVITES', 'Niveau 3 — Table globale',
        'Niveau 3 — OSPF aire 0 (VRF_ADMIN)', 'Niveau 3 — OSPF aire 0', 'Niveau 3 — OSPF aire 10', 'Niveau 3 — OSPF aire 20']);
    for (const p of r.pages) {
        const m = logigramme.analyser(p.code);
        assert.equal(logigramme.ecrire(m), p.code, `${p.nom} : relu à l'identique`);
    }
    assert.match(r.pages[0].code, /subgraph e_g_WAN \["WAN"\]/);
    assert.match(r.pages[0].code, /e_x_MPLS_secours -\.-\|"statique \(secours\) : défaut, 172\.20\.0\.0\/16"\|/);
});
