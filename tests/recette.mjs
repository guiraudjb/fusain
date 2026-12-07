// Recette dans un vrai navigateur. Servir le dépôt (python3 -m http.server 8765) puis :
//   PLAYWRIGHT=/chemin/vers/playwright/index.mjs node tests/recette.mjs /dossier/de/sortie
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
import fs from 'node:fs';
const OUT = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
const p = await ctx.newPage();
const errs = [];
p.on('console', m => { const t = m.text(); if (!/dsfr :/.test(t)) { console.log('[console]', m.type(), t.slice(0, 500)); if (m.type()==='error') errs.push(t); } });
p.on('pageerror', e => { errs.push(e.message); console.log('[pageerror]', e.message.slice(0, 300), (e.stack||'').split('\n').slice(1,4).join(' | ')); });
p.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()); });
const ok = (nom, cond, detail='') => console.log(cond ? 'OK   ' : 'ECHEC', nom, detail);
const code = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__etat?.doc?.pages?.map(x => x.code) || null)));
// ?demo=0 : la recette part d'un document neuf, pas du document de démonstration ouvert par défaut
await p.goto(`${process.env.FUSAIN_URL || 'http://127.0.0.1:8765/'}?demo=0`);
await p.waitForSelector('html[data-fusain-pret]'); await p.waitForTimeout(900);
const lireCode = async () => { await p.click('button:has-text("Code")'); await p.waitForTimeout(500); const v = await p.inputValue('#fusain-code-zone'); await p.click('button:has-text("Visuel")'); await p.waitForTimeout(500); return v; };

