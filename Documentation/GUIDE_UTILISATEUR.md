# FUSAIN — Guide utilisateur

FUSAIN sert à produire des schémas (logigrammes, plannings, organigrammes, cartes mentales…) prêts à imprimer ou à insérer dans un document. Tout se passe dans votre navigateur : rien n'est envoyé sur un serveur.

## 1. L'écran

| Zone | Rôle |
|---|---|
| Barre d'outils | Nouveau, Ouvrir, Enregistrer, Exporter, Diaporama, Annuler / Rétablir, zoom, bascule Visuel / Code, Modèles, Bout en bout |
| Colonne de gauche | Les pages du document. « Ajouter une page » propose une page vierge ou un modèle de départ |
| Centre | La page, à ses proportions réelles. Le cadre en pointillés montre les marges (il n'est pas exporté) |
| Colonne de droite | Les propriétés de l'élément sélectionné, puis celles de la page et du document |

### Se déplacer et zoomer

- **Molette** : zoom avant ou arrière sous le pointeur ; le point visé reste sous la souris. Sur un pavé tactile, pincez pour zoomer ; glisser à deux doigts déplace la vue. Maj + molette fait défiler horizontalement.
- **Glisser** sur le schéma : déplace la vue (main ouverte, puis fermée pendant le geste). Un simple clic sélectionne toujours l'élément visé : le déplacement ne commence qu'au-delà de quelques pixels, et il ne change pas la sélection. Les éléments qui se glissent eux-mêmes (épingles d'une carte, points d'une matrice) gardent leur glisser.
- **Espace maintenue + glisser** : déplace la vue où que commence le geste, même sur un élément. Le bouton du milieu glissé fait de même.
- **Clic molette** : zoom à 100 %, sous le pointeur.
- **Boutons de la barre** : zoom arrière, zoom avant, ajuster à la fenêtre ; un clic sur le pourcentage ouvre un menu (ajuster, 50, 100, 150, 200, 400 %).
- **Écran tactile** : un doigt déplace la vue, deux doigts pincent pour zoomer.
- Le zoom va de 10 % à 6400 %. Une fois sorti de « ajuster à la fenêtre », la feuille est posée sur une toile : chacun de ses coins peut être amené au milieu de l'écran.

## 2. Construire un schéma sans coder

Trente-quatre types de schémas Mermaid s'éditent visuellement : logigramme, logigramme en couloirs, flux d'agents, diagramme de séquence, carte mentale, Gantt, camembert, frise chronologique, tableau Kanban, matrice à quadrants, diagramme d'états, parcours usager, graphique en barres et courbes, diagramme de flux, modèle de données, diagramme de classes, architecture technique, historique de versions, structure de paquet, diagramme C4 (contexte, conteneurs, composants, scénario dynamique, déploiement), diagramme de blocs, diagramme d'exigences, diagramme radar, carte proportionnelle (treemap), séquence ZenUML, diagramme d'Ishikawa, arborescence, diagramme de Venn, cas d'utilisation, modélisation par événements, diagramme syntaxique, cadre Cynefin et carte de Wardley ; s'y ajoutent les diagrammes de séquence PlantUML. Quelques écritures avancées se modifient par le code (§6).

**Gestes communs**

| Geste | Effet |
|---|---|
| Clic sur un élément | Le sélectionne ; ses propriétés apparaissent à droite |
| Double-clic | Modifie son texte sur place (Entrée pour valider, Échap pour annuler) |
| Glisser un élément sur un autre (logigramme, réseau) | Le place à gauche, à droite, au-dessus ou en dessous : la zone visée s'allume autour de la cible. Au centre d'un groupe : l'y range ; lâché dans le vide : sort de son groupe. Échap annule. Au clavier : bloc « Placer » du panneau |
| Pastille orange « + » | Clic : ajoute un élément relié. Glisser vers un autre élément : les relie |
| Suppr | Supprime l'élément sélectionné |

Vous ne placez pas les éléments au pixel : FUSAIN calcule la disposition. Vous agissez sur le contenu (étapes, liens, groupes) et sur le sens de lecture.

**Au clavier** — placez le focus sur la page (touche Tab), puis : flèches pour passer d'un élément à l'autre, Entrée ou F2 pour renommer, Suppr pour supprimer, Inser ou « + » pour ajouter un élément lié. Le « plan » en bas de la colonne de droite liste tous les éléments et permet de les sélectionner, y compris avec un lecteur d'écran.

**Logigramme** — une étape peut être représentée par une icône (« Représenter par une icône… », parmi les icônes du DSFR, les pictogrammes en noir et blanc et les icônes illustrées) : son texte s'affiche alors dessous. Sens de lecture, espacement (resserré, normal, aéré), tracé des liens (courbes, droits, en escalier), étapes (texte, forme, couleur, groupe, duplication), liens (texte, trait, extrémité, longueur, inversion), groupes imbriquables.

**Étape liée choisie dans le réseau** — quand le document contient un réseau (importé par les modèles réseau, ou des pages réseau), le bouton « Ajouter une étape liée… » de l'étape sélectionnée ouvre une fenêtre : « Étape vierge » (comme avant), ou « Équipement du réseau du document », avec saisie semi-automatique du nom. L'équipement choisi devient une étape à son nom et à son icône, reliée à l'étape sélectionnée ; si les deux équipements sont reliés dans le réseau, le lien porte les ports de cette liaison (« BAGG101 – BAGG1 »). Un équipement déjà présent sur la page est relié, sans être recréé. La case « Ajouter les équipements intermédiaires et le nom des liens », cochée par défaut, ajoute tout le chemin du réseau entre l'étape sélectionnée et l'équipement choisi (le même que « Bout en bout ») : chaque équipement traversé devient une étape, et chaque lien porte le nom de sa liaison, dans le sens du chemin ; la fenêtre annonce le chemin avant l'ajout (« 2 tronçons : SW-DIST-NORD-1 → SW-ACC-N1-01 → ESX-N101-01 »). Décochée, seul l'équipement choisi est ajouté. Sans réseau dans le document, le bouton ajoute directement une étape vierge. La pastille « + » et la touche Inser ajoutent toujours une étape vierge, sans fenêtre.

**Logigramme en couloirs** — un logigramme dont chaque groupe est le couloir d'un acteur (« Ajouter un couloir »). La case « Groupes en couloirs » fait passer n'importe quel logigramme d'une présentation à l'autre.

**Style d'un lien** (logigramme, couloirs, flux d'agents) — dans le panneau du lien : couleur du trait, épaisseur et « Flux animé » (lent ou rapide), un pointillé qui défile dans le sens du lien. Les autres réglages écrits dans le code (`linkStyle`) sont gardés.

