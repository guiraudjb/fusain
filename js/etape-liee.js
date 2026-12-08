// « Ajouter une étape liée… » (logigramme) : fenêtre de choix entre une étape vierge et un équipement du réseau du
// document (fichiers importés par les modèles réseau, enregistrés avec le document, et pages réseau). L'équipement
// choisi devient une étape à son nom et à son icône ; le lien porte les ports de la liaison connue entre les deux.
// Case « équipements intermédiaires » (cochée par défaut) : le chemin du réseau est ajouté en entier, chaque
// équipement traversé devenant une étape et chaque lien portant ses ports, dans le sens du chemin.
import { h, bouton, champCase, modale, ouvrirModale, fermerModale, idUnique } from './dom.js';
import { grapheReseau, equipementsDuReseau, etapesVersEquipement } from './reseau.js';

// Résout null (étape vierge), la suite des étapes à ajouter (voir etapesVersEquipement), ou false si l'utilisateur renonce.
// Sans équipement dans le document, pas de fenêtre : étape vierge, comme avant.
export function choisirEtapeLiee(doc, modele, idSource) {
    const graphe = grapheReseau(doc.pages, doc.reseaux || []);
    const equipements = equipementsDuReseau(graphe);
    if (!equipements.length) return Promise.resolve(null);
    return new Promise((resoudre) => {
        let reponse = false;
        const parNom = new Map(equipements.map((e) => [e.nom.toLowerCase(), e.nom]));
        const nomRadio = idUnique('etape-liee');
        const radio = (valeur, libelle, coche) => {
            const id = idUnique('etape-liee-choix');
            const entree = h('input', { type: 'radio', id, name: nomRadio, value: valeur, checked: coche });
            entree.addEventListener('change', actualiser);
            return [entree, h('div', { class: 'fr-fieldset__element' }, h('div', { class: 'fr-radio-group' }, entree, h('label', { class: 'fr-label', for: id }, libelle)))];
        };
        const [choixVierge, blocVierge] = radio('vierge', 'Étape vierge', true);
        const [choixEquipement, blocEquipement] = radio('equipement', `Équipement du réseau du document (${equipements.length})`, false);
        const idListe = idUnique('etape-liee-liste');
        const liste = h('datalist', { id: idListe }, equipements.map((e) => h('option', { value: e.nom })));
        const idChamp = idUnique('etape-liee-nom');
        const champNom = h('input', { class: 'fr-input', type: 'text', id: idChamp, list: idListe, autocomplete: 'off', spellcheck: 'false', placeholder: 'Tapez quelques lettres du nom' });
        const bilan = h('p', { class: 'fr-message fr-message--info fr-text--sm', 'aria-live': 'polite' });
        const valider = bouton('Ajouter l\'étape', { variante: 'primary', taille: 'md', onclick: () => terminer() });

        let intermediaires = true;
        const caseIntermediaires = champCase('Ajouter les équipements intermédiaires et le nom des liens', intermediaires, (v) => { intermediaires = v; if (!choixEquipement.checked) choixEquipement.checked = true; actualiser(); });
        const lire = () => {
            const nom = parNom.get(champNom.value.trim().toLowerCase());
            return nom ? etapesVersEquipement(graphe, modele, idSource, nom, { intermediaires }) : null;
        };
        const choisi = () => {
            if (!choixEquipement.checked) return null;
            const r = lire();
            return r?.etapes.length ? r.etapes : null;
        };
        function actualiser() {
            valider.textContent = 'Ajouter l\'étape';
            if (!choixEquipement.checked) {
                bilan.className = 'fr-message fr-message--info fr-text--sm';
                bilan.textContent = 'Une étape « Nouvelle étape » est ajoutée et reliée à l\'étape sélectionnée.';
                valider.disabled = false;
                return;
            }
            const r = lire();
            if (!r || !r.etapes.length) {
                const saisi = champNom.value.trim();
                bilan.className = `fr-message fr-message--${saisi ? 'error' : 'info'} fr-text--sm`;
                bilan.textContent = !saisi ? 'Choisissez un équipement dans la liste.'
                    : r ? 'C\'est l\'équipement de l\'étape sélectionnée : choisissez-en un autre.'
                        : 'Équipement inconnu dans le réseau du document : choisissez un nom de la liste.';
                valider.disabled = true;
                return;
            }
            const morceaux = [];
            const derniere = r.etapes[r.etapes.length - 1];
            if (r.etapes.length > 1) {
                const nouvelles = r.etapes.filter((e) => !e.existant).length;
                morceaux.push(`Chemin du réseau, ${r.etapes.length} tronçons : ${r.chemin.join(' → ')}.`);
                morceaux.push(nouvelles === r.etapes.length ? `${nouvelles} étapes ajoutées avec leur icône, chaque lien portant le nom de la liaison.`
                    : `${nouvelles} étape${nouvelles > 1 ? 's' : ''} ajoutée${nouvelles > 1 ? 's' : ''} ; ${r.etapes.length - nouvelles} déjà sur la page, reliée${r.etapes.length - nouvelles > 1 ? 's' : ''} sans être recréée${r.etapes.length - nouvelles > 1 ? 's' : ''}.`);
            } else {
                morceaux.push(derniere.existant ? `« ${derniere.nom} » est déjà sur la page : il est relié à l'étape sélectionnée, sans être recréé.` : `L'étape « ${derniere.nom} » est ajoutée${derniere.icone ? ' avec son icône' : ''} et reliée à l'étape sélectionnée.`);
                if (derniere.lien) morceaux.push(`Liaison directe : le lien porte « ${decoder(derniere.lien)} ».`);
                else if (r.chemin && r.chemin.length > 2) morceaux.push(`Le réseau passe par ${r.chemin.slice(1, -1).join(', ')} : cochez la case pour les ajouter.`);
                else if (!r.chemin) morceaux.push('Aucun chemin connu dans le réseau depuis l\'étape sélectionnée : lien sans nom.');
            }
            if (r.etapes.length > 1) valider.textContent = `Ajouter le chemin (${r.etapes.length} tronçons)`;
            bilan.className = 'fr-message fr-message--valid fr-text--sm';
            bilan.textContent = morceaux.join(' ');
            valider.disabled = false;
        }
        function terminer() {
            if (valider.disabled) return;
            reponse = choisi();
            if (choixEquipement.checked && !reponse) return;
            fermerModale(dialogue);
        }
        champNom.addEventListener('focus', () => { if (!choixEquipement.checked) { choixEquipement.checked = true; actualiser(); } });
        champNom.addEventListener('input', actualiser);
        champNom.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); terminer(); } });

        const dialogue = modale('fusain-modale-etape-liee', 'Ajouter une étape liée', h('div', {},
            h('fieldset', { class: 'fr-fieldset' },
                h('legend', { class: 'fr-fieldset__legend fr-text--regular' }, 'Nouvelle étape'),
                blocVierge, blocEquipement),
            h('div', { class: 'fusain-champ' }, h('label', { class: 'fr-label', for: idChamp }, 'Nom de l\'équipement'), champNom, liste),
            caseIntermediaires,
            bilan), [
            valider,
            bouton('Annuler', { variante: 'secondary', taille: 'md', onclick: () => fermerModale(dialogue) }),
        ]);
        dialogue.addEventListener('dsfr.conceal', () => resoudre(reponse), { once: true });
        actualiser();
        ouvrirModale(dialogue);
    });
}

// Ports affichés tels quels dans la fenêtre (le lien les garde en entités pour Mermaid)
const decoder = (t) => String(t).replace(/#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