// 0. zoom et déplacement : molette sous le pointeur, glisser, clic molette, raccourcis
{
    const zoomAffiche = () => p.textContent('.fusain-barre__zoom');
    const centre = async (sel) => { const r = await p.locator(sel).first().boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const c0 = await centre('[data-fusain="n:C"]');
    await p.mouse.move(c0.x, c0.y);
    for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(60); }
    await p.waitForTimeout(300);
    const c1 = await centre('[data-fusain="n:C"]');
    ok('navigation : molette, zoom sous le pointeur', parseInt(await zoomAffiche(), 10) > 150 && Math.hypot(c1.x - c0.x, c1.y - c0.y) < 4, `${await zoomAffiche()}, écart ${Math.round(c1.x - c0.x)},${Math.round(c1.y - c0.y)}`);
    await p.click('[data-fusain="n:C"]'); await p.waitForTimeout(200);
    const s0 = await p.evaluate(() => [document.getElementById('fusain-scene').scrollLeft, document.getElementById('fusain-scene').scrollTop]);
    await p.mouse.move(c1.x + 250, c1.y + 120); await p.mouse.down(); await p.mouse.move(c1.x + 150, c1.y + 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
    const s1 = await p.evaluate(() => [document.getElementById('fusain-scene').scrollLeft, document.getElementById('fusain-scene').scrollTop]);
    ok('navigation : glisser déplace la vue sans toucher la sélection', s1[0] - s0[0] === 100 && s1[1] - s0[1] === 60 && await p.locator('.fusain-sel[data-fusain="n:C"]').count() > 0, `${s1[0] - s0[0]},${s1[1] - s0[1]}`);
    const c2 = await centre('[data-fusain="n:C"]');
    await p.mouse.move(c2.x, c2.y); await p.mouse.down({ button: 'middle' }); await p.mouse.up({ button: 'middle' }); await p.waitForTimeout(200);
    const c3 = await centre('[data-fusain="n:C"]');
    ok('navigation : clic molette, 100 %', (await zoomAffiche()) === '100 %' && Math.hypot(c3.x - c2.x, c3.y - c2.y) < 3);
    await p.keyboard.press('Control+Equal'); await p.waitForTimeout(100);
    const plus = await zoomAffiche();
    await p.keyboard.press('Control+Digit0'); await p.waitForTimeout(100);
    const cent = await zoomAffiche();
    await p.keyboard.press('Control+Digit1'); await p.waitForTimeout(200);
    ok('navigation : Ctrl++, Ctrl+0, Ctrl+1', plus === '125 %' && cent === '100 %' && !await p.locator('#fusain-scene.fusain-scene--deplacable').count(), `${plus} ${cent}`);
    await p.click('#fusain-feuille', { position: { x: 5, y: 5 } }); await p.waitForTimeout(200);
}
// 1. sélection + renommage sur place
await p.click('[data-fusain="n:C"]'); await p.waitForTimeout(200);
ok('sélection nœud', await p.locator('.fusain-sel').count() > 0 && (await p.textContent('#fusain-proprietes')).includes('Étape sélectionnée'));
await p.dblclick('[data-fusain="n:C"]'); await p.waitForTimeout(200);
await p.fill('.fusain-saisie', 'Instruction "du" dossier <b>x</b>'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
let c = await lireCode();
ok('renommage sur place + échappement', c.includes('C["Instruction #quot;du#quot; dossier <b>x</b>"]'), c.split('\n').find(l => l.includes('C[')));
// 2. poignée : clic => nouveau nœud lié
await p.click('[data-fusain="n:C"]'); await p.waitForTimeout(200);
await p.click('.fusain-poignee'); await p.waitForTimeout(800);
c = await lireCode();
ok('ajout nœud lié', /C --> n1/.test(c) && /n1\["Nouvelle étape"\]/.test(c));
// 3. glisser la poignée vers un autre nœud
await p.click('[data-fusain="n:n1"]'); await p.waitForTimeout(300);
const h = await p.locator('.fusain-poignee').boundingBox(); const t = await p.locator('[data-fusain="n:A"]').first().boundingBox();
await p.mouse.move(h.x + h.width/2, h.y + h.height/2); await p.mouse.down(); await p.mouse.move(h.x + 40, h.y - 30, { steps: 4 }); await p.mouse.move(t.x + t.width/2, t.y + t.height/2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(800);
c = await lireCode();
ok('lien par glisser', /n1 --> A/.test(c), c.split('\n').filter(l => /n1/.test(l)).join(' ; '));
// 4. lien : sélection + propriétés
await p.locator('.fusain-touche[data-fusain="l:0"]').click({ force: true }); await p.waitForTimeout(300);
ok('sélection lien', (await p.textContent('#fusain-proprietes')).includes('Lien sélectionné'));
await p.locator('#fusain-proprietes .fusain-champ:has(label:text-is("Trait")) select').selectOption('pointille'); await p.waitForTimeout(700);
c = await lireCode(); ok('trait pointillé', /A -\.-> B/.test(c));
// 5. forme + couleur + groupe
await p.click('[data-fusain="n:A"]'); await p.waitForTimeout(200);
await p.click('.fusain-couleur[title="Rouge Marianne"]'); await p.waitForTimeout(700);
await p.click('button:has-text("Ajouter un groupe")'); await p.waitForTimeout(800);
c = await lireCode(); ok('couleur + groupe', /style A fill:#fddede/.test(c) && /subgraph groupe1 \["Nouveau groupe"\]/.test(c));
// 6. clavier : suppression
await p.click('[data-fusain="n:n1"]'); await p.focus('svg.fusain-page'); await p.keyboard.press('Delete'); await p.waitForTimeout(700);
c = await lireCode(); ok('suppression clavier', !/n1/.test(c));
// 7. annuler / rétablir
await p.click('button[title^="Annuler"]'); await p.waitForTimeout(700); c = await lireCode(); ok('annuler', /n1/.test(c));
await p.screenshot({ path: OUT + '/e2e-logigramme.png' });
// 7 ter. parcours au clavier seul : sélectionner, ajouter une étape liée, la nommer, renommer sur place, supprimer
{ await p.focus('#fusain-feuille svg.fusain-page'); await p.keyboard.press('Escape'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200);
  const premiere = await p.evaluate(() => document.querySelector('#fusain-feuille .fusain-sel')?.getAttribute('data-fusain'));
  await p.keyboard.press('Insert'); await p.waitForTimeout(900);
  const dansChamp = await p.evaluate(() => document.activeElement?.id === 'fusain-champ-texte' && document.activeElement.selectionEnd - document.activeElement.selectionStart > 0);
  await p.keyboard.type('Étape clavier'); await p.keyboard.press('Tab'); await p.waitForTimeout(800);
  let cc = await lireCode();
  ok('clavier : étape liée ajoutée et nommée sans souris', premiere === 'n:A' && dansChamp && /A --> n\d+/.test(cc) && cc.includes('["Étape clavier"]'), `${premiere} ${dansChamp}`);
  const cle = await p.evaluate(() => document.querySelector('#fusain-feuille .fusain-sel')?.getAttribute('data-fusain'));
  await p.focus('#fusain-feuille svg.fusain-page'); await p.keyboard.press('F2'); await p.waitForTimeout(200); await p.keyboard.press('Control+a'); await p.keyboard.type('Renommée au clavier'); await p.keyboard.press('Enter'); await p.waitForTimeout(800);
  cc = await lireCode(); ok('clavier : renommage sur place', cc.includes('["Renommée au clavier"]'), cle);
  await p.click(`#fusain-feuille [data-fusain="${cle}"]`); await p.focus('#fusain-feuille svg.fusain-page'); await p.keyboard.press('Delete'); await p.waitForTimeout(800);
  cc = await lireCode(); ok('clavier : suppression', !cc.includes('Renommée au clavier')); }
// 7 quater. réglages du logigramme : espacement, tracé des liens, duplication
{ const liste = (l) => p.locator(`#fusain-proprietes .fusain-champ:has(label:text-is("${l}")) select`);
  const boite = () => p.evaluate(() => document.querySelector('#fusain-feuille .fusain-schema').getAttribute('viewBox').split(' ').map(Number));
  const avant = await boite();
  await liste('Espacement').selectOption('aere'); await p.waitForTimeout(900);
  const apres = await boite();
  await liste('Tracé des liens').selectOption('step'); await p.waitForTimeout(900);
  const trace = await p.evaluate(() => document.querySelector('#fusain-feuille path.flowchart-link').getAttribute('d'));
  ok('logigramme : espacement aéré et liens en escalier', apres[3] > avant[3] && !/C/.test(trace), `${avant[3]} → ${apres[3]}`);
  await p.click('#fusain-feuille [data-fusain="n:B"]'); await p.waitForTimeout(200); await p.click('#fusain-proprietes button:has-text("Dupliquer")'); await p.waitForTimeout(900);
  const cd = await lireCode(); ok('logigramme : duplication d\'une étape', (cd.match(/\{"Dossier complet \?"\}/g) || []).length === 2);
  await liste('Espacement').selectOption(''); await p.waitForTimeout(700); await liste('Tracé des liens').selectOption(''); await p.waitForTimeout(700);
  ok('logigramme : réglages par défaut = aucune directive dans le code', !(await lireCode()).includes('%%{')); }
// 7 bis. page : titre, sous-titre et description accessible
{ const champ = (libelle) => p.locator(`#fusain-proprietes .fusain-champ:has(label:text-is("${libelle}")) :is(input, textarea)`);
  await champ('Titre affiché sur la page').fill('Circuit de traitement'); await champ('Titre affiché sur la page').press('Tab'); await p.waitForTimeout(600);
  await champ('Sous-titre').fill('Version de travail'); await champ('Sous-titre').press('Tab'); await p.waitForTimeout(600);
  await champ('Description du schéma (lecteurs d\'écran, export SVG)').fill('Le dossier est instruit s\'il est complet.'); await p.keyboard.press('Tab'); await p.waitForTimeout(800);
  const page = await p.evaluate(() => { const s = document.querySelector('#fusain-feuille svg.fusain-page'); return { desc: s.querySelector(':scope > desc')?.textContent, textes: [...s.querySelectorAll(':scope > text')].map((t) => t.textContent) }; });
  ok('titre, sous-titre et description sur la page', page.desc === 'Le dossier est instruit s\'il est complet.' && page.textes.includes('Circuit de traitement') && page.textes.includes('Version de travail'), JSON.stringify(page));
  await p.screenshot({ path: OUT + '/e2e-page.png' }); }
// 8. mode code : erreur
await p.click('button:has-text("Code")'); await p.waitForTimeout(300);
await p.fill('#fusain-code-zone', 'flowchart LR\n  A -->'); await p.waitForTimeout(1200);
ok('erreur affichée, dernier rendu conservé', await p.locator('#fusain-erreur .fr-alert--error').count() === 1 && await p.locator('#fusain-feuille .fusain-schema').count() === 1, await p.textContent('#fusain-erreur'));
// 8 bis. diagnostic : ligne et objet désignés, réparations vérifiées puis appliquées, annulation, index des syntaxes
{ const reparations = '#fusain-erreur .fusain-diagnostic__reparations button';
  const titre = () => p.textContent('#fusain-erreur .fr-alert__title').catch(() => '');
  await p.fill('#fusain-code-zone', 'flowchart LR\n  A[Texte (détail)] --> B\n  B -> C');
  const attendre = (motif) => p.waitForFunction((m) => new RegExp(m).test(document.querySelector('#fusain-erreur .fr-alert__title')?.textContent || '') && document.querySelector('#fusain-erreur .fusain-diagnostic__reparations button'), motif, { timeout: 20000 }).catch(() => {});
  await attendre('Erreur ligne 2 — Étape');
  ok('diagnostic : ligne et objet désignés, syntaxe attendue', /Erreur ligne 2 — Étape/.test(await titre()) && await p.locator('#fusain-erreur .fusain-diagnostic__syntaxe li').count() >= 5, await titre());
  { const visible = () => p.evaluate(() => { const r = document.querySelector('#fusain-erreur .fr-alert__title').getBoundingClientRect(); const s = document.getElementById('fusain-scene').getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.bottom <= s.top + 1; });
    await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+Equal'); await p.waitForTimeout(300); await p.keyboard.press('Control+Equal'); await p.waitForTimeout(300);
    const apresZoom = await visible(); await p.keyboard.press('Control+Digit1'); await p.waitForTimeout(300);
    ok('diagnostic : message visible au-dessus de la scène après un zoom', apresZoom); }
  await p.click(`${reparations} >> nth=0`);
  await attendre('Erreur ligne 3 — Lien');
  ok('diagnostic : réparation appliquée, faute suivante désignée', (await p.inputValue('#fusain-code-zone')).includes('A["Texte (détail)"]') && /Erreur ligne 3 — Lien/.test(await titre()), await titre());
  await p.click(`${reparations} >> nth=0`); await p.waitForTimeout(1500);
  ok('diagnostic : schéma rendu après réparation', await p.locator('#fusain-erreur .fr-alert').count() === 0 && (await p.inputValue('#fusain-code-zone')).includes('B --> C'));
  await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+z'); await p.waitForTimeout(1500);
  ok('diagnostic : Ctrl+Z revient au code fautif', (await p.inputValue('#fusain-code-zone')).includes('B -> C') && /Erreur ligne 3/.test(await titre()));
  await p.click('#fusain-code .fusain-code__entete button'); await p.waitForSelector('#fusain-modale-syntaxes.fr-modal--opened');
  ok('index des syntaxes : objets du logigramme et autres types', await p.locator('#fusain-modale-syntaxes .fusain-syntaxes section').count() >= 8 && await p.locator('#fusain-modale-syntaxes select option').count() >= 28);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
await p.fill('#fusain-code-zone', 'flowchart LR\n  A@{ shape: cyl, label: "Base" } --> B'); await p.waitForTimeout(1200);
ok('bascule code seul', (await p.textContent('#fusain-code-etat')) === 'Code seul' && await p.locator('#fusain-erreur .fr-alert').count() === 0, await p.getAttribute('#fusain-code-etat', 'title'));
await p.screenshot({ path: OUT + '/e2e-code.png' });
// 8 ter. Placer à la souris : C glissé sur la zone droite de B (logigramme de haut en bas) se retrouve à droite de B
await p.fill('#fusain-code-zone', 'flowchart TD\n  A["Alpha"] --> B["Bravo"]\n  C["Charlie"]'); await p.waitForTimeout(1200);
await p.click('button:has-text("Visuel")'); await p.waitForTimeout(1200);
{
    const boite = async (cle) => p.locator(`#fusain-feuille [data-fusain="${cle}"]:not(.fusain-touche)`).first().boundingBox();
    const [c0, b0] = [await boite('n:C'), await boite('n:B')];
    await p.mouse.move(c0.x + c0.width / 2, c0.y + c0.height / 2); await p.mouse.down();
    for (let i = 1; i <= 10; i += 1) await p.mouse.move(c0.x + c0.width / 2 + (b0.x + b0.width * 0.97 - c0.x - c0.width / 2) * i / 10, c0.y + c0.height / 2 + (b0.y + b0.height / 2 - c0.y - c0.height / 2) * i / 10);
    const indication = await p.textContent('.fusain-placement__fantome text').catch(() => '');
    await p.mouse.up(); await p.waitForTimeout(1500);
    const [c1, b1] = [await boite('n:C'), await boite('n:B')];
    const code = await lireCode();
    ok('placer à la souris : zone indiquée, élément à droite de la cible, lien invisible écrit', indication.includes('À droite de « Bravo »') && c1.x > b1.x + b1.width / 2 && Math.abs((c1.y + c1.height / 2) - (b1.y + b1.height / 2)) < 10 && code.includes('A ~~~ C'), `${indication} | ${code.replace(/\n/g, ' / ')}`);
    await p.click('button:has-text("Code")'); await p.waitForTimeout(400);
}
// 9. modèles : ajouter une page de chaque type visuel et vérifier le repérage
for (const [nom, sel, titre] of [['Diagramme de séquence', '[data-fusain^="i:"]', 'Diagramme de séquence'], ['Carte mentale', '[data-fusain^="r"]', 'Carte mentale'], ['Planning (Gantt)', '[data-fusain^="i:"]', 'Diagramme de Gantt'], ['Camembert', '[data-fusain^="p:"]', 'Camembert'], ['Frise chronologique', '[data-fusain^="e:"]', 'Frise chronologique'], ['Tableau Kanban', '[data-fusain^="k:"]', 'Tableau Kanban'], ["Diagramme d'états", '[data-fusain^="n:"]', "Diagramme d'états"], ['Matrice (quadrants)', '[data-fusain^="p:"]', 'Matrice']]) {
  await p.click('button:has-text("Visuel")');
  await p.click('button:has-text("Ajouter une page")'); await p.waitForSelector('#fusain-modale-modeles[open], #fusain-modale-modeles.fr-modal--opened', { timeout: 3000 }).catch(() => console.log('modale non ouverte'));
  await p.waitForTimeout(400);
  await p.click(`.fusain-modele:has(.fusain-modele__nom:text-is("${nom}"))`); await p.waitForTimeout(1500);
  const n = await p.locator(sel).count();
  ok(`page ${nom}`, n > 0 && (await p.textContent('#fusain-proprietes')).includes(titre), `${n} éléments repérés`);
  await p.locator(sel).first().click({ force: true }); await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/e2e-${nom.split(' ')[0].toLowerCase()}.png` });
}
// 10. tous les modèles se rendent sans erreur
const res = await p.evaluate(async () => { const { MODELES } = await import('./js/modeles.js'); const r = await import('./js/rendu.js'); const out = []; for (const m of MODELES) { try { const s = await r.rendreSchema(m.code, 'bleu-france'); out.push([m.id, 'ok', s.htmlIncorpore ? 'HTML' : '']); } catch (e) { out.push([m.id, 'ERREUR', String(e.message).slice(0, 120)]); } } return out; });
for (const r of res) ok('modèle ' + r[0], r[1] === 'ok', r[2]);
// 11. exports
const dl = async (action) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), action()]); const f = `${OUT}/${d.suggestedFilename()}`; await d.saveAs(f); return f; };
// 10 ter. camembert : couleur d'une part
{ const n = await p.locator('.fusain-vignette').count();
  for (let i = 0; i < n; i += 1) { if ((await p.locator('.fusain-vignette').nth(i).textContent()).includes('Camembert')) await p.locator('.fusain-vignette').nth(i).click(); }
  await p.waitForTimeout(900); await p.locator('#fusain-feuille [data-fusain="p:1"]').first().click({ force: true }); await p.waitForTimeout(300);
  await p.locator('#fusain-proprietes .fusain-champ:has(label:text-is("Couleur")) select').selectOption('#161616'); await p.waitForTimeout(900);
  const teintes = await p.evaluate(() => [...document.querySelectorAll('#fusain-feuille path.pieCircle')].map((x) => getComputedStyle(x).fill));
  ok('camembert : couleur d\'une part', teintes[1] === 'rgb(22, 22, 22)' && teintes[0] !== teintes[1], teintes.join(' '));
  await p.locator('.fusain-vignette').last().click(); await p.waitForTimeout(900); }
// 10 bis. matrice : glisser un point vers le coin supérieur droit
{ const pt = await p.locator('#fusain-feuille [data-fusain="p:0"] circle').first().boundingBox(); const z = await p.locator('#fusain-feuille .fusain-schema g.quadrants').boundingBox();
  await p.mouse.move(pt.x + pt.width / 2, pt.y + pt.height / 2); await p.mouse.down(); await p.mouse.move(z.x + z.width * 0.6, z.y + z.height * 0.5, { steps: 5 }); await p.mouse.move(z.x + z.width * 0.9, z.y + z.height * 0.1, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(800);
  const cq = await lireCode(); ok('matrice : point déplacé à la souris', /"Cyberattaque": \[0\.(8[5-9]|9\d?), 0\.(8[5-9]|9\d?)\]/.test(cq), cq.split('\n').find(l => l.includes('Cyberattaque'))); }
// 10 quater. les types ajoutés en 0.6.0 et 0.7.0 : édition visuelle, repérage, et une modification par type
const ajouterModele = async (nom) => {
  await p.click('button:has-text("Visuel")');
  await p.click('button:has-text("Ajouter une page")'); await p.waitForTimeout(500);
  await p.click(`.fusain-modele:has(.fusain-modele__nom:text-is("${nom}"))`); await p.waitForTimeout(1500); };
const champPanneau = (libelle) => p.locator(`#fusain-proprietes .fusain-champ:has(label:text-is("${libelle}")) :is(input, select, textarea)`).first();
for (const [nom, sel, titre, agir, attendu] of [
  ['Parcours usager', '[data-fusain^="i:"]', 'Parcours usager', async () => { await p.locator('#fusain-feuille [data-fusain="i:1"] rect.task').first().click({ force: true }); await p.waitForTimeout(300); await champPanneau('Satisfaction').selectOption('1'); }, /Recherche d'information: 1: Usager/],
  ['Graphique en barres', '[data-fusain^="v:"]', 'Graphique', async () => { const z = p.locator('#fusain-proprietes .fusain-tableau input[aria-label="Barres 1, Mar"]'); await z.fill('123'); await z.press('Tab'); }, /bar \[150, 200, 123, 400, 280, 450\]/],
  ['Diagramme de flux (Sankey)', '[data-fusain^="n:"]', 'Diagramme de flux', async () => { await p.locator('#fusain-feuille [data-fusain="n:3"]').first().click({ force: true }); await p.waitForTimeout(300); await p.click('.fusain-poignee'); }, /Hopitaux,Poste 1,10/],
  ['Modèle de données', '[data-fusain^="a:"]', 'Modèle de données', async () => { await p.locator('#fusain-feuille .fusain-touche[data-fusain="l:0"]').click({ force: true }); await p.waitForTimeout(300); await champPanneau('Côté « DEMANDE »').selectOption('un-plusieurs'); }, /USAGER \|\|--\|\{ DEMANDE : "soumet"/],
  ['Diagramme de classes', '[data-fusain^="m:"]', 'Diagramme de classes', async () => { await p.locator('#fusain-feuille [data-fusain="n:Agent"]').first().click({ force: true, position: { x: 5, y: 5 } }); await p.waitForTimeout(300); await champPanneau('Stéréotype').selectOption('interface'); }, /class Agent \{\n\s+<<interface>>/],
  ['Architecture technique', '[data-fusain^="n:"]', 'Architecture technique', async () => { await p.locator('#fusain-feuille [data-fusain="n:bdd"]').first().click({ force: true }); await p.waitForTimeout(300); await champPanneau('Icône').selectOption('disk'); }, /service bdd\(disk\)\[Base de donnees\] in si/],
  ['Historique de versions', '[data-fusain^="c:"]', 'Historique de versions', async () => { await p.locator('#fusain-feuille [data-fusain="b:developpement"]').first().click({ force: true }); await p.waitForTimeout(300); await p.click('.fusain-poignee'); }, /checkout developpement\n\s+commit id: "c1"/],
  ['Structure de paquet réseau', '[data-fusain^="p:"]', 'Structure de paquet', async () => { await p.locator('#fusain-feuille [data-fusain="p:0"]').first().click({ force: true }); await p.waitForTimeout(300); const z = champPanneau('Taille (bits)'); await z.fill('8'); await z.press('Tab'); }, /0-7: "Version"\n\s+8-11: "IHL"/],
  ['Contexte du système (C4)', '[data-fusain^="n:"]', 'Diagramme de contexte (C4)', async () => { await p.locator('#fusain-feuille [data-fusain="n:portail"]').first().click({ force: true }); await p.waitForTimeout(300); await champPanneau('Nature').selectOption('SystemQueue'); }, /SystemQueue\(portail, "Portail des demandes"/],
  ['Diagramme de blocs', '[data-fusain^="n:"]', 'Diagramme de blocs', async () => { await p.locator('#fusain-feuille [data-fusain="n:accueil"]').first().click({ force: true }); await p.waitForTimeout(300); await p.click('.fusain-poignee'); }, /accueil --> b1/],
  ['Diagramme d\'exigences', '[data-fusain^="n:"]', 'Diagramme d\'exigences', async () => { await p.locator('#fusain-feuille [data-fusain="n:0"]').first().click({ force: true }); await p.waitForTimeout(300); await champPanneau('Risque').selectOption('low'); }, /disponibilite \{\n\s+id: "EX-1"\n.*\n\s+risk: low/],
  ['Diagramme radar', '[data-fusain^="s:"]', 'Diagramme radar', async () => { const z = p.locator('#fusain-proprietes .fusain-tableau input[aria-label="Service A, Sobriété"]'); await z.fill('5'); await z.press('Tab'); }, /curve a\["Service A"\]\{4, 3, 5, 5, 4\}/],
  ['Carte proportionnelle (treemap)', '[data-fusain^="t:"]', 'Carte proportionnelle', async () => { await p.locator('#fusain-feuille [data-fusain="t:0.0.0"]').first().click({ force: true }); await p.waitForTimeout(300); const z = champPanneau('Valeur'); await z.fill('500'); await z.press('Tab'); }, /"Salaires": 500/],
  ['Séquence ZenUML', '[data-fusain^="i:"]', 'Séquence ZenUML', async () => { await p.locator('#fusain-feuille [data-fusain="i:0"] text.message-label').first().click({ force: true }); await p.waitForTimeout(300); await p.click('.fusain-poignee'); }, /Usager->Portail: Dépose sa demande\n\s+Portail->Usager: Réponse/],
  ['Sommaire', '[data-fusain^="e:"]', 'Diapositive de texte', async () => { await p.locator('#fusain-feuille text[data-fusain="e:1.1"]').first().click({ force: true }); await p.waitForTimeout(300); await p.fill('.fusain-saisie-diapo', 'Budget **2027** | suite'); await p.keyboard.press('Escape'); }, /diapo sommaire\ntitre: SOMMAIRE\n- ÉLÉMENT 1 \| .*\n- ÉLÉMENT 2 \| Budget \*\*2027\*\* \/ suite\n/],
  ['Logigramme illustré', '[data-fusain^="n:"]', 'Logigramme', async () => { await p.locator('#fusain-feuille [data-fusain="n:portail"]').first().click({ force: true }); await p.waitForTimeout(400); await p.click('#fusain-proprietes button:has-text("Changer d\'icône")'); await p.waitForSelector('#fusain-modale-icones .fusain-icone'); await p.fill('#fusain-icones-recherche', 'mail line'); await p.waitForTimeout(300); await p.locator('#fusain-modale-icones .fusain-icone[title="mail-line"]').click(); await p.waitForTimeout(800); }, /portail@\{ icon: "dsfr:mail-line", label: "Portail", pos: "b" \}/],
  ['Chiffres clés', '[data-fusain^="e:"]', 'Diapositive de texte', async () => { await p.locator('#fusain-feuille text[data-fusain="e:0.1"]').first().click({ force: true }); await p.waitForTimeout(400); await p.click('#fusain-proprietes button:has-text("Ajouter une icône")'); await p.waitForSelector('#fusain-modale-icones .fusain-icone'); await p.selectOption('#fusain-icones-jeu', 'illus'); await p.waitForTimeout(500); await p.fill('#fusain-icones-recherche', 'equipe'); await p.waitForTimeout(700); await p.locator('#fusain-modale-icones .fusain-icone[title="Équipe"]').click(); await p.waitForTimeout(800); }, /diapo chiffres\n- \[illus:equipe\] XX \| Zone de texte explicative\n/],
  ['Texte libre', '[data-fusain^="b:"]', 'Diapositive de texte', async () => {
    // Saisie directe : italique par la barre de mise en forme, stabilo rose par son menu
    const choisir = (mot) => p.evaluate((m) => { const z = document.querySelector('.fusain-saisie-diapo'); const w = document.createTreeWalker(z, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.data.indexOf(m); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + m.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return; } } }, mot);
    await p.locator('#fusain-feuille text[data-fusain="b:1"]').first().click({ force: true }); await p.waitForTimeout(300);
    await p.fill('.fusain-saisie-diapo', 'Alpha beta gamma');
    await choisir('beta'); await p.click('.fusain-saisie-outils__italique');
    await choisir('gamma'); await p.click('.fusain-saisie-outils__stabilo'); await p.locator('.fusain-saisie-outils__menu button[title="Stabilo rose fluo"]').click();
    await p.keyboard.press('Escape'); }, /\nAlpha \*beta\* \[gamma\]\{stabilo-rose\}\n/],
]) {
  await ajouterModele(nom);
  await p.waitForFunction((titreAttendu) => document.querySelector('#fusain-proprietes')?.textContent.includes(titreAttendu), titre, { timeout: 15000 }).catch(() => {});
  const n = await p.locator(`#fusain-feuille ${sel}`).count();
  ok(`page ${nom}`, n > 0 && (await p.textContent('#fusain-proprietes')).includes(titre), `${n} éléments repérés`);
  await agir(); await p.waitForTimeout(1200);
  const cn = await lireCode();
  ok(`${nom} : modification visuelle`, attendu.test(cn) && await p.locator('#fusain-erreur .fr-alert').count() === 0, cn.split('\n').slice(1, 4).join(' ; '));
  if (nom === 'Architecture technique') ok('architecture : icônes dessinées', await p.locator('#fusain-feuille .architecture-service svg path').count() >= 3);
  await p.screenshot({ path: `${OUT}/e2e-v6-${nom.split(' ').pop().replace(/\W/g, '').toLowerCase()}.png` });
}
// 10 sexies. architecture : icônes du DSFR (fenêtre de choix, rendu, aucune requête externe)
{ const n = await p.locator('.fusain-vignette').count();
  for (let i = 0; i < n; i += 1) { if ((await p.locator('.fusain-vignette').nth(i).textContent()).includes('Architecture')) await p.locator('.fusain-vignette').nth(i).click(); }
  await p.waitForTimeout(1200); await p.locator('#fusain-feuille [data-fusain="n:web"]').first().click({ force: true }); await p.waitForTimeout(400);
  await p.click('#fusain-proprietes button:has-text("Autres icônes")'); await p.waitForSelector('#fusain-modale-icones .fusain-icone');
  const total = await p.locator('#fusain-modale-icones .fusain-icone').count();
  await p.fill('#fusain-icones-recherche', 'computer line'); await p.waitForTimeout(300);
  await p.locator('#fusain-modale-icones .fusain-icone[title="computer-line"]').click(); await p.waitForTimeout(1800);
  const ca = await lireCode();
  ok('architecture : icône du DSFR choisie et dessinée', total === 1038 && /service web\(dsfr:computer-line\)\[Serveur web\] in si/.test(ca)
    && await p.locator('#fusain-feuille .architecture-service svg path[transform]').count() >= 1 && await p.locator('#fusain-erreur .fr-alert').count() === 0, `${total} icônes proposées`);
  // icône illustrée : choisie dans l'autre jeu, posée en image, exportable en PNG
  await p.locator('#fusain-feuille [data-fusain="n:bdd"]').first().click({ force: true }); await p.waitForTimeout(400);
  await p.click('#fusain-proprietes button:has-text("Autres icônes")'); await p.waitForSelector('#fusain-modale-icones .fusain-icone');
  await p.selectOption('#fusain-icones-jeu', 'illus'); await p.waitForTimeout(600);
  await p.fill('#fusain-icones-recherche', 'base de données'); await p.waitForTimeout(800);
  await p.locator('#fusain-modale-icones .fusain-icone[title="Base de données"]').click(); await p.waitForTimeout(2000);
  const ci = await lireCode();
  ok('architecture : icône illustrée choisie et posée en image', /service bdd\(illus:base-de-donnees\)/.test(ci) && await p.locator('#fusain-feuille .architecture-service image').count() === 1 && await p.locator('#fusain-erreur .fr-alert').count() === 0);
  await p.click('.fusain-barre button:has-text("Exporter")'); await p.waitForTimeout(600);
  await p.check('#exp-format-png', { force: true }); await p.check('#exp-portee-page', { force: true });
  const fi = await dl(() => p.click('#fusain-modale-export .fr-modal__footer button'));
  ok('architecture : export PNG avec icône illustrée', fs.statSync(fi).size > 5000, `${fs.statSync(fi).size} o`);
  await p.waitForTimeout(800);
  await p.locator('.fusain-vignette').last().click(); await p.waitForTimeout(900); }
// 10 quinquies. page vierge
{ await p.click('button:has-text("Ajouter une page")'); await p.waitForTimeout(500);
  await p.click('.fusain-modele:has(.fusain-modele__nom:text-is("Page vierge"))'); await p.waitForTimeout(1000);
  const pages = await p.evaluate(async () => (await import('./js/etat.js')).etat.doc.pages.map((x) => x.code));
  ok('page vierge ajoutée', pages.length === 28 && pages[pages.length - 1] === '' && (await p.textContent('#fusain-proprietes')).includes('Page vierge')
    && await p.locator('#fusain-feuille .fusain-schema').count() === 0 && await p.locator('#fusain-erreur .fr-alert').count() === 0);
  await champPanneau('Titre affiché sur la page').fill('Annexes'); await champPanneau('Titre affiché sur la page').press('Tab'); await p.waitForTimeout(700);
  ok('page vierge : titre affiché', (await p.textContent('#fusain-feuille svg.fusain-page')).includes('Annexes')); }
let f = await dl(() => p.click('.fusain-barre button:text-is("Enregistrer")')); const json = fs.readFileSync(f, 'utf8'); ok('enregistrement JSON', JSON.parse(json).pages.length === 28, f.split('/').pop());
await p.click('.fusain-barre button:has-text("Exporter")'); await p.waitForTimeout(600);
f = await dl(() => p.click('#fusain-modale-export .fr-modal__footer button')); ok('export PDF', fs.statSync(f).size > 5000, `${f.split('/').pop()} ${fs.statSync(f).size} o`);
await p.waitForTimeout(1500); console.log('   messages:', (await p.textContent('#fusain-messages')).slice(-200));
await p.click('.fusain-barre button:has-text("Exporter")'); await p.waitForTimeout(600);
await p.check('#exp-format-png', { force: true }); await p.check('#exp-portee-page', { force: true });
f = await dl(() => p.click('#fusain-modale-export .fr-modal__footer button')); ok('export PNG', fs.statSync(f).size > 5000, `${f.split('/').pop()} ${fs.statSync(f).size} o`);
// Export Visio : tout le document, archive lisible, une page Visio par page, connecteurs collés
await p.click('.fusain-barre button:has-text("Exporter")'); await p.waitForTimeout(600);
await p.check('#exp-format-vsdx', { force: true }); await p.check('#exp-portee-tout', { force: true });
f = await dl(() => p.click('#fusain-modale-export .fr-modal__footer button')); await p.waitForTimeout(500);
{ const { execFileSync } = await import('node:child_process');
  const entrees = execFileSync('unzip', ['-Z1', f], { encoding: 'utf8' }).split('\n');
  const pages = entrees.filter((e) => /^visio\/pages\/page\d+\.xml$/.test(e)).length;
  const connecteurs = entrees.filter((e) => /^visio\/pages\/page\d+\.xml$/.test(e))
    .reduce((n, e) => n + (execFileSync('unzip', ['-p', f, e], { encoding: 'utf8' }).match(/<Connect /g) || []).length, 0);
  execFileSync('unzip', ['-tq', f]);
  await p.waitForFunction(() => document.querySelector('#fusain-messages')?.textContent.includes('Export Visio'), null, { timeout: 10000 }).catch(() => {});
  const messageVisio = (await p.textContent('#fusain-messages')).includes('Export Visio terminé');
  ok('export Visio', f.endsWith('.vsdx') && pages === 28 && entrees.includes('[Content_Types].xml') && connecteurs > 0 && messageVisio,
    `${pages} pages, ${connecteurs} connexions, message ${messageVisio}, ${fs.statSync(f).size} o`); }
// 12. restauration : fichier hostile puis fichier valide
const hostile = JSON.parse(json); hostile.pages[0].inconnu = 1; fs.writeFileSync(OUT + '/hostile.json', JSON.stringify(hostile));
await p.setInputFiles('#fusain-fichier', OUT + '/hostile.json'); await p.waitForTimeout(600);
ok('fichier à champ inconnu refusé', (await p.textContent('#fusain-messages')).includes('Fichier refusé'));
fs.writeFileSync(OUT + '/proto.json', json.replace('"format": "fusain",', '"format": "fusain", "__proto__": {"x":1},'));
await p.setInputFiles('#fusain-fichier', OUT + '/proto.json'); await p.waitForTimeout(600);
ok('fichier __proto__ refusé', (await p.textContent('#fusain-messages')).includes('champs interdits'));
// 13. « À propos » : les documents Markdown s'affichent mis en forme dans une modale
await p.evaluate(() => navigator.serviceWorker.ready);
await p.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 60000 });
for (const [nom, tableaux] of [['Guide utilisateur', 3], ['Cahier des charges', 20], ['Nomenclature logicielle (SBOM)', 8]]) {
    await p.click('.fr-header__tools-links [data-action="apropos"]'); await p.waitForSelector('#fusain-modale-apropos.fr-modal--opened a');
    await p.click(`#fusain-modale-apropos a:text-is("${nom}")`);
    await p.waitForSelector('#fusain-modale-document.fr-modal--opened .fusain-document'); await p.waitForTimeout(300);
    const d = await p.evaluate(() => { const doc = document.querySelector('.fusain-document'); const n = (sel) => doc.querySelectorAll(sel).length;
        return { titres: n('h2, h3, h4'), tableaux: n('table'), gras: n('strong'), code: n('code'),
            brut: [...doc.querySelectorAll('p, li, td')].filter((e) => !e.querySelector('code') && /\*\*|`|\]\(/.test(e.textContent)).length,
            bancales: [...doc.querySelectorAll('tr')].filter((r) => r.children.length !== r.closest('table').rows[0].children.length).length,
            mortes: [...doc.querySelectorAll('a[href^="#"]')].filter((a) => !document.getElementById('doc-' + decodeURIComponent(a.getAttribute('href').slice(1)))).length }; });
    ok(`document « ${nom} » mis en forme`, d.titres > 5 && d.tableaux >= tableaux && d.gras > 5 && d.code > 5 && !d.brut && !d.bancales && !d.mortes, JSON.stringify(d));
    if (nom === 'Cahier des charges') {
        await p.click('.fusain-document a[href="#7-sécurité-par-conception"]'); await p.waitForTimeout(300);
        ok('sommaire : le lien mène au titre', await p.evaluate(() => { const r = document.getElementById('doc-7-sécurité-par-conception').getBoundingClientRect(); const c = document.querySelector('#fusain-modale-document .fr-modal__body').getBoundingClientRect(); return r.top >= c.top - 2 && r.top < c.top + 200; }));
    }
    await p.click('#fusain-modale-document .fr-modal__footer button'); await p.waitForSelector('#fusain-modale-apropos.fr-modal--opened');
    ok(`retour à « À propos » depuis « ${nom} »`, await p.locator('.fr-modal--opened').count() === 1);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
}
ok('bouton du pied de modale lisible', await p.evaluate(() => document.querySelector('#fusain-modale-document .fr-modal__footer button').scrollWidth > 100));
// Sous service worker, l'adresse d'un document joint rend ce document et non l'application
for (const chemin of ['Documentation/GUIDE_UTILISATEUR.md', 'sbom/fusain-sbom-cyclonedx.json']) {
    const q = await ctx.newPage();
    await q.goto(new URL(chemin, p.url()).href);
    ok(`adresse directe ${chemin}`, !await q.locator('#fusain-modales').count() && /FUSAIN|CycloneDX/.test(await q.evaluate(() => document.body.innerText.slice(0, 80))));
    await q.close();
}
// 13 bis. Types de Mermaid 12 ajoutés en 0.15.0 : couloirs, Ishikawa, arborescence, Venn
for (const [nom, cle] of [['Logigramme en couloirs', 'g:usager'], ['Causes et effet (Ishikawa)', 'r.0.1'], ['Arborescence', 'r.0.1.0'], ['Diagramme de Venn', 'u:0']]) {
    await p.click('button:has-text("Ajouter une page")'); await p.waitForSelector('#fusain-modale-modeles.fr-modal--opened');
    await p.click(`#fusain-modale-modeles .fusain-modele:has(.fusain-modele__nom:text-is("${nom}"))`); await p.waitForTimeout(1500);
    const marque = p.locator(`#fusain-feuille [data-fusain="${cle}"]:not(.fusain-touche)`).first();
    ok(`« ${nom} » : élément repéré sur le schéma`, await marque.count() === 1 && await p.evaluate(() => document.querySelector('#fusain-feuille').classList.contains('fusain-visuel')));
    await marque.click({ force: true }); await p.waitForTimeout(300);
    await p.fill('#fusain-champ-texte', 'Texte <b>modifié</b>'); await p.press('#fusain-champ-texte', 'Tab'); await p.waitForTimeout(1200);
    ok(`« ${nom} » : texte modifié depuis le panneau, écrit comme du texte`, (await p.textContent('#fusain-feuille')).replace(/\s/g, '').includes('Texte<b>modifié</b>') && !await p.locator('#fusain-feuille b').count());
    await p.click('.fusain-barre button:has-text("Exporter")'); await p.waitForTimeout(500);
    await p.check('#exp-format-pdf', { force: true }); await p.check('#exp-portee-page', { force: true });
    f = await dl(() => p.click('#fusain-modale-export .fr-modal__footer button')); await p.waitForTimeout(400);
    ok(`« ${nom} » : export PDF vectoriel`, (await p.textContent('#fusain-messages')).includes('vectoriel') && fs.statSync(f).size > 3000);
}

// 14. Cartes : modèles, saisie d'une valeur, import CSV, calques, épingle glissée, export, fonds hors ligne
const carte = async (nom) => {
    await p.click('button:has-text("Ajouter une page")'); await p.waitForSelector('#fusain-modale-modeles.fr-modal--opened');
    await p.click(`#fusain-modale-modeles .fusain-modele:has(.fusain-modele__nom:text-is("${nom}"))`);
    await p.waitForSelector('#fusain-feuille .fusain-carte'); await p.waitForTimeout(800);
};
const carteStable = () => p.waitForFunction(() => document.querySelector('#fusain-feuille .fusain-carte') && !document.querySelector('#fusain-scene[aria-busy]'), null, { timeout: 60000 }).then(() => p.waitForTimeout(600));
const zonesCarte = () => p.locator('#fusain-feuille .fusain-carte path[data-fusain^="z:"]').count();
for (const [nom, attendu] of [['Monde', 177], ['Région du monde', 26], ['France (départements)', 104], ['Région (départements)', 4], ['EPCI (communes)', 59]]) {
    await carte(nom);
    const n = await zonesCarte();
    ok(`carte « ${nom} »`, n >= attendu - 1 && n <= attendu + 1 && !await p.isVisible('#fusain-erreur'), `${n} territoires`);
}
await p.click('#fusain-feuille path[data-fusain="z:69123"]'); await p.waitForTimeout(300);
ok('carte : territoire sélectionné', (await p.textContent('#fusain-proprietes')).includes('Lyon (69123)'));
await p.fill('#fusain-champ-texte', '12,5'); await p.press('#fusain-champ-texte', 'Tab'); await carteStable();
c = await lireCode();
ok('carte : valeur saisie', c.includes('- 69123 | 12.5'), c.split('\n').find((l) => l.startsWith('- 69123')));
fs.writeFileSync(OUT + '/carte.csv', 'code;habitants;nom\n69123;500000;Lyon\n69266;150000;Villeurbanne\n75056;2100000;Paris\n');
const [choix] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Importer un fichier CSV")')]);
await choix.setFiles(OUT + '/carte.csv');
await p.waitForSelector('#fusain-modale-import-carte.fr-modal--opened');
await p.selectOption('#imp-col1', 'habitants'); await p.selectOption('#imp-texte', 'nom');
await p.click('#fusain-modale-import-carte .fr-modal__footer button'); await carteStable();
c = await lireCode();
ok('carte : import CSV limité aux territoires représentés', /- 69123 \| 500000 \| Lyon/.test(c) && /- 69266 \| 150000/.test(c) && !/75056/.test(c), c.split('\n').filter((l) => l.startsWith('- ')).join(' ; '));
// Zone changée après l'import : le même fichier est relu pour la nouvelle carte, puis pour l'ancienne
{ const epci = '#fusain-proprietes .fusain-champ:has(label:text-is("EPCI")) select';
  await p.selectOption(epci, '200054781'); await carteStable();
  await p.waitForTimeout(1500); await carteStable();
  const paris = await lireCode();
  ok('carte : zone changée, données relues depuis le fichier importé', /zone: 200054781/.test(paris) && /- 75056 \| 2100000/.test(paris) && !/69123/.test(paris), paris.split('\n').filter((l) => /^(zone|- )/.test(l)).join(' ; '));
  ok('carte : bouton « Actualiser les données »', await p.locator('#fusain-proprietes button:has-text("Actualiser les données")').count() === 1);
  await p.selectOption(epci, '200046977'); await carteStable(); await p.waitForTimeout(1500); await carteStable();
  const lyon = await lireCode();
  ok('carte : retour à la première zone, données relues', /- 69123 \| 500000 \| Lyon/.test(lyon) && !/75056/.test(lyon), lyon.split('\n').filter((l) => l.startsWith('- ')).join(' ; ')); }
await p.check('#fusain-proprietes label:text-is("Cours d\'eau")', { force: true }); await carteStable();
await p.check('#fusain-proprietes label:text-is("Relief (estompage IGN)")', { force: true }); await carteStable();
ok('carte : relief et cours d\'eau', await p.locator('#fusain-feuille .fusain-carte image').count() === 1 && await p.locator('#fusain-feuille .fusain-carte path[stroke="#5b8dd6"]').count() === 1);
await p.check('#fusain-proprietes label:text-is("Autoroutes et voies rapides")', { force: true }); await carteStable();
await p.check('#fusain-proprietes label:text-is("Liaisons principales")', { force: true }); await carteStable();
ok('carte : réseau routier de ROUTE 500', /routes-autoroutes: oui/.test(await lireCode()) && await p.locator('#fusain-feuille .fusain-carte path[stroke="#b3261e"]').count() === 1 && await p.locator('#fusain-feuille .fusain-carte path[stroke="#d07a1f"]').count() === 1);
await p.click('#fusain-proprietes button:has-text("Épingle")'); await carteStable();
const epingle = async () => (await lireCode()).split('\n').find((l) => l.startsWith('epingle'));
const e0 = await epingle();
const be = await p.locator('#fusain-feuille [data-fusain="e:0"]').first().boundingBox();
await p.mouse.move(be.x + be.width / 2, be.y + be.height / 2); await p.mouse.down(); await p.mouse.move(be.x + 80, be.y - 40, { steps: 6 }); await p.mouse.up(); await carteStable();
const e1 = await epingle();
ok('carte : épingle glissée, position en latitude et longitude', e0 && e1 && e0 !== e1 && /^epingle: 4[56]\.\d+ [45]\.\d+/.test(e1), `${e0} → ${e1}`);
// Épingle à une adresse de la Base Adresse Nationale : département, commune, voie, numéro
await p.click('#fusain-proprietes button:has-text("Épingle à une adresse")'); await p.waitForSelector('#fusain-modale-adresse.fr-modal--opened');
await p.selectOption('#adr-dep', '69'); await p.waitForFunction(() => document.querySelectorAll('#adr-commune option').length > 100);
await p.selectOption('#adr-commune', '69381'); await p.waitForFunction(() => document.querySelectorAll('#adr-voie option').length > 50);
await p.selectOption('#adr-voie', 'Rue de la République'); await p.selectOption('#adr-numero', { label: '1' });
await p.click('#fusain-modale-adresse .fr-modal__footer button'); await carteStable();
const adresse = (await lireCode()).split('\n').filter((l) => l.startsWith('epingle')).pop();
ok('carte : épingle placée à une adresse de la BAN', /^epingle: 45\.76\d* 4\.83\d* \| #e1000f \| 1 Rue de la République, Lyon 1er Arrondissement$/.test(adresse), adresse);
ok('carte : adresses de la commune vérifiées et gardées hors ligne', await p.evaluate(async () => {
    const nom = (await caches.keys()).find((c) => c.startsWith('fusain-adresses-'));
    return !!nom && (await (await caches.open(nom)).keys()).some((r) => r.url.includes('cartes/adresses/69/69381.json?integrite=sha384-'));
}));
await p.click('.fusain-barre button:has-text("Exporter")'); await p.waitForTimeout(600);
await p.check('#exp-format-pdf', { force: true }); await p.check('#exp-portee-page', { force: true });
f = await dl(() => p.click('#fusain-modale-export .fr-modal__footer button'));
ok('carte : export PDF vectoriel', fs.statSync(f).size > 5000 && (await p.textContent('#fusain-messages')).includes('vectoriel'), `${fs.statSync(f).size} o`);
// Les fonds lus à la demande restent disponibles hors ligne : la page est rouverte sans réseau
ok('carte : fond communal en cache vérifié', await p.evaluate(async () => (await (await caches.open('fusain-donnees')).keys()).some((r) => r.url.includes('cartes/communes/84.json?empreinte='))));
// Jeux d'exemple proposés dans « À propos », importables tels quels
await p.click('.fr-header__tools-links [data-action="apropos"]'); await p.waitForSelector('#fusain-modale-apropos.fr-modal--opened a[download]');
{
    const cartes = await p.locator('#fusain-modale-apropos a[download][href*="cartes/exemples/"]').count();
    const reseaux = await p.locator('#fusain-modale-apropos a[download][href*="exemples-reseau/"]').count();
    ok('à propos : jeux d\'exemple (3 cartes, 15 réseaux)', cartes === 3 && reseaux === 15, `${cartes} cartes, ${reseaux} réseaux`);
}
f = await dl(() => p.click('#fusain-modale-apropos a[download="france-departements.csv"]'));
ok('à propos : jeu d\'exemple téléchargé', fs.readFileSync(f, 'utf8').startsWith('CODE_GEO,') && fs.statSync(f).size > 5000, `${fs.statSync(f).size} o`);
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await carte('France (départements)');
const [choixEx] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Importer un fichier CSV")')]);
await choixEx.setFiles(f);
await p.waitForSelector('#fusain-modale-import-carte.fr-modal--opened');
await p.click('#fusain-modale-import-carte .fr-modal__footer button'); await carteStable();
ok('carte : jeu d\'exemple importé', ((await lireCode()).match(/^- /gm) || []).length >= 100);
// Jeu des pays : en-tête sur plusieurs lignes, séparateur virgule
await p.click('.fr-header__tools-links [data-action="apropos"]'); await p.waitForSelector('#fusain-modale-apropos.fr-modal--opened a[download]');
const monde = await dl(() => p.click('#fusain-modale-apropos a[download="monde.csv"]'));
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await carte('Monde');
const [choixMonde] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Importer un fichier CSV")')]);
await choixMonde.setFiles(monde);
await p.waitForSelector('#fusain-modale-import-carte.fr-modal--opened');
ok('carte : colonnes du jeu des pays reconnues', (await p.$$eval('#imp-code option', (o) => o.map((x) => x.value))).join('|') === 'Code alpha -3|test data1|test data2');
await p.click('#fusain-modale-import-carte .fr-modal__footer button'); await carteStable();
ok('carte : jeu des pays importé', ((await lireCode()).match(/^- [A-Z]{3} /gm) || []).length >= 150);
await ctx.setOffline(true);
const q = await ctx.newPage();
await q.goto(p.url()); await q.waitForSelector('html[data-fusain-pret]');
await q.click('.fusain-vignette >> nth=-3'); await q.waitForSelector('#fusain-feuille .fusain-carte', { timeout: 30000 }).catch(() => {});
await q.waitForTimeout(1500);
ok('carte : rendue hors ligne', await q.locator('#fusain-feuille .fusain-carte path[data-fusain^="z:"]').count() > 50 && await q.locator('#fusain-feuille .fusain-carte image').count() === 1);
await q.close();
await ctx.setOffline(false);
// Routage d'un commutateur Comware : configuration et alias collés, vue d'ensemble puis une page par VRF ; alias gardés
{
    const exemple = (nom) => fs.readFileSync(new URL(`../Documentation/exemples-reseau/${nom}`, import.meta.url), 'utf8');
    const avant = await p.locator('.fusain-vignette').count();
    await p.click('button:has-text("Ajouter une page")'); await p.waitForSelector('#fusain-modale-modeles.fr-modal--opened');
    await p.click('#fusain-modale-modeles button:has-text("Routage d\'un commutateur Comware")');
    await p.waitForSelector('#fusain-modale-import-routage.fr-modal--opened');
    const zones = p.locator('#fusain-modale-import-routage textarea');
    await zones.nth(0).fill(exemple('comware-routes.cfg')); await zones.nth(1).fill(exemple('comware-alias.txt'));
    await p.waitForTimeout(800);
    const bilan = await p.textContent('#fusain-modale-import-routage .fr-callout');
    ok('routage : configuration lue (17 routes, 6 tables, 1 doublon, 16 alias)', /17 routes : 6 tables/.test(bilan) && /1 doublon/.test(bilan) && /16 alias utilisés/.test(bilan), bilan.slice(0, 160));
    ok('routage : nom du commutateur repris de sysname', await p.inputValue('#fusain-modale-import-routage input[type=text]') === 'CŒUR-DC-01');
    await p.click('#fusain-modale-import-routage .fr-modal__footer button'); await p.waitForTimeout(2500);
    ok('routage : 7 pages ajoutées', await p.locator('.fusain-vignette').count() === avant + 7);
    await p.click(`.fusain-vignette >> nth=${avant + 1}`); await p.waitForTimeout(2500);
    ok('routage : page de la VRF rendue avec ses alias', !(await p.isVisible('#fusain-erreur')) && (await p.textContent('#fusain-feuille')).includes('Bases Oracle'));
    await p.click('button:has-text("Ajouter une page")'); await p.waitForSelector('#fusain-modale-modeles.fr-modal--opened');
    await p.click('#fusain-modale-modeles button:has-text("Routage d\'un commutateur Comware")');
    await p.waitForSelector('#fusain-modale-import-routage.fr-modal--opened');
    ok('routage : alias gardés avec le document', (await zones.nth(1).inputValue()).split('\n').length === 16);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
}
console.log('erreurs console/page :', errs.length, errs.slice(0, 5));
await b.close();