**Flux d'agents** — des étapes dont la nature est précisée (tâche d'un agent, outil appelé, donnée d'entrée, décision, document consulté, action), rangées dans des agents (« Ajouter un agent ») ou une zone commune, et trois sortes de liens : enchaînement, consultation (pointillé) et chemin d'échec (croix).

**Diagramme de séquence** — participants (boîte ou personnage), messages, notes, blocs (boucle, alternative…), numérotation. Les ajouts se placent après l'élément sélectionné ; les flèches haut / bas le déplacent.

**Carte mentale** — idée fille, idée sœur, déplacement dans l'arborescence, forme de chaque idée.

**Gantt** — titre, format des dates, jours exclus, sections et tâches. Une tâche a un début (une date, ou `after` suivi de l'identifiant d'une autre tâche) et une durée (`5d`, `2w`) ou une date de fin.

**Camembert** — libellés, valeurs et couleur de chaque part ; vous pouvez coller deux colonnes copiées depuis un tableur.

**Frise chronologique** — périodes, événements de chaque période, sections. La pastille « + » d'une période lui ajoute un événement.

**Tableau Kanban** — colonnes et cartes. Pour changer une carte de colonne, glissez sa pastille « + » sur la colonne voulue.

**Diagramme d'états** — états et transitions (événement ou condition). Cochez « État initial » ou « État final » pour relier un état au point de départ ou d'arrivée ; la pastille « + » crée l'état suivant, ou relie deux états si vous la glissez de l'un à l'autre. Les états composés, notes et branchements se font par le code.

**Parcours usager** — sections et étapes ; chaque étape a une note de satisfaction de 1 à 5 et des acteurs séparés par des virgules.

**Graphique** — un tableau de données dans la colonne de droite : une ligne par catégorie, une colonne par série (barres ou courbe). Un clic sur une barre sélectionne sa valeur. Titres des axes, valeurs minimale et maximale, barres horizontales.

**Diagramme de flux (Sankey)** — des postes reliés par des flux chiffrés. La pastille « + » d'un poste crée un flux sortant ; glissée vers un autre poste, elle les relie. Un flux ne peut pas revenir vers son origine. Mermaid n'accepte pas les accents dans ce type de schéma : FUSAIN les retire des noms.

**Modèle de données** — entités, attributs (type, nom, clé, commentaire) et associations avec la cardinalité de chaque côté. Un clic sur un attribut le sélectionne ; un clic sur le titre sélectionne l'entité.

**Diagramme de classes** — classes, stéréotype, attributs et méthodes, relations (héritage, composition, agrégation, flèche, trait plein ou pointillé, multiplicités). Notes, espaces de noms et génériques se font par le code.

**Architecture technique** — services (nom, icône), groupes imbriquables et liaisons. L'icône se choisit parmi les six de Mermaid (serveur, base de données, disque, nuage, Internet, carré plein) ou, par le bouton « Autres icônes… », dans trois jeux : les 1 038 icônes du Système de Design de l'État (au trait, noms en anglais : `user`, `mail`, `computer`…), les pictogrammes de FUSAIN (au trait, en noir et blanc, noms en français : routeur, commutateur, pare-feu, VLAN, DMZ…) et les icônes illustrées (en couleur, noms en français : routeur, pare-feu, tribunal, réunion…), classées par thème. Dans le code, elles s'écrivent `dsfr:nom`, `picto:nom` et `illus:nom` ; aucun autre jeu n'est chargé (un code trouvé ailleurs qui écrit `logos:…` ou `carbon:…` affiche des points d'interrogation : remplacez ces icônes par celles de FUSAIN). Pour chaque liaison, vous choisissez le côté de départ et d'arrivée : c'est ce qui guide le placement ; une liaison peut porter un court texte (« fibre », « trunk 802.1Q »). Le libellé d'un service reçoit un fond blanc : une liaison qui passe dessous ne le barre plus.

**Réseaux informatiques** — la rubrique du même nom propose quatre modèles, tous des schémas d'architecture : réseau physique (icônes illustrées : arrivée opérateur, baie, commutateurs d'étage, postes, bornes Wi-Fi, avec la nature des câbles), réseau logique, en pictogrammes ou en icônes illustrées (pare-feu, DMZ, cœur de réseau de niveau 3 et un groupe par VLAN) et interconnexion de sites (siège, agences, réseau étendu de l'opérateur, accès VPN des nomades). Un groupe représente un VLAN, une zone ou un site ; son icône (pictogramme « VLAN », « DMZ », « Site ») le signale.

**Importer un réseau** — dans la même rubrique, « Importer un réseau (HPE IMC, LLDP : CSV, Excel)… » construit les schémas à partir d'exports tabulaires, lus dans le navigateur sans envoi :

- *Liens entre équipements* (obligatoire) : l'export « Gestion des liens » d'HPE IMC (Ressources › Liens, « Exporter », depuis IMC 7.3), les liens rendus par son API REST (`/imcrs/plat/res/link`) ou un rapport de voisins LLDP / CDP. Formats lus : CSV (virgule, point-virgule, tabulation), Excel `.xlsx`, tableau HTML enregistré en `.xls`. Un ancien classeur Excel 97-2003 est à réenregistrer en `.xlsx` ou en CSV.
- *Liste des équipements* (facultatif) : l'export de la liste des équipements d'IMC (libellé, adresse IP, catégorie, modèle, emplacement). Elle donne la bonne icône à chaque équipement et permet de regrouper par site.

Les colonnes sont reconnues d'après leur intitulé (« Left Node », « Right Interface », « leftSymbolName », « Remote System Name », « Device Category », « Location »…, en anglais ou en français) ; chacune peut être corrigée dans une liste déroulante. Pour un rapport LLDP produit par un seul équipement, sans colonne « côté A », indiquez son nom. Les nœuds écrits « nom(adresse IP) » sont séparés.

Options : icônes illustrées ou pictogrammes ; regroupement automatique, par emplacement, par préfixe du nom (« PAR-SW-01 » → PAR), par sous-réseau /24, ou aucun ; résumé des terminaux d'un même commutateur (« 12 téléphones IP ») ; abréviation des interfaces (GE1/0/1, XGE, BAGG) ; schéma logique quand l'export donne les VLAN. Une liaison vue des deux côtés n'est comptée qu'une fois ; les liens parallèles d'un agrégat sont réunis en un trait épais (« BAGG1 – BAGG1 · 2 liens × 10G ») ; un lien en panne est en pointillé. La catégorie vient de la liste des équipements, des capacités LLDP (Bridge, Router, Telephone, WLAN) ou, à défaut, du nom (`fw-`, `rt-`, `sw-`, `ap-`…).

Le résultat est une page « Réseau physique » et, si les VLAN sont connus, une page « Réseau logique (VLAN) ». Au-delà de 25 équipements d'infrastructure répartis en plusieurs groupes, l'import produit une vue d'ensemble des sites puis une page par site, où les voisins des autres sites figurent dans un cadre « Autres sites ». Les pages sont des logigrammes ordinaires : tout reste modifiable, et un seul Ctrl+Z retire l'import.

Pour obtenir ces fichiers depuis IMC (menus, colonnes, solutions de repli), voir le [guide des exports d'HPE IMC](GUIDE_IMC.md). Des exports fictifs pour essayer l'import se téléchargent depuis la fenêtre « À propos ».

**Commutateur et périphériques, Data center** — deux autres entrées de la rubrique lisent un fichier simple, une ligne par lien : commutateur ; nom du lien (port, agrégat) ; périphérique ou commutateur relié ; et, en 4e colonne facultative, les VLAN propagés (« 10,20,100-110 »). « Commutateur et périphériques » propose tous les réglages (une page, une page par commutateur, par type, découpage au-delà d'un nombre de périphériques, ordre, disposition en rangées ou en colonnes, place du nom du lien). « Data center » les règle pour un data center entier : une vue d'ensemble (sur plusieurs pages au-delà de 40 commutateurs : une page des cœurs, puis une page par site), puis la vue de chaque commutateur dans l'ordre de l'arbre (cœur, distribution, accès), découpée au-delà de 40 périphériques ; les commutateurs en cascade sont reconnus quel que soit le nombre de niveaux. Un lien entre deux commutateurs décrit des deux côtés devient un seul trait qui porte les deux ports (« BAGG101 – BAGG1 », côté amont puis côté aval). Avec l'option VLAN, chaque lien passe par un nœud VLAN (icône et liste des VLAN). Un document compte au plus 365 pages.

**Réseau seulement, sans schéma** — les trois imports réseau (IMC / LLDP, Commutateur et périphériques, Data center) proposent, sous « À créer », « Le réseau seulement : équipements et liaisons, sans schéma ». Aucune page n'est alors dessinée : les équipements et les liaisons sont enregistrés avec le document, puis la fenêtre « Bout en bout » s'ouvre pour choisir les liaisons à afficher. Le bouton « Bout en bout » de la barre d'outils la rouvre à tout moment.

**Niveau 3 d'un parc Comware** — dans Réseaux informatiques, « Niveau 3 d'un parc Comware » charge les configurations de tous les commutateurs et routeurs de niveau 3 (plusieurs fichiers, ou une archive ZIP du centre de configuration d'IMC). FUSAIN en déduit les liaisons de niveau 3 (sous-réseaux partagés), les adjacences OSPF, les voisins hors parc (opérateurs, FAI, pare-feu) et classe chaque équipement en WAN, MAN ou LAN ; la fenêtre affiche la raison de chaque classement, que vous pouvez corriger dans la liste. Pages créées au choix : vue d'ensemble WAN / MAN / LAN, une page par VRF, une page par aire OSPF. Trait épais : adjacence OSPF ; flèche : routes statiques ; pointillé : routes de secours. Voir le guide IMC, section 7 ter.

**Liaison de bout en bout** — le bouton « Bout en bout » de la barre d'outils relit les réseaux importés (enregistrés avec le document, avec ou sans page) et les pages réseau, et propose leurs équipements, avec saisie semi-automatique. Pour chaque liaison, choisissez deux équipements, une couleur et un trait (animé lent, animé rapide ou fixe) : la fenêtre affiche aussitôt le chemin trouvé (« 7 tronçons : ESX-N101-01 → SW-ACC-N1-01 → … »). Le chemin est le plus court en nombre de liens ; il ne traverse que des commutateurs, routeurs et pare-feu (un serveur relié à deux commutateurs n'est pas un passage). « Ajouter une liaison » en ajoute d'autres : les liaisons qui passent par un même équipement sont fusionnées sur un même schéma (chaque équipement et chaque tronçon commun n'y figurent qu'une fois, le tronçon commun gardant la couleur de la première liaison) ; celles qui n'ont aucun équipement en commun ont chacune leur page, ce que la fenêtre annonce avant la création. « Créer la page » ajoute, après la page courante, une page « Bout en bout : A ↔ B » par schéma, où les équipements des chemins se suivent de gauche à droite, chaque tronçon en trait de la couleur de sa liaison, avec le nom du lien (dans le sens du chemin) et, en option, ses VLAN. La page est un logigramme ordinaire, modifiable.

**Historique de versions** — commits, branches et fusions. Les ajouts se placent à la fin de l'historique, sur la « branche de travail ». La pastille « + » d'un commit ou d'une branche y ajoute un commit ; glissée vers une autre branche, elle fusionne la première dans la seconde. FUSAIN refuse les opérations que Mermaid rejetterait (fusion sans rien à fusionner, par exemple).

**Structure de paquet** — une suite de champs, chacun d'une taille en bits ; les positions sont recalculées quand vous ajoutez, déplacez ou redimensionnez un champ.

**Diagramme C4** (contexte, conteneurs, composants, scénario dynamique, déploiement) — personnes, systèmes, conteneurs et composants, internes ou externes, rangés dans des limites ou des nœuds de déploiement (`Deployment_Node`, `Node`) imbriquables, et reliés par des relations (libellé, technologie, sens du tracé). Une limite vide n'est pas admise : elle disparaît avec son dernier élément.

**Diagramme de blocs** — des blocs rangés en colonnes : choisissez le nombre de colonnes, la forme et la largeur de chaque bloc, insérez des espaces, regroupez des blocs dans un groupe qui a ses propres colonnes, et reliez-les par des liens.

**Diagramme d'exigences** — exigences (nature, identifiant, énoncé, risque, méthode de vérification), éléments qui y répondent, et relations typées (contient, satisfait, vérifie, dérive de…).

**Diagramme radar** — un tableau de données : une ligne par axe, une colonne par courbe. Valeurs au centre et au bord, grille en cercles ou en polygones, légende. Chaque courbe prend une couleur différente.

**Carte proportionnelle (treemap)** — des rubriques emboîtées et des cases dont la surface suit la valeur. La pastille « + » d'une case la divise en sous-cases ; glissée sur une autre case, elle y range la première. Une rubrique vaut la somme de ce qu'elle contient.

**Séquence ZenUML** — une autre écriture du diagramme de séquence : participants (personne, base de données, file…), messages, appels avec retour et messages imbriqués, blocs (condition avec « sinon », boucle, option, en parallèle, essai). La pastille « + » d'un message ajoute sa réponse ; celle d'un participant, un message vers un nouveau participant. Ce type s'appuie sur une extension de Mermaid chargée à la première page qui l'utilise.

**Diagramme d'Ishikawa (causes et effet)** — un effet unique, des catégories (méthodes, personnel, outils…) et leurs causes. Comme pour la carte mentale : cause fille ou sœur, déplacement, rattachement à l'élément précédent ou remontée d'un niveau.

**Arborescence** — une hiérarchie d'éléments (organigramme de services, plan de site, dossiers), avec les mêmes gestes que le diagramme d'Ishikawa ; elle peut avoir plusieurs éléments de premier niveau.

**Diagramme de Venn** — jusqu'à six ensembles et les intersections que vous nommez (cochez les ensembles concernés). Une taille facultative règle la surface relative de chaque ensemble ou intersection.

**Cas d'utilisation** — acteurs, cas (ellipse ou rectangle) rangés dans des limites de système, et relations : association (avec un texte facultatif), inclusion, extension, généralisation. La pastille « + » d'un acteur crée un cas associé, celle d'un cas un cas inclus. Supprimer une limite garde ses cas.

**Modélisation par événements** — une frise d'étapes : écran, commande, événement, vue de lecture, automate, chacune avec ses données et l'étape qui l'alimente. Les numéros se recalculent quand vous ajoutez, déplacez ou supprimez une étape. Les noms s'écrivent sans espace ni accent : « Dépôt validé » devient « DepotValide ».

**Diagramme syntaxique** — une grammaire en EBNF, ABNF ou PEG : une règle par tracé, avec son nom et son expression (l'aide sous le titre rappelle l'écriture). Renommer une règle met à jour ses emplois dans les autres règles.

**Cadre Cynefin** — les situations rangées dans les cinq domaines (complexe, compliqué, évident, chaotique, confus) et les passages d'un domaine à l'autre. Cliquez sur le nom d'un domaine pour y ajouter une situation ; tirez sa pastille vers un autre domaine pour créer un passage.

**Carte de Wardley** — ancres et composants placés selon leur visibilité (de bas en haut) et leur évolution (de gauche à droite) : glissez-les à la souris sur la carte, comme les notes. Dépendances, évolution prévue (flèche rouge), mode de fourniture (fait maison, acheté…). Renommer un composant renomme ses dépendances.

**Page vierge** — une page sans schéma, pour une page de garde ou un intercalaire : seuls son titre, son sous-titre et son pied de page sont imprimés. Vous pouvez lui donner un schéma plus tard (« Choisir un schéma »).

**Matrice à quadrants** — titre, axes, nom des quatre zones, points. C'est le seul schéma où vous placez librement un élément : glissez un point à la souris dans la matrice.

## 3. Diapositives de texte

**Écrire sur la diapositive** — cliquez sur un texte : il s'ouvre à sa place, avec sa police, sa taille et son alignement, et la diapositive se met à jour à chaque lettre. Entrée passe à la ligne, Tab passe au texte suivant, Échap (ou un clic ailleurs) termine ; Ctrl+Z annule toute la saisie.

**Mettre en forme** — pendant la saisie, une barre s'affiche au-dessus du texte : **G** gras, *I* italique, ~~B~~ barré, **A** couleur du texte (Bleu France, Rouge Marianne, vert, orange, violet, turquoise, gris, noir, blanc ou couleur d'origine), **S** stabilo (surligneur jaune, vert, rose, bleu ou orange, ou sans stabilo), ✕ efface la mise en forme. Elle s'applique au passage sélectionné ; sans sélection, à tout le texte (un mot, une ligne, un paragraphe : sélectionnez-le, ou cliquez dedans pour tout le texte). Raccourcis : Ctrl+B gras, Ctrl+I italique, Ctrl+Maj+X barré, Ctrl+Maj+H stabilo jaune (ou retrait). Les sous-parties d'un sommaire en colonnes s'écrivent une par ligne ; une ligne de tableau s'écrit sur toute la rangée, cellules séparées par « | ».

En plus des schémas, une page peut être une **diapositive de texte** : page de titre, sommaire, intercalaire, texte en colonnes, chiffres clés, frise d'étapes, blocs, ou texte libre (titres, paragraphes, puces, tableau). « Ajouter une page » les propose dans la rubrique « Diapositives de texte ».

- Les mises en page et leur style (couleurs, tailles, filets) sont ceux des diapositives libres de VALOR, conformes à la charte graphique de l'État pour les présentations. Vous ne réglez pas le style : vous choisissez une mise en page et vous écrivez les textes.
- Un clic sur un texte l'ouvre en saisie sur place (voir ci-dessus) ; la colonne de droite donne aussi tous les champs. La pastille « + » d'un élément en ajoute un à la suite.
- Dans les champs du panneau, la mise en forme s'écrit par des marques, comme en Markdown ; la zone « Mise en forme » du panneau les pose sur le passage sélectionné (ou sur tout le champ) :
  - `**gras**`, `*italique*`, `~~barré~~`, `==stabilo jaune==` ;
  - `[texte]{rouge}` pour une couleur (`bleu`, `rouge`, `vert`, `orange`, `violet`, `turquoise`, `gris`, `noir`, `blanc` ou `#rrggbb`) ;
  - `[texte]{stabilo-vert}` pour un autre stabilo (`jaune`, `vert`, `rose`, `bleu`, `orange`) ;
  - `[texte]{bleu stabilo-rose gras italique barre}` pour plusieurs réglages à la fois ;
  - une barre oblique inverse écrit le caractère tel quel (`\*`). Un astérisque ou « == » entouré d'espaces (`5 * 3`, `a == b`) reste du texte.
- Un retour à la ligne dans un champ est repris sur la diapositive ; une marque peut couvrir plusieurs lignes. La mise en forme est la même à l'écran, en PDF (Marianne italique incorporée), en PNG et en SVG ; l'export Visio garde le texte, mais pas la mise en forme de chaque mot.
- « Mise en page » change de modèle en conservant les textes qui y ont leur place.
- La diapositive remplit la zone utile de la page : le rendu de référence est l'A3 paysage ; sur un autre format, elle est mise à l'échelle.
- Icônes : dans le sommaire, les colonnes, les chiffres clés, la frise et les blocs, chaque élément peut recevoir une icône (« Ajouter une icône… ») ; dans le texte libre, « Icône » ajoute un bloc icône. Ce sont les mêmes jeux que pour les schémas : icônes du DSFR, pictogrammes (dessinés à la couleur de la diapositive) et icônes illustrées.
- Les images libres (photos, logos) ne sont pas prises en charge.

## 4. Cartes

Une page peut aussi être une **carte thématique**, avec le moteur de SimpleCarto : « Ajouter une page », rubrique « Cartes ». Cinq modèles servent de point de départ : monde, région du monde, France (départements), région (départements) et EPCI (communes) ; le panneau propose aussi la région détaillée à la commune, le département et la commune seule.

- **Échelle et zone** : en tête du panneau. Selon l'échelle, choisissez la région du monde (ou « Pays ayant des données »), la région, le département, l'EPCI ou la commune.
- **Données** : « Importer un fichier CSV… » lit un fichier séparé par des points-virgules, des virgules ou des tabulations. Indiquez la colonne des codes (INSEE pour les communes et départements, SIREN pour les EPCI, ISO à trois lettres pour les pays) et le calcul : valeur (somme par territoire), part du total, ratio de deux colonnes ou évolution de l'une à l'autre. À l'échelle des départements, un code de commune est ramené à son département. Seuls les territoires de la carte sont gardés. Le fichier reste en mémoire pendant la session : si vous changez ensuite de région, de zone ou d'échelle, il est relu automatiquement pour la nouvelle carte, et « Actualiser les données » le relit à la demande. Si aucune valeur ne concerne la carte affichée (fichier oublié après un rechargement de la page, par exemple), un avertissement le signale : la carte reste grise et la palette n'a rien à colorer. Réimportez alors le fichier. Pour essayer, la fenêtre « À propos » propose trois fichiers d'exemple (départements, communes, pays du monde), aux valeurs fictives.
- Un **clic sur un territoire** le sélectionne : vous pouvez saisir ou corriger sa valeur, lui donner une étiquette à la place de son nom. Le double-clic modifie l'étiquette sur place.
- **Couleurs** : dégradé Bleu France, deux palettes divergentes (vert-jaune-rouge et l'inverse) ou une palette personnalisée de deux ou trois couleurs ; couleurs du fond, des territoires voisins et des territoires sans donnée ; légende des valeurs.
- **Étiquettes** : nom, valeur, ou les deux, placées sans chevauchement ; elles peuvent être limitées à certains noms ou codes, ou aux territoires dont la valeur de filtre passe un seuil (« >= 1000 »).
- **Fonds de carte** (France métropolitaine) : relief, cours d'eau, voies ferrées, routes nationales, et le réseau routier de ROUTE 500 classé par fonction (autoroutes et voies rapides, liaisons principales, liaisons régionales). ROUTE 500 n'est plus mis à jour par l'IGN depuis 2021 : une route ouverte depuis n'y figure pas.
- **Épingles** (un point ou une icône à une latitude et une longitude, avec libellé et légende ; « Épingle à une adresse… » la place à une adresse de la Base Adresse Nationale, choisie par département, commune, voie et numéro), **pictogrammes** (icônes du DSFR, pictogrammes de FUSAIN ou icônes illustrées) et **annotations** (bulle de texte et flèche) : ajoutez-les depuis le panneau, puis glissez-les à la souris sur la carte ; pour une annotation, la bulle et la pointe de la flèche se déplacent séparément.

Les contours des communes et les fonds de carte sont téléchargés à la première carte qui en a besoin, puis restent disponibles hors ligne. Comme dans SimpleCarto, les départements et régions d'outre-mer sont dessinés en encarts rapprochés de la métropole.

## 5. La page

Dans la colonne de droite, bloc « Page » : format (A4, A3), orientation, marges, titre, sous-titre, pied de page, taille et position du schéma.

La **description du schéma** n'est pas imprimée : elle est lue par les lecteurs d'écran et conservée dans l'export SVG. Renseignez-la en une ou deux phrases pour les personnes qui ne voient pas le schéma. Le pied de page accepte les jetons `{n}`, `{total}` et `{date}`.

FUSAIN vous avertit si le texte devient trop petit pour être lu une fois imprimé : passez en A3, changez d'orientation ou allégez le schéma.

Chaque page a son propre format : un même document peut mêler A4 et A3.

## 6. Le mode code

Le bouton « Code » affiche le code Mermaid de la page à côté de l'aperçu, mis à jour pendant la frappe. En cas d'erreur, le dernier aperçu valide reste affiché.

### Repères d'aide au débogage

Dans un logigramme, certaines écritures sont acceptées par Mermaid mais trahissent souvent une erreur. Le mode code les surligne, avec un message dans la liste sous le code (un clic sur « Ligne N » sélectionne le passage) :

- **en rouge, les lignes orphelines** : propriétés d'un lien (`e3@{ animation: fast }`) alors qu'aucun lien ne s'appelle `e3` (Mermaid dessine à la place une boîte « e3 ») ; élément déclaré mais relié à rien ; guillemet jamais refermé ;
- **en jaune, les énoncés découpés** sur plusieurs lignes : un texte entre guillemets qui continue à la ligne suivante. Mermaid l'accepte (le retour à la ligne apparaît dans le libellé) ; écrivez plutôt `<br/>` pour garder une déclaration par ligne.

### Erreurs de syntaxe : diagnostic et réparation

Quand une ligne est mal écrite, le message d'erreur indique :

- **la ligne réelle**, surlignée dans la marge du code, avec un repère sous l'endroit où la lecture s'est arrêtée. La numérotation tient compte du bloc `---` de tête, des commentaires et des lignes vides, que Mermaid ne compte pas. Un `end` oublié est signalé à la ligne qui ouvre le groupe, pas en fin de code ;
- **l'objet que la ligne essaie d'écrire** (étape, lien, groupe, message, tâche, part…) et la cause de l'erreur, en français ;
- **la syntaxe attendue** pour cet objet, avec un exemple ;
- **des réparations proposées**. Chacune a d'abord été essayée : seules celles qui donnent un schéma (ou qui corrigent la ligne quand une autre erreur suit) sont affichées. « Appliquer » modifie le code ; Ctrl+Z revient en arrière. En dernier recours, la ligne peut être mise en commentaire (`%%`) pour afficher le reste du schéma.

Exemples de fautes reconnues : flèche à un tiret (`A -> B`), libellé contenant des parenthèses sans guillemets (`A[Texte (détail)]`), crochet ou guillemet non refermé, guillemets typographiques (« » “ ”), `subgraph` ou `loop` sans `end`, `end` en trop, mot clé mal orthographié (`subgrap`, `participan`, `flowchar`), message de séquence sans deux-points, relation entre entités sans libellé, part de camembert avec une virgule décimale, date de Gantt au format français, liaison d'architecture sans côtés, lettres accentuées dans un diagramme de flux, option de carte mal orthographiée.

Une faute en fin de ligne (guillemet ou crochet non fermé) n'est souvent remarquée qu'à la ligne suivante. La ligne d'avant est donc contrôlée aussi : ses réparations sont proposées sous la forme « Ligne N : … ». Si la ligne signalée ne présente aucune faute, le message désigne directement la ligne d'avant (« Erreur ligne 3 — Part (signalée ligne 4) »).

Le message reste au-dessus du schéma quel que soit le zoom ; s'il est long, il défile.

« Aller à la ligne » place le curseur sur la ligne fautive. « Détail technique » montre le message d'origine de Mermaid.

### Index des syntaxes

Le bouton **Syntaxes**, au-dessus du code, ouvre l'index : pour chaque type de schéma, la première ligne attendue puis chaque sorte d'objet, avec son écriture, un conseil et un exemple. « Insérer l'exemple » l'ajoute sous la ligne du curseur.

L'étiquette au-dessus de l'éditeur indique si la page reste éditable visuellement. Si vous utilisez une écriture avancée que l'éditeur visuel ne connaît pas, la page passe en « code seul » : rien n'est perdu, elle se modifie simplement par le code.

### Schémas PlantUML (`@startuml`)

FUSAIN interprète localement (sans serveur ni bibliothèque externe) les blocs `@startuml … @enduml`, `@startmindmap … @endmindmap`, `@startwbs … @endwbs` et `@startgantt … @endgantt` pour neuf familles de diagrammes : séquence, classes, états, activité, entités-relations, composants / cas d'utilisation, C4-PlantUML, carte mentale et Gantt.

- Un **diagramme de séquence** PlantUML s'édite directement à la souris, comme un diagramme de séquence Mermaid : le code reste écrit en PlantUML. La forme PlantUML de chaque participant (base de données, file, entité…) se choisit dans son panneau ; « Convertir en code Mermaid » fait passer la page en syntaxe Mermaid.
- Pour les autres familles, le bouton **« Convertir pour l'édition visuelle »** traduit le code PlantUML en code Mermaid équivalent afin de poursuivre l'édition à la souris (`Ctrl+Z` annule la conversion).

Pour quitter la zone de code au clavier : Échap, puis Tab.

## 7. Enregistrer, présenter et exporter

- **Enregistrer** (`Ctrl+S`) produit un fichier `.fusain.json` contenant tout le document. Son nom est tiré du titre du document, ou reprend celui du fichier ouvert ou choisi en dernier.
- **Enregistrer sous…** (bouton à disquette à côté d'« Enregistrer », `Ctrl+Maj+S`) permet de choisir le nom du fichier. Sur les navigateurs qui le prennent en charge (Chrome, Edge), le sélecteur du système permet aussi de choisir le dossier et lie le document à ce fichier : les `Ctrl+S` suivants enregistrent alors directement dans le fichier d'origine (le dépôt d'un fichier `.fusain.json` sur la fenêtre fait de même). Ailleurs (Firefox, Safari), une boîte demande le nom ; l'extension `.fusain.json` est ajoutée si besoin et le fichier est remis au navigateur, qui le range dans son dossier de téléchargements.
- **Ouvrir** recharge un tel fichier (ou glissez-le sur la fenêtre). Un fichier `.mmd`, `.txt`, `.puml`, `.plantuml` ou `.iuml` contenant du code Mermaid ou PlantUML est ajouté comme nouvelle page.
- **Diaporama** (`F5` ou bouton « Diaporama ») ouvre le document dans un onglet plein écran : navigation au clavier (flèches, Espace, Début / Fin), lecture automatique réglable, sélection d'une zone à la souris pour zoomer dessus, zoom au double-clic ou à la molette, et retour à la taille initiale (`Échap`, `0`, `1`).
- **Exporter** : PDF (vectoriel, une page par page du document), PNG (150, 300 ou 600 ppp, fond transparent possible, schéma seul possible), SVG ou Visio.

### Exporter vers Microsoft Visio

Le format **Visio (.vsdx, modifiable)** produit un seul fichier, lisible par Microsoft Visio 2013 et suivants, ainsi que par LibreOffice Draw. Chaque page FUSAIN y devient une page Visio, au même format et dans la même orientation.

- Les formes, les traits et les textes sont des objets Visio modifiables : couleur, épaisseur, texte.
- Une étape, un état ou un équipement devient un groupe (forme, icône, libellé) qui se déplace d'un bloc.
- Sur les logigrammes (dont les réseaux importés), les diagrammes d'états, de classes, entités-relations et d'architecture, les liaisons deviennent des **connecteurs collés** : déplacez une forme dans Visio, ses liaisons suivent. Visio recalcule alors leur tracé selon son propre routage.
- Les icônes illustrées sont des images incorporées ; les icônes du DSFR et les pictogrammes restent vectoriels.
- Le texte est en police Marianne : si elle n'est pas installée sur le poste, Visio la remplace par une police voisine, et un libellé peut alors paraître un peu plus large.
- Simplifications : les dégradés prennent leur couleur moyenne ; le relief d'un fond de carte n'est pas repris ; une page dont le contenu ne peut pas être converti en formes est insérée en image, et le message de fin d'export l'indique.

Le brouillon conservé automatiquement par le navigateur est une commodité, pas une sauvegarde : il disparaît si vous effacez les données du navigateur.

## 8. Raccourcis

| Touches | Effet |
|---|---|
| Ctrl+Z / Ctrl+Y | Annuler / rétablir |
| Ctrl+S / Ctrl+Maj+S | Enregistrer / Enregistrer sous… |
| Ctrl+O | Ouvrir |
| F5 | Lancer le diaporama |
| Molette / Maj + molette | Zoom sous le pointeur / défilement horizontal |
| Glisser, Espace + glisser | Déplacer la vue |
| Clic molette | Zoom à 100 % |
| Ctrl++ / Ctrl+− | Zoom avant / arrière |
| Ctrl+0 / Ctrl+1 | Zoom à 100 % / ajuster à la fenêtre |

## 9. Hors ligne

Après une première visite, FUSAIN fonctionne sans réseau et peut être installé comme une application depuis le menu du navigateur. Quand une nouvelle version est publiée, un bandeau propose la mise à jour.
