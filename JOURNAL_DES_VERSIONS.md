# Journal des versions — FUSAIN

Chaque version suit le même cycle : mesure ou essai → correction → recette (logique, Chrome, Firefox) → publication.

## 0.38.1 — 9 décembre 2026 — sécurité : deux blocages de l'onglet corrigés

- **Mesure** : revue de sécurité des changements depuis la 0.22.0 (méthode de Strix) et chronométrage de chaque analyseur sur 2 900 lignes piégées (Chrome sans tête). Deux expressions régulières à coût explosif, lues dès l'ouverture d'un fichier et reprises avec le brouillon à chaque démarrage : S11 (`id@{ … }` du logigramme, 23,6 s pour 4 000 espaces) et S12 (message de séquence, 54 s pour 1 000 espaces). Détail dans `AUDIT_SECURITE_FUSAIN.md`, complément du 9 décembre.
- **Correction** : propriétés `@{ }` lues par une expression sans quantificateurs concurrents ; messages de séquence lus sans expression régulière (`lireMessage`), avec des résultats identiques à l'ancienne lecture sur 300 000 lignes. Garde commune `ligneTropLongue` (`js/securite.js`) : au-delà de 2 000 caractères sur une ligne, la page se modifie par le code, avec un message, et les contrôles du code ne relisent pas le logigramme.
- **Recette** : test de logique (lignes piégées de 20 000 caractères traitées en moins de 2 s, lectures inchangées, garde) ; 101 tests de logique réussis.

## 0.38.0 — 8 décembre 2026 — niveau 3 d'un parc Comware : WAN, MAN, LAN, VRF, OSPF

- **Demande** : à partir de l'extraction d'HPE IMC des éléments de routage du parc de commutateurs (routes statiques, OSPF, VRF), disposer de schémas réseau de niveau 3 de l'infrastructure, qui compte un WAN, un MAN et plusieurs LAN. Source retenue : les sauvegardes de configuration du centre de configuration d'IMC ; classement WAN / MAN / LAN déduit des configurations.
- **Lecture** (`js/niveau3.js`, logique pure) : `lireConfigComware` lit `sysname`, VRF, interfaces (adresses, secondaires, VRF, VRRP, `shutdown`, OSPF d'interface), processus OSPF (router-id, VRF, aires, `network` à masque joker, stub / nssa, interfaces silencieuses, `import-route`, `default-route-advertise`), voisins BGP et routes statiques (lecteur de la 0.34.0). Les vues se lisent aussi dans une configuration sans indentation ; les « # » indentés de la vue BGP ne la ferment pas.
- **Analyse** (`analyserNiveau3`) : liaisons de niveau 3 (sous-réseau sur deux équipements) et segments partagés (trois ou plus) ; adjacences OSPF ; ABR, ASBR ; routes statiques entre équipements du parc ou vers des voisins hors parc ; voisins eBGP. Classement : WAN si relié à un voisin hors parc à adresse publique, eBGP ou décrit comme WAN / MPLS / opérateur / Internet ; MAN par le nom ou par au moins deux liaisons de transit et peu de réseaux d'extrémité ; LAN sinon. Un pare-feu privé qui reçoit la route par défaut ne fait pas d'un site un WAN. Raisons affichées, zones corrigeables.
- **Pages** (`produirePagesNiveau3`) : vue d'ensemble (cadres WAN, MAN, LAN empilés : les liens sont orientés de la zone haute vers la zone basse, car Mermaid range les éléments dans le sens des liens ; voisins WAN au-dessus de leur routeur, sans flèche), une page par VRF, une page par aire OSPF ; aires écrites en décimal. Pages en portrait. Le réseau de niveau 3 peut être enregistré avec le document pour « Bout en bout ».
- **Fenêtre** (`js/import-niveau3.js`) : plusieurs fichiers ou archive ZIP (`lireZip` donne désormais la liste des noms), ajouts successifs, tableau des équipements avec zone corrigeable, raison, VRF, aires, routes ; alias partagés avec le routage d'un commutateur.
- **Exemple** : `Documentation/exemples-reseau/comware-parc-niveau3.zip` et `parc-niveau3/` (sept configurations fictives : deux routeurs WAN, MPLS en eBGP et Internet, deux cœurs MAN en boucle, trois sites LAN dont un sans OSPF, aires 0, 10 stub et 20, VRF d'administration et d'invités).
- **Documentation** : guide IMC section 7 ter (export d'iCC, lignes lues, règles de déduction, pages, limites).
- **Recette** : deux tests de logique (lecture, configuration sans indentation, parc d'exemple : 9 liaisons, segment VRF_ADMIN, zones, eBGP, ABR / ASBR, aire stub, classement imposé, huit pages relues à l'identique) ; « jeux d'exemple » de la recette Chrome passé à 16 ; essai Playwright dans Chrome (archive ZIP, zone corrigée, huit pages rendues, aucune erreur).

## 0.37.1 — 8 décembre 2026 — étape liée : équipements intermédiaires et nom des liens

- **Demande** : à l'ajout d'une étape liée choisie dans le réseau, les équipements intermédiaires et le nom des liens manquaient ; une case cochée par défaut doit les ajouter.
- **Correction** : case « Ajouter les équipements intermédiaires et le nom des liens » (cochée par défaut). Le chemin est celui de « Bout en bout » (`cheminReseau` : plus court en nombre de liens, par les commutateurs, routeurs et pare-feu d'abord). Chaque équipement traversé devient une étape à son nom et à son icône ; chaque lien porte les ports de sa liaison, écrits dans le sens du chemin (`portsEntre`, aussi appliqué au lien direct). Les équipements déjà sur la page sont reliés sans être recréés, et un lien déjà tracé n'est pas doublé : ajouter deux serveurs du même commutateur d'accès partage le tronçon commun. La fenêtre annonce le chemin et le bouton devient « Ajouter le chemin (N tronçons) » ; décochée, elle signale les équipements par lesquels le réseau passe. `etapesVersEquipement` (`js/reseau.js`) ; `ajouterEtapeLiee` accepte une suite d'étapes.
- **Recette** : test de logique (chemin à trois tronçons, ports retournés dans le sens du chemin, case décochée, équipement déjà présent, chemin déjà tracé non doublé, équipement de l'étape elle-même) ; essai Playwright dans Chrome sur la topologie de la démo (SW-DIST-NORD-1 → ESX-N101-01 par SW-ACC-N1-01, puis ESX-N101-02 sur le même tronçon), sans erreur de page.

## 0.37.0 — 8 décembre 2026 — étape liée choisie parmi les équipements du réseau

- **Demande** : pour le bouton « Ajouter une étape liée », une fenêtre qui propose une étape vierge ou un équipement choisi dans la liste des équipements chargés dans le document.
- **Correction** : le bouton devient « Ajouter une étape liée… » quand le document contient un réseau (champ `reseaux` des imports et pages réseau, lus par `grapheReseau`). La fenêtre (`js/etape-liee.js`) propose « Étape vierge » ou « Équipement du réseau du document (N) », avec saisie semi-automatique ; le message sous le champ annonce ce qui sera fait. L'équipement devient une étape à son nom (protégé pour Mermaid) et à son icône ; si une liaison est connue entre l'étape de départ et l'équipement, le lien porte ses ports ; un équipement déjà sur la page est relié sans être recréé. Sans réseau, le bouton reste direct ; la pastille « + » et la touche Inser ne changent pas. Logique pure : `equipementsDuReseau` et `etapeEquipement` (`js/reseau.js`), `ajouterEtapeLiee` (`js/diagrammes/logigramme.js`).
- **Défaut corrigé au passage** : le piège de focus des fenêtres du DSFR prend tout `<input>` sans attribut `type` pour un bouton radio et lève une erreur (« reading 'keep' ») ; le champ d'équipement de « Bout en bout » en était atteint. `type="text"` ajouté.
- **Recette** : test de logique (liste triée, nom piégé `SRV<A&B>`, ports sur le lien, équipement déjà présent, inconnu, étape vierge) ; essai Playwright dans Chrome sur un document portant la topologie de la démo (1 278 équipements) : équipement avec icône et ports, doublon relié, étape vierge, Annuler, aucune erreur de page.

## 0.36.0 — 7 décembre 2026 — choisir le nom du fichier à l'enregistrement

- **Demande** : pouvoir changer le nom du fichier lors d'une sauvegarde.
- **Constat** : « Enregistrer » nommait toujours le fichier d'après le titre du document. « Enregistrer sous… » n'existait que par `Ctrl+Maj+S`, sans bouton, et seulement sur les navigateurs dotés du sélecteur de fichier (Chrome, Edge) : sous Firefox et Safari, le nom ne pouvait pas être changé.
- **Correction** : bouton « Enregistrer sous… » (icône disquette, à droite d'« Enregistrer »). Avec le sélecteur du système, le nom choisi y est proposé et retenu ; sans lui, une boîte « Enregistrer sous… » demande le nom (prérempli, sélectionné sans l'extension, Entrée pour valider, nom vide refusé). Le nom retenu, ou celui du fichier ouvert, est repris par les « Enregistrer » suivants ; « Nouveau » revient au nom tiré du titre. Le message de fin cite le nom du fichier.
- **Nom saisi** (`nomEnregistrementSur`, `js/securite.js`, logique pure) : accents et espaces gardés ; séparateurs de chemin, caractères refusés par Windows (`< > : " / \ | ? *`) et caractères de contrôle remplacés par un tiret ; points et tirets de tête retirés ; `.fusain.json` ajouté si le nom ne finit pas par `.json` ; 120 caractères au plus, extension comprise.
- **Icône** `save-3-line` du DSFR ajoutée aux icônes embarquées (le test « chaque icône utilisée par un bouton est embarquée » l'a exigé).
- **Recette** : test de logique du nom saisi ; sélecteur de la recette Chrome rendu exact (« Enregistrer » ne doit plus désigner aussi « Enregistrer sous… ») ; essai Playwright dans Chrome privé du sélecteur de fichier : boîte, nom vide refusé, « Mon schéma / réseau » → `Mon schéma - réseau.fusain.json`, nom repris par « Enregistrer », Annuler sans téléchargement.

## 0.35.0 — 28 novembre 2026 — mise en forme du texte des diapositives

- **Demande** : dans les diapositives, mettre du texte en gras, en italique, le barrer, changer la couleur d'un mot, d'une ligne ou d'un paragraphe, et surligner avec un effet stabilo.
- **Syntaxe** (`js/texte-riche.js`, logique pure) : `**gras**` (comme avant), `*italique*`, `~~barré~~`, `==stabilo jaune==`, `[texte]{rouge}`, `[texte]{stabilo-vert}`, `[texte]{bleu stabilo-rose gras italique barre}` ; marques imbriquées, sur plusieurs lignes ; `\*` pour un caractère tel quel. Palette fermée (9 couleurs du texte, 5 stabilos) ou `#rrggbb` validé. Compatibilité : un `**` non fermé met toujours en gras jusqu'au bout ; `*`, `~~`, `==` entourés d'espaces ou non fermés (`5 * 3`, `a == b`) restent du texte.
- **Dessin** (`js/diapo.js`) : la coupe en lignes travaille sur des morceaux stylés (largeur mesurée avec la bonne graisse et l'italique) ; un `tspan` par mise en forme ; stabilo = bande fluo aux bords irréguliers posée derrière les mots (elle suit les mots en texte centré, justifié, sur plusieurs lignes) ; barré = trait de la couleur du mot. Ce sont des formes SVG : même rendu à l'écran, en PDF, PNG et SVG.
- **Saisie directe** : barre de mise en forme au-dessus du texte (gras, italique, barré, couleur, stabilo, effacer), sur la sélection ou, sans sélection, sur tout le texte ; raccourcis Ctrl+B, Ctrl+I, Ctrl+Maj+X, Ctrl+Maj+H. La zone montre la mise en forme ; elle est relue sur le rendu (styles posés par le navigateur) et réécrite en marques. La barre survit au redessin de la diapositive à chaque frappe ; le stabilo et le barré dessinés sont masqués pendant la saisie.
- **Panneau** : zone « Mise en forme » (gras, italique, barré, couleur, stabilo) qui entoure de ses marques le passage sélectionné du dernier champ utilisé (ou tout le champ) ; aide de la syntaxe ; le plan montre les textes sans marques.
- **Exports** : Marianne italique et gras italique converties de WOFF2 en TrueType (fontTools, `libs/dsfr-v1.15.4/fonts-ttf/`) et incorporées dans le PDF ; polices italiques ajoutées aux exports SVG et PNG. Contrôlé : les quatre polices Marianne présentes dans le PDF, rendu fidèle.
- **Essais** : défaut trouvé au premier essai : la barre disparaissait au premier redessin (seule la zone de saisie était gardée) ; le raccourci du stabilo visait l'ancienne sélection mémorisée au lieu de la sélection en cours. Après la première publication, la CI a signalé l'export Visio sans connexion : le figeage des styles (`figerStyles`, `js/export.js`) lisait une variable hors de portée ; l'erreur faisait aussi passer l'export PDF en repli « image ». Corrigé, et l'italique est désormais gardé par l'aplatissement des textes multi-lignes (`aplatirTextes`) : PDF vectoriel, texte sélectionnable, italique incorporé (10 connexions Visio retrouvées sur la page de départ).
- **Document de présentation** (`presentation-fusain.fusain.json`, 79 → 83 pages, format 4) :
  - nouvelle diapositive « Mise en forme du texte » avant l'aide-mémoire : couleurs, stabilos, raccourcis, et tableau « écrire dans le panneau → résultat » ;
  - quelques mots mis en valeur dans les diapositives existantes (Philosophie, Chiffres clés, Formats d'export) ;
  - routage Comware de la 0.34.0, produit par le moteur à partir de `comware-routes.cfg` et `comware-alias.txt` : vue d'ensemble, VRF_PROD (alias, descriptions, secours en pointillé, préférence), table globale (route par défaut, NULL0) ; les 16 alias sont gardés dans le document ;
  - test ajouté : le document de démonstration doit être accepté par `lireJson`. Un sous-titre de plus de 200 caractères le faisait refuser, et l'application ouvrait alors en silence un document vide.
- **Recette** : 3 tests de logique (lecture, imbrication, cas laissés en texte, échappements, écriture et aller-retour, couleurs refusées, code de diapositive inchangé) ; scénario « Texte libre » ajouté à `tests/recette.mjs` (italique par la barre, stabilo rose par le menu) ; décomptes de pages de la recette passés de 27 à 28. Essai Playwright dans Chrome : saisie directe, réouverture sans modification du code, panneau sur une partie du titre, export PDF.

## 0.34.0 — 28 novembre 2026 — schéma de routage d'un commutateur Comware, alias des sous-réseaux

- **Demande** : générer un schéma de routage réseau d'après les informations brutes d'un commutateur Comware (`ip route-static vpn-instance … description via …`), et pouvoir donner un alias aux sous-réseaux routés.
- **Nouvelle boîte « Routage d'un commutateur Comware »** (rubrique Réseaux informatiques de « Ajouter une page ») : configuration collée ou chargée (.txt, .cfg, .conf, .log), nom du commutateur repris de `sysname`, zone d'alias, aperçu des cinq premières routes, bilan (routes, tables, prochains sauts, sous-réseaux, alias utilisés, doublons, lignes refusées, alias sans route).
- **Lecture** (`js/routage.js`, logique pure) : `ip route-static [vpn-instance V] réseau masque` (masque pointé ou en longueur), puis `vpn-instance` du prochain saut, interface (`Vlan-interface10`, `NULL0`…), prochain saut, `preference`, `tag`, `permanent`, `track`, `bfd`, `description` (reste de la ligne). Masque non contigu : ligne refusée ; bits d'hôte : adresse corrigée et signalée ; doublons écartés ; `ipv6 route-static` et `undo` comptés et ignorés.
- **Schéma** : le commutateur, ses prochains sauts (icône de pare-feu pour un nom en FW-…, sinon routeur ; alias puis adresse), puis les sous-réseaux routés (alias puis CIDR ; route par défaut en icône Internet), un cadre par VRF et un pour la table globale. Description de la route sur le trait (case à cocher), « préférence N » si elle est donnée ; un sous-réseau routé par deux prochains sauts n'a qu'un nœud, la route de secours est en pointillé. Pages : vue d'ensemble (de haut en bas, VRF côte à côte, décompte des sous-réseaux sous chaque prochain saut), puis une page par VRF, coupée par prochain saut au-delà de 60 sous-réseaux ; ou une page par VRF seulement, ou tout sur une page.
- **Alias** : `adresse = nom` (ou `;`, tabulation), adresse d'un prochain saut ou d'un sous-réseau (`10.10.20.0/23` ou `10.10.20.0 255.255.254.0`, normalisés). Ils sont **enregistrés avec le document** et repris à l'ouverture suivante de la boîte. Format de fichier 4 : champ facultatif `alias` ([[adresse, nom]], 20 000 au plus, adresse IPv4 ou CIDR normalisé, unique ; nom d'une ligne) ; un fichier de format 1 à 3 reste lisible. Fonctions d'adresses dans `js/adresses.js` (sans dépendance, lu aussi par `fichier.js`). Schéma JSON et cahier des charges à jour.
- **Exemples** : `comware-routes.cfg` (les routes fictives de la demande, plus `sysname`, lignes parasites, masque en longueur, route de secours, `NULL0`, IPv6) et `comware-alias.txt`, proposés dans « À propos ». Guide : section 7 bis de `GUIDE_IMC.md`.
- **Essais** : la vue d'ensemble de gauche à droite empilait les VRF en une colonne illisible en paysage ; avec un nœud de renvoi par prochain saut, elle doublait de hauteur. Retenu : de haut en bas, décompte dans le libellé du prochain saut, renvoi seulement quand une VRF a plusieurs pages.
- **Recette** : 5 tests de logique (exemple de la demande : 14 routes, 1 doublon, 5 VRF et la table globale, masques /0 à /28 ; syntaxes ; alias ; pages, secours, découpe ; noms piégés et format 4) ; scénario d'interface ajouté à `tests/recette.mjs` (bilan, sysname, 7 pages, rendu, alias repris) et rejoué par Playwright dans Chrome ; le test des jeux d'exemple de « À propos », en échec depuis longtemps (il en attendait 8), compte désormais par dossier (3 cartes, 15 réseaux).

## 0.33.0 — 24 novembre 2026 — réseau importé sans schéma, liaisons de bout en bout fusionnées

- **Demande** : dans les imports CSV de représentation réseau, pouvoir importer les liaisons et les équipements sans dessiner l'ensemble des schémas, puis choisir soi-même les liaisons de bout en bout à afficher ; les liaisons qui passent par un même nœud doivent être fusionnées.
- **Réseau seulement** : les trois boîtes d'import (« Importer un réseau » IMC / LLDP, « Commutateur et périphériques », « Data center ») ont un choix « À créer » : « Les schémas (pages) et le réseau » (comme avant) ou « Le réseau seulement : équipements et liaisons, sans schéma ». Dans ce cas, seuls les réglages qui comptent pour le réseau enregistré restent (icônes, abréviation des interfaces), le bilan donne le nombre d'équipements et de liaisons, et le bouton devient « Importer le réseau » : aucune page n'est créée, la topologie est enregistrée avec le document (annulable), puis la fenêtre « Bout en bout » s'ouvre aussitôt. `ajouterPages` accepte une liste vide (réseau seul, la page courante ne change pas).
- **Fusion des liaisons** (`groupesBoutEnBout`) : les liaisons qui passent par un même équipement (de proche en proche : une liaison qui en rejoint deux les réunit) sont dessinées sur un même schéma ; chaque équipement et chaque tronçon commun n'y figurent qu'une fois (le tronçon commun garde la couleur de la première liaison qui l'emprunte, son nom et ses VLAN sont écrits). Les liaisons sans équipement commun vont chacune sur sa page. Avant, toutes les liaisons allaient sur une seule page et un tronçon commun était doublé (un trait par liaison).
- **Fenêtre « Bout en bout »** : annonce la fusion (« 2 schémas, une page chacun : liaisons 1, 3 et 4 fusionnées ; liaison 2 ») ; bouton « Créer la page (3 liaisons fusionnées) » ou « Créer 2 pages (4 liaisons) ».
- **Démonstration** : la page « Bout en bout : deux liaisons à travers le data center » est refaite (11 tronçons au lieu de 13).
- **Recette** : test de logique (tronçons communs fusionnés, groupes de liaisons, liaison sans chemin seule, fusion de proche en proche, équipement commun sans tronçon commun) ; 86/86.

## 0.32.1 — 19 novembre 2026 — bout en bout sur tout le réseau importé

- **Retour** : la recherche de liaison ne portait que sur les équipements dessinés sur les pages, pas sur l'ensemble des équipements déclarés ; pénalisant quand les vues sont éclatées sur plusieurs pages (ou qu'une partie n'a pas de page). Liaison introuvable entre SRV-MAIL-N15-06 et SRV-PAIE-01.
- **Réseau enregistré avec le document** : chaque import réseau (« Importer un réseau » IMC / LLDP, « Commutateur et périphériques », « Data center ») enregistre la topologie lue dans le fichier : tous les équipements (y compris les terminaux résumés « 12 serveurs » ou renvoyés à une page de détail) et toutes les liaisons, avec ports et VLAN. Un nouvel import du même fichier remplace la précédente. Annulable comme l'import.
- **Bout en bout** : la recherche porte sur les réseaux enregistrés et sur les pages réseau (une page ajoutée ou modifiée à la main compte aussi). La fenêtre indique la provenance (« 2 fichiers importés, tous leurs équipements, avec ou sans page ; 71 pages réseau »).
- **Pas de chemin** : la raison est donnée : « SRV-MAIL-N15-06 (datacenter.csv) et SRV-PAIE-01 (commutateur-48-serveurs.csv) sont dans deux réseaux qu'aucun lien ne relie ». C'était le cas signalé : SRV-PAIE-01 est dans l'exemple de la salle serveurs, sans lien avec le data center.
- **Chemin par un équipement terminal** (seul chemin possible, par exemple un même nom dans deux fichiers) : accepté, mais signalé dans la fenêtre (« Attention : … passe par SRV R&D | essais, qui n'est ni un commutateur, ni un routeur, ni un pare-feu (même nom dans deux réseaux ?) »).
- **Pas de filtrage VLAN** : le chemin suit tous les liens, quels que soient leurs VLAN (les VLAN sont seulement écrits sur chaque tronçon).
- **Format de fichier 3** : champ facultatif `reseaux` ([{ nom, equipements: [[nom, icône, passage]], liaisons: [[rang, rang, ports, VLAN]] }]), validé élément par élément (icône `jeu:nom`, rangs dans les bornes, 50 réseaux, 60 000 équipements, 120 000 liaisons au plus). Un fichier de format 1 ou 2 reste lisible. Cahier des charges et schéma JSON à jour (le schéma limitait encore à 100 pages).
- **Exemple** `datacenter.csv` : « SRV R&D | essais » devient « SRV R&D | essais DC-SUD » : ce nom figurait aussi dans `commutateur-48-serveurs.csv` et reliait artificiellement les deux réseaux.
- **Démonstration** : topologie complète du data center à trois niveaux enregistrée dans le document (1 278 équipements), page du format de fichier en version 3.
- **Recette** : test de logique (topologie du module commutateur et de l'import IMC, une seule page gardée et tout le réseau joignable, raison sans chemin, homonyme signalé, aucune page, fichier format 3 relu à l'identique, refus des icônes, rangs, champs et passages invalides) ; scénario rejoué dans l'application (import Data center de datacenter.csv puis Commutateur de commutateur-48-serveurs.csv, Bout en bout).

## 0.32.0 — 19 novembre 2026 — liaison de bout en bout

- **Demande** : depuis la barre principale, mettre en évidence une liaison de bout en bout entre deux équipements choisis des pages issues des modèles réseau : la chaîne de liaisons en traits animés, couleur au choix, sur une nouvelle page ; une ou plusieurs liaisons.
- **Bouton « Bout en bout »** dans la barre d'outils (après « Modèles ») : fenêtre « Liaison de bout en bout ». Pour chaque liaison : deux équipements (saisie semi-automatique sur la liste des équipements des pages réseau), une couleur (rouge, Bleu France, vert, orange, violet, turquoise, jaune doré, gris anthracite), un trait (animé lent, animé rapide, fixe). Le chemin s'affiche aussitôt sous la liaison (« 7 tronçons : A → … → B »), ou ce qui manque (équipement inconnu, aucun chemin). « Ajouter une liaison » en place plusieurs sur la même page ; case « Écrire les VLAN propagés sur chaque tronçon » si les pages en portent.
- **Relecture du réseau** (`grapheReseau`) : les pages du document qui portent des icônes sont relues : un équipement par nom (première ligne, ou titre du cadre d'un commutateur encadré), une liaison par trait ; nœuds VLAN et nœuds « Liaison A ↔ B » repliés sur la liaison qu'ils portent ; renvois « → page » et traits invisibles ignorés ; nom du lien pris sur le trait ou sous le périphérique. Les pages « Bout en bout » ne sont pas relues. 1 278 équipements et 61 pages relus en 30 ms.
- **Chemin** (`cheminReseau`) : le plus court en nombre de liens ; il ne traverse que des commutateurs, routeurs et pare-feu (un serveur relié à deux commutateurs n'est pas un passage), sauf s'il n'y a pas d'autre chemin (signalé).
- **Page** (`pageBoutEnBout`) « Bout en bout : A ↔ B ; C ↔ D », après la page courante : équipements de gauche à droite avec leurs icônes, chaque tronçon en trait de la couleur de sa liaison (épaisseur 3,5 px, pointillé qui défile), nom du lien dans le sens du chemin (« BAGG1 – BAGG101 »), VLAN ; un tronçon commun à deux liaisons est doublé (un trait par liaison, le nom écrit une fois). Logigramme ordinaire : tout reste modifiable (couleur, animation dans le panneau du lien).
- **Démonstration** : une page « Bout en bout : deux liaisons à travers le data center » (79 pages).
- **Guide utilisateur** : modules « Commutateur et périphériques » et « Data center », liaison de bout en bout.
- **Recette** : test de logique (relecture du data center à trois niveaux, liaison entre cœurs, chemin, page à deux liaisons, couleurs et animations, tronçon commun doublé, ports dans le sens du chemin, sans VLAN, page de bout en bout non relue, serveur à deux attaches non traversé, relecture à l'identique) ; fenêtre pilotée dans l'application avec Playwright (61 pages chargées, deux liaisons, page créée en 2e position, A3).

## 0.31.1 — 19 novembre 2026 — 365 pages par document, data center à trois niveaux

- **Limite de pages** : 365 pages par document au lieu de 100 (ajout, import, ouverture d'un fichier) : un data center entier tient dans un document. Mesure dans Chrome : un document de 365 pages s'ouvre en 2,2 s et se relit en 20 ms (941 Kio), autant qu'un document de 100 pages ; une 366e page est refusée. Le test de charge (`tests/charge.mjs`) mesure désormais 365 pages.
- **Trois niveaux de commutateurs en cascade** (cœur → distribution → accès) dans le module Data center :
  - **niveaux** : chaque commutateur reçoit sa distance au centre du réseau de commutateurs (0 les cœurs, 1 la distribution, 2 l'accès) ;
  - **parent d'un lien décrit des deux côtés** : le commutateur le plus proche du centre (auparavant : celui qui a le plus de commutateurs voisins ; un commutateur de distribution, avec 6 commutateurs d'accès, passait devant son cœur) ;
  - **cœurs** : une liaison entre pairs ne relie que deux commutateurs de même niveau ; un commutateur de distribution n'est plus pris pour un cœur (il donnait une « vue d'ensemble » par commutateur de distribution) ;
  - **rangées par commutateur amont** sur les vues d'ensemble : chaque commutateur de distribution range ses commutateurs d'accès (auparavant, tous ceux du site s'enchaînaient et décalaient les commutateurs de distribution en escalier) ; au-delà de 12 en tout, environ 12 colonnes sur la page ;
  - **ordre des pages** : celui de l'arbre (un cœur, son premier commutateur de distribution, les commutateurs d'accès de celui-ci, le suivant…, puis l'autre cœur), au lieu de l'ordre d'apparition dans le fichier.
- **Exemple** `datacenter-cascade.csv` : deux sites, 2 cœurs, 8 commutateurs de distribution, 48 commutateurs d'accès, 1 220 serveurs, VLAN, liens décrits des deux côtés → 61 pages, aucune alerte.
- **Démonstration** : une page « Data center : trois niveaux de commutateurs » (78 pages).
- **Recette** : test de logique (niveaux, 57 fusions, ordre des pages, page des cœurs, vue d'un site : 29 commutateurs et rangées par groupe, page d'un commutateur de distribution, relecture à l'identique) ; rendu Chrome (cœurs, site, distribution, accès).

## 0.31.0 — 19 novembre 2026 — module « Data center » : vue globale, tous les commutateurs, VLAN

- **Demande** : un module qui présente une vue globale du data center sur une ou plusieurs pages, puis produit automatiquement les vues de tous les commutateurs (une ou plusieurs pages chacun) ; en option, les VLAN propagés sur chaque lien, avec l'icône VLAN et la liste de la 4e colonne.
- **Module** (tuile « Data center : vue globale et tous les commutateurs, VLAN (CSV à 3 ou 4 colonnes)… » des modèles réseau) : même lecture que « Commutateur et périphériques », réglée pour un data center entier : une page par commutateur, vue d'ensemble en tête, cœurs rappelés, 40 périphériques au plus par page, 40 commutateurs au plus par page de vue d'ensemble, interfaces abrégées, tri sur le lien.
- **4e colonne VLAN** (facultative, aussi dans « Commutateur et périphériques ») : listes et plages (« 10,20,100-110 », « 1 to 4094 »), reconnue avec ou sans intitulé ; aperçu en 4 colonnes ; lignes illisibles signalées. Case « Indiquer sur chaque lien les VLAN propagés » cochée d'office quand le fichier en porte.
- **Nœud VLAN** : Mermaid ne pose pas d'icône sur un trait ; un nœud « VLAN 1, 10, 20, 100-120 » (icône VLAN du jeu choisi) est placé au milieu de chaque lien qui en porte ; les rangées se posent sous le périphérique, par son nœud VLAN. Liaison entre cœurs : VLAN écrits avec elle (« ↔ CŒUR-DC-SUD : BAGG1 · VLAN … »).
- **Vue d'ensemble sur plusieurs pages** (« Vue d'ensemble : commutateurs au plus par page ») : au-delà, une page des cœurs (liaison entre sites, total de commutateurs et de périphériques de chaque site), puis une page par site, en tranches si besoin (« (1/2) : commutateurs 1 à 39 sur 60 »), le cœur repris en haut de chacune ; sans site, tranches de commutateurs avec leurs commutateurs amont.
- **Liaison entre les deux cœurs visible** (retour : son nom n'apparaissait pas sur la vue globale) : elle était seulement écrite sous le premier cœur ; elle devient un nœud « Liaison CŒUR-DC-NORD ↔ CŒUR-DC-SUD », nom du lien, VLAN (icône VLAN si l'option est cochée), placé sous les deux cœurs et relié à chacun par un trait (un trait direct mettait un cœur sous l'autre). Sur la page des cœurs, ceux-ci ne flottent plus seuls (l'aide au débogage les signalait). Sur la page d'un site, sans l'autre cœur, la liaison reste écrite sous le cœur.
- **Les deux ports d'un lien entre commutateurs** (retour : seul le nom d'un agrégat apparaissait, celui du parent, écrit sous le fils) : quand un lien entre deux commutateurs est décrit des deux côtés (« CŒUR;BAGG101;SW-B01 » et « SW-B01;BAGG1;CŒUR », comme dans un export où chaque commutateur liste ses voisins), les deux lignes ne forment plus qu'un trait, côté parent (le commutateur qui a le plus de commutateurs voisins), avec les deux ports : « BAGG101 – BAGG1 » (parent – fils), VLAN réunis. Auparavant, la ligne côté fils créait un second trait en sens inverse. Plusieurs liens entre les deux mêmes commutateurs sont appariés dans l'ordre du fichier ; une ligne sans retour garde son seul port. Le bilan de la fenêtre indique le nombre de liens fusionnés. Exemples `datacenter.csv`, `datacenter-vlans.csv` et `plusieurs-commutateurs.csv` complétés des lignes côté fils (49, 73 et 2).
- **Format des pages** : les nœuds VLAN comptent dans le choix A4 / A3.
- **Exemple** `datacenter-vlans.csv` : deux sites, 72 commutateurs de baie, 1 457 serveurs, VLAN sur chaque lien → 77 pages, aucune alerte.
- **Démonstration** : trois pages ajoutées (77 pages) : les cœurs, la vue globale d'un site, un commutateur et ses VLAN.
- **Recette** : test de logique (4e colonne, 77 pages, page des cœurs, 36 nœuds VLAN sur la vue d'un site, trunk ESX et VLAN d'accès, sans l'option, fichier à 3 colonnes, vue d'ensemble d'une seule page, colonne 4 illisible, relecture à l'identique) ; fenêtre du module pilotée dans Chrome (aperçu 4 colonnes, case VLAN cochée, 77 pages, A4 / A3) ; rendu Chrome des pages.

## 0.30.5 — 19 novembre 2026 — import IMC / LLDP : disposition, ordre, nom du lien, découpage intelligent

- **Demande** : reprendre dans l'import de liens IMC / LLDP les principes de disposition et de découpage sur plusieurs pages de l'import « Commutateur et périphériques ».
- **Constat** : un export de deux data centers (1 444 liens) donnait une page par site de plus de 700 équipements ; Mermaid n'en dessine que 500 liaisons, les textes des liens étaient retirés.
- **Ajouts** (fenêtre d'import réseau ; sans ces réglages, le résultat d'avant est inchangé) :
  - **Disposition** des équipements rattachés à un seul autre (serveurs, bornes, commutateurs d'accès…) : automatique (en rangées au-delà de 12), dessous en rangées ou sur une seule rangée, à droite sur une seule colonne ou en plusieurs colonnes ; une petite chaîne (un commutateur et son renvoi) se range comme un seul équipement.
  - **Ordre** de ces équipements : ordre du fichier, interface (ordre naturel), nom.
  - **Nom du lien** : sur le trait, sous l'équipement rattaché (par défaut), ou pas écrit.
  - **Équipements au plus par page** (60 par défaut ; sans limite, 30 à 150) : au-delà, découpage intelligent : les équipements rattachés aux appareils les plus chargés partent sur des pages de détail (« Réseau : DC Nord — SW-NORD-B01 » : l'appareil, ses voisins amont, ses équipements, par tranches si besoin) ; sur la page d'origine, un renvoi en pointillé les remplace (« 29 équipements → page « SW-NORD-B01 » »). La structure (cœurs, commutateurs, salles) reste sur la page du site.
- **Exemple** `imc-datacenters.csv` : deux sites, salles 1 et 2, 50 commutateurs, 1 395 serveurs et NAS, quelques liens en panne → 51 pages, aucune alerte, 60 équipements au plus par page.
- **Démonstration** : deux pages ajoutées (74 pages) : page du site DC Nord, page de détail d'un commutateur.
- **Recette** : test de logique sur `imc-datacenters.csv` (sans limite : alerte des 500 liaisons ; avec : 51 pages ≤ 60 équipements, renvois, lien sous le commutateur, cœur au-dessus du commutateur, rangées, ordre naturel des interfaces, tranches à 20, relecture à l'identique) ; petits exports inchangés ; rangerModele (colonnes, tri, sans nom de lien) ; fenêtre d'import pilotée dans Chrome (51 pages, A4 / A3) ; rendu Chrome des pages.

## 0.30.4 — 19 novembre 2026 — commutateur : deux data centers jumeaux (vue d'ensemble par site, cœurs amont)

- **Demande** : représenter deux data centers en haute disponibilité, sur deux sites : un cœur par site, des dizaines de commutateurs et des centaines de serveurs sous chaque cœur.
- **Exemple** `datacenter.csv` : un cœur par site (`CŒUR-DC-NORD`, `CŒUR-DC-SUD`) relié à l'autre par agrégat, 24 commutateurs de baie par cœur, 1 412 serveurs (hyperviseurs ESX, serveurs, NAS ; agrégats et liens 10 Gbit/s), quatre noms piégés ; 1 461 lignes, 51 pages, aucune alerte.
- **Vue d'ensemble** (pages par commutateur, plusieurs commutateurs ; case cochée par défaut) : première page avec les commutateurs seuls, leurs liaisons et le nombre de périphériques de chacun.
  - **Un cadre par site** : un cœur et les commutateurs qui ne dépendent que de lui ; baies en rangées dans chaque cadre (sans cadres, les baies des deux sites se mêlaient).
  - Deux cœurs reliés entre eux restent côte à côte (un trait les mettait l'un sous l'autre, et les liaisons du premier contournaient le second) : leur liaison est écrite sous le premier (« ↔ CŒUR-DC-SUD : BAGG1 »).
- **Cœurs amont** (case cochée par défaut) : la page d'un commutateur rappelle au-dessus de lui le ou les commutateurs dont il dépend, avec leur lien.
- **Page d'un cœur** : ses commutateurs de baie sont rangés comme des périphériques (24 baies sur une seule rangée, sinon) ; l'autre cœur reste à part.
- **Nom du lien sous l'équipement** : aussi quand tous les liens qui lui arrivent portent le même nom ; sinon sur les traits. Un commutateur encadré garde sous son icône le nom du lien qui le relie (BAGG1), son nom étant le titre du cadre (défaut de la 0.30.3 corrigé avant publication).
- **Catégories d'après le nom** : « œ » et accents ignorés (« CŒUR-DC-NORD » reconnu comme cœur, commutateur de niveau 3) ; hyperviseurs et nœuds (ESX, Proxmox, KVM, Hyper-V, Nutanix, K8S, BDD, SQL) reconnus comme serveurs ; NAS, SAN comme stockage.
- **Démonstration** : trois pages ajoutées (72 pages) : vue d'ensemble des deux sites, page du cœur Nord, page d'une baie.
- **Recette** : test de logique sur `datacenter.csv` (51 pages, 50 commutateurs sur la vue d'ensemble, un cadre par site, liaison entre cœurs écrite, 48 agrégats, rangées, page du cœur, cœur au-dessus de la baie, catégories, sans cadres / sans vue d'ensemble ni cœur, relecture à l'identique) ; test du nom de lien d'un commutateur encadré ; rendu Chrome des pages.

## 0.30.3 — 18 novembre 2026 — commutateur : découpage dans la liste « Pages », colonnes à droite, nom du lien lisible

- **Constat** : le découpage d'un commutateur trop chargé existait (0.30.2), mais dans une rubrique à part, plus bas : à côté de « Une page par commutateur », on ne le voyait pas.
- **Correction** : la liste « Pages » propose « Une page par commutateur, sur plusieurs pages s'il a trop de périphériques » ; la liste « Périphériques au plus par page » (8 à 48, 24 par défaut) apparaît juste à côté. La case « Séparer les agrégats et les liens simples » reste dessous ; une phrase résume le découpage choisi.
- **Disposition** « À droite du commutateur, en plusieurs colonnes » : même empilement par liens invisibles que les rangées, en LR (48 serveurs → 7 colonnes de 7) ; l'ancienne devient « À droite du commutateur, sur une seule colonne ».
- **Nom du lien** (liste « Nom du lien ») : sur le trait, **sous le nom du périphérique** (par défaut dans la fenêtre d'import : plus aucun texte sur les traits), ou pas écrit. Un périphérique relié plusieurs fois sur la même page garde ses noms de lien sur les traits.
- **Lisibilité des noms de lien sur les traits** (tous les schémas) : le fond blanc des étiquettes est opaque (Mermaid : opacité 0,5, les traits passant dessous barraient le texte).
- **Doublon retiré** : un commutateur encadré avec ses périphériques (page unique) n'a plus son nom répété sous son icône ; le titre du cadre suffit.
- **Démonstration** : 8 pages ajoutées dans la partie Réseaux, après « Interconnexion de sites » (69 pages), produites par le code de l'import (`bun outils/demo-commutateurs.mjs`, à relancer après une évolution du module) : diapositive de présentation du module ; commutateur et 5 serveurs (nom du lien sur le trait) ; plusieurs commutateurs sur une page, encadrés, interfaces abrégées ; 48 serveurs en rangées triés sur le lien ; 48 serveurs à droite en colonnes, pictogrammes, triés sur le nom ; découpage agrégats / liens simples à 24 par page (3 pages). Sommaire, panorama et diapositive « Partie 5 — Réseaux » citent le module. Nouvel exemple `plusieurs-commutateurs.csv`.
- **Recette** : fenêtre d'import pilotée dans Chrome (choix, nombre par page, 3 pages reçues) ; pages de démonstration rendues dans Chrome ; test de logique (nom du lien sous le serveur, aucun texte sur les traits, relecture à l'identique) ; test de logique (LR, 41 liens invisibles) et rendu Chrome des colonnes.

## 0.30.2 — 18 novembre 2026 — commutateur : répartition sur plusieurs pages et tri

- **Demande** : pouvoir répartir un commutateur très chargé sur plusieurs pages, par nombre de périphériques et par type de lien ; trier les périphériques sur le nom des liens ou des serveurs (un fichier exporté arrive souvent trié alphabétiquement sur le lien : G1/0/10 avant G1/0/2).
- **Ajout** (fenêtre d'import, rubrique « Répartir sur plusieurs pages », deux cases cumulables) :
  - « Séparer les agrégats et les liens simples » : une page pour les agrégats (traits épais), une pour les liens simples ;
  - « Limiter le nombre de périphériques par page » (8 à 48, 24 par défaut) : tranches dans l'ordre du fichier, titre « (1/2) : périphériques 1 à 24 sur 48 ».
  - Le commutateur est repris en haut de chaque page ; les rangées s'appliquent dans chaque page ; format A3 seulement pour les pages chargées. Un découpage donne toujours des pages par commutateur.
- **Tri des périphériques** (liste « Ordre des périphériques ») : ordre du fichier, nom du lien croissant ou décroissant, agrégats d'abord, nom du serveur croissant ou décroissant. Tri naturel (G1/0/2 avant G1/0/10, Bridge-Aggregation9 avant Bridge-Aggregation10), sans tenir compte de la casse ; à égalité, ordre du fichier. Rangées et découpage en pages suivent l'ordre choisi.
- **Recette** : test de tri (six ordres, fichier non modifié, effet sur le découpage) ; test de logique sur le fichier à 48 serveurs (24 + 24 ; 12 agrégats + 36 liens simples ; les deux : 12 + 16 + 16 + 4 ; relecture à l'identique) ; fenêtre d'import pilotée dans Chrome (3 pages reçues, A4 / A3 / A4).

## 0.30.1 — 18 novembre 2026 — commutateur : périphériques en rangées

- **Constat** : avec le fichier d'essai `commutateur-48-serveurs.csv` (48 serveurs, 12 agrégats, 36 liens gigabit, quatre noms piégés), les 48 serveurs formaient une seule rangée ou une seule colonne : schéma illisible, même en A3.
- **Essais** (rendu Chrome) : liens plus longs par rangée (sans effet, Mermaid aligne tout), cadres par rangée (posés côte à côte), liens invisibles d'un périphérique vers celui de la rangée du dessous (retenu).
- **Correction** : au-delà de 12 périphériques propres à un commutateur, ils sont répartis en rangées sous lui, environ √n colonnes (48 → 7 colonnes, 7 rangées) ; chaque rangée garde l'ordre du fichier, Mermaid ajustant l'ordre de gauche à droite pour limiter les croisements. Disposition au choix : automatique, en rangées, sur une seule rangée, ou à droite en colonne.
- **Recette** : test de logique sur le fichier à 48 serveurs (7 colonnes, 41 liens invisibles, 12 traits épais, 36 pleins, relecture à l'identique) ; rendu Chrome.

## 0.30.0 — 18 novembre 2026 — commutateur et périphériques, noms affichés tels quels

- **Besoin** : dessiner un commutateur et ses périphériques à partir d'un simple fichier à trois colonnes (commutateur, lien, périphérique), dont les noms peuvent contenir des caractères de la syntaxe de Mermaid.
- **Import** : « Commutateur et périphériques (CSV à 3 colonnes)… » dans la rubrique Réseaux informatiques (`reseau.js` : `lireCommutateurs`, `produirePagesCommutateurs` ; boîte dans `import-reseau.js`). CSV, texte tabulé ou .xlsx ; ligne d'intitulés reconnue d'elle-même et corrigeable ; aperçu des premières lignes ; doublons et lignes incomplètes écartés. Une page pour l'ensemble (un cadre par commutateur) ou une page par commutateur ; périphériques sous le commutateur ou à sa droite (automatique au-delà de 10) ; nom du lien sur le trait, interfaces abrégées au choix ; agrégats (Bridge-Aggregation, Port-channel…) en trait épais ; icône devinée d'après le nom. Les pages sont des logigrammes ordinaires.
- **Mesure** : 30 noms piégés (guillemets, accent grave, crochets, barres, `#…;`, `&…;`, chevrons, `<script>`, `-->`, `%%`, `end`, `:::`, `@{`, Markdown…) rendus dans Chrome comme commutateur, lien et périphérique. Avant correction : chevrons et ce qu'ils entourent effacés, `&amp;` affiché `&`, `*gras*` mis en forme.
- **Défaut général corrigé** : avec les libellés en texte SVG (`htmlLabels: false`), Mermaid 12 n'interprète que `#lt;`, `#gt;` et `#amp;` ; les autres entités restaient affichées en clair. Un guillemet saisi dans n'importe quel libellé (écrit `#quot;`) s'affichait donc `&quot;`, un accent grave `&#96;`, une barre de lien `&#124;`. Le rendu décode désormais les entités restées dans les textes du SVG (`rendu.js`, `decoderEntites`).
- **Noms importés** : `protegerTexte` écrit `&`, `<`, `>`, `#` devant une entité, `*` et `_` de mise en forme en entités numériques, que Mermaid laisse et que le rendu décode : les 30 noms s'affichent exactement.
- **Recette** : tests de logique (exemple `Documentation/exemples-reseau/commutateur-serveurs.csv` : 1 commutateur, 5 serveurs, 3 agrégats, 2 liens gigabit ; noms piégés relus à l'identique) ; rendu Chrome des 30 noms piégés en page unique et en 30 pages.

## 0.29.0 — 16 novembre 2026 — placer les éléments à la souris

- **Constat** : la disposition se réglait par des paramètres abstraits (côtés de chaque liaison dans des listes pour les réseaux ; pour le logigramme, seulement le sens de lecture et le groupe).
- **Geste** : on glisse une étape, un service ou un groupe sur un autre élément. Une croix de zones entoure la cible (à gauche, au-dessus, en dessous, à droite ; au centre d'un groupe : « ranger dans »), la zone visée s'allume et un libellé dit ce qui sera fait. Lâché dans le vide de la feuille, l'élément sort de son groupe ; Échap annule ; une seule étape d'annulation. Placé à côté d'un élément, il rejoint son groupe. La poignée « + » garde son rôle (relier).
- **Architecture / réseaux** : le geste fixe les côtés de la liaison entre les deux services (créée s'il n'y en a pas), en gardant son libellé et ses flèches.
- **Logigramme** : selon le sens de lecture, « après » ou « avant » s'écrit par un lien invisible `~~~` ; « à côté », dans le même rang, par les mêmes prédécesseurs (liens invisibles écrits juste avant ou après le lien vers la cible) et l'ordre d'écriture. Les anciens liens invisibles de l'élément sont remplacés ; les liens visibles ne sont jamais touchés. Pas de placement pour le flux d'agents.
- **Clavier** : bloc « Placer » dans le panneau (élément de référence + quatre boutons flèches), même traduction.
- **Recette** : tests de logique (côtés, création de liaison, groupes, liens invisibles, même rang, sortie de groupe) ; dans Chrome, les quatre côtés vérifiés sur la position réelle rendue, pour un réseau et un logigramme.

## 0.28.2 — 16 novembre 2026 — retrait des pastilles

- Les pastilles posées sur chaque élément du diagramme d'Ishikawa (0.28.1) sont retirées : le mécanisme n'est pas généralisé. Restent le repérage par catégorie, les zones de clic sur les flèches et les libellés, la poignée « + » à gauche du texte et la mise en couleur de l'élément sélectionné.

## 0.28.1 — 16 novembre 2026 — Ishikawa : pastilles et sélection fiable

- **Constat** : une cause qui a des sous-causes était repérée par sa flèche, longue et presque vide ; un clic au milieu ne la sélectionnait pas, et la poignée « + » se plaçait loin du texte. Deux causes de même texte dans deux catégories pouvaient être confondues.
- **Repérage** : les causes sont retrouvées parmi celles de leur catégorie seulement ; zones de clic ajoutées sur chaque flèche et sous chaque libellé (le clic entre deux mots sélectionne aussi).
- **Pastilles** : une petite poignée sur chaque élément (effet, catégories, causes) ; un clic sélectionne l'élément et place le curseur dans son champ « Texte » du panneau. Elles restent hors de l'ordre de tabulation : au clavier, les flèches et le plan donnent le même accès. La poignée « + » se place à gauche du texte sélectionné ; le texte et la flèche de l'élément choisi passent en couleur.
- **Recette** : pastilles comptées et cliquées dans la recette Chrome (11 sur le modèle) ; repérage vérifié sur le modèle, la page de démonstration et un exemple à cinq niveaux avec textes en double.

## 0.28.0 — 16 novembre 2026 — aide au débogage dans le code

- **Constat** : des logigrammes écrits à la main contenaient des écritures acceptées par Mermaid mais fautives : propriétés `id@{ … }` restées après la suppression de leur lien (Mermaid dessine alors une boîte portant l'identifiant), nœuds déclarés et reliés à rien, libellés coupés par un retour à la ligne.
- **Repères dans le mode code** (`js/controles.js`, logique pure) : les lignes orphelines sont surlignées en rouge (propriétés qui ne visent aucun lien, nœud relié à rien, guillemet jamais refermé), les énoncés découpés sur plusieurs lignes en jaune. Le numéro de ligne prend la même couleur (son infobulle donne le message) et la liste sous le code explique chaque repère et la correction à faire ; un clic sur « Ligne N » sélectionne le passage.
- **Recette** : test de logique sur un exemple neutre ; aucune fausse alerte sur les 61 pages de la démonstration ni sur les modèles ; affichage vérifié dans Chrome (bandes alignées sur les lignes, sélection au clic).

## 0.27.1 — 16 novembre 2026 — logigrammes écrits à la main

- **Constat** : un logigramme écrit à la main passait en « code seul » (plus rien de cliquable) dès qu'il contenait l'une de trois écritures admises par Mermaid : un libellé sur plusieurs lignes dans `@{ … }`, un identifiant de lien avec ses propriétés (`A e1@-.- B` puis `e1@{ animation: fast }`), ou un lien pointillé à texte fermé par `-.-` (`A -. texte -.- B`).
- **Correction** : les trois sont lues et réécrites. Le retour à la ligne d'un libellé est gardé et s'écrit `<br/>` ; l'identifiant et les propriétés d'un lien sont conservés, et « Animation » du panneau règle `animation: fast | slow` d'un lien qui en a ; un énoncé dont un guillemet reste ouvert se poursuit sur les lignes suivantes. Des propriétés qui ne visent plus aucun lien (le lien a été supprimé, la ligne `id@{ animation: … }` est restée) ne bloquent plus l'édition : la ligne est gardée telle quelle (Mermaid en dessine une boîte portant l'identifiant, qu'il suffit de retirer du code).
- **Recette** : un schéma réunissant ces écritures est relu, réécrit à l'identique au second passage, dessiné de la même façon (textes, nœuds, liens, animations) et tous ses éléments sont repérés ; un test de logique reprend ces écritures sur un exemple neutre. Robustesse : 400 essais sur 400 pour le logigramme, les couloirs, le flux d'agents et le réseau physique.

## 0.27.0 — 16 novembre 2026 — saisie directe sur les diapositives

- **Constat** : le texte d'une diapositive se modifiait dans le panneau (appliqué seulement à la sortie du champ) ou par un double-clic qui ouvrait une petite zone d'une ligne, sans la police ni la mise en page, et qui perdait les retours à la ligne.
- **Saisie sur place** : un clic sur un texte de la diapositive l'ouvre à sa place, dans sa police, sa taille, sa graisse, sa couleur et son alignement, le curseur sous le pointeur. Chaque frappe est reportée dans le code et la diapositive se redessine en direct autour (colonnes, blocs et centrage suivent). Entrée : nouvelle ligne ; Ctrl+B : gras (sauf sur un texte déjà gras) ; Tab / Maj+Tab : texte suivant ou précédent ; Échap ou un clic ailleurs : terminer. Une saisie continue ne fait qu'une étape d'annulation. Le collage n'insère que du texte brut.
- **Éléments en plusieurs morceaux** : les sous-parties d'un sommaire en colonnes se saisissent une par ligne (« ; » dans le code) ; une ligne de tableau se saisit sur toute la rangée, cellules séparées par « | ».
- **Zone de clic** : toute la boîte d'un texte est cliquable (entre deux lignes, au bout d'une ligne courte, texte vide).
- **Interligne** : sur plusieurs lignes, un texte dont l'interligne de VALOR est plus petit que la police (sous-titre de la page de titre) n'a plus ses lignes qui se chevauchent.
- **Recette** : saisie, gras, retour à la ligne, Tab, collage et annulation pilotés dans Chrome par le protocole DevTools ; chaque texte des 13 diapositives de la démonstration s'ouvre à sa place (78 textes), sans rien modifier si l'on ne tape rien.

## 0.26.0 — 16 novembre 2026 — tout le document de démonstration s'édite à la souris

- **Mesure** : sur les 61 pages du document de démonstration (0.24.0), 52 s'ouvraient dans leur éditeur visuel. Sept types n'en avaient pas : cadre Cynefin, carte de Wardley, cas d'utilisation, modélisation par événements, flux d'agents, diagramme syntaxique et PlantUML. Trois écritures étaient conservées sans être modifiables : le style des liens (`linkStyle` : couleur, épaisseur, flux animé), la couleur des relations C4 (`UpdateRelStyle`), et l'éditeur d'architecture supprimait la barre oblique des libellés (« A3/A4 » devenait « A3 A4 »).
- **Six nouveaux éditeurs visuels** (`js/diagrammes/`) :
  - `cynefin.js` : situations rangées par domaine, passages entre domaines (tirés à la poignée d'un domaine) ;
  - `wardley.js` : ancres et composants placés en glissant à la souris sur la carte (visibilité, évolution), dépendances, évolutions prévues, notes, mode de fourniture ; renommer un composant renomme ses dépendances ;
  - `usecase.js` : acteurs, cas (ellipse ou rectangle), limites de système, associations, inclusions, extensions, généralisations ;
  - `evenements.js` : frise d'étapes (écran, commande, événement, vue de lecture, automate), données, étape source ; numéros recalculés et liens `->>` suivis ; noms ramenés à des identifiants admis par Mermaid ;
  - `syntaxique.js` : règles EBNF, ABNF ou PEG, sur une ou plusieurs lignes ; renommer une règle met à jour ses emplois ;
  - `plantuml.js` : un diagramme de séquence PlantUML se modifie à la souris **sans quitter PlantUML** (participants et leur forme : base de données, file…, messages, `++`/`--`, `return`, notes sur une ou plusieurs lignes, séparateurs `== … ==`, blocs). Le panneau et le repérage sont ceux de l'éditeur de séquence ; un bouton convertit en code Mermaid. Les autres familles PlantUML gardent « Convertir pour l'édition visuelle ».
- **Flux d'agents** : l'éditeur de logigramme lit et écrit `agentflow-beta` (conteneurs `flow … end` et `global … end`, nature de chaque étape `@{ shape: task | tool | input | decision | refdoc | action }`, trois sortes de liens : enchaînement, consultation, échec).
- **Style des liens** (logigramme, couloirs, flux d'agents) : couleur du trait, épaisseur et flux animé (lent ou rapide) se règlent dans le panneau du lien ; les autres propriétés du `linkStyle` sont gardées.
- **C4** : `UpdateRelStyle` est rattaché à sa relation ; une couleur se choisit dans le panneau et suit la relation quand on l'inverse.
- **Séquence** : les participants sont cliquables sur le dessin ; supprimer l'ouverture, une branche ou la fin d'un bloc retire tout son cadre ; supprimer un participant ou un `activate` retire les activations qui lui répondent ; renommer un bloc ne change que son libellé.
- **Architecture** : la barre oblique, les parenthèses et la plupart des signes restent dans les libellés.
- **Adresse `?demo=0`** : ouvre un document neuf au lieu du document de démonstration (un brouillon personnel reste repris). Les recettes Chrome, Firefox, accessibilité et mise à jour partent de cette adresse : elles échouaient depuis la 0.24.0, qui ouvre la démonstration par défaut.
- **Cas d'utilisation** : « ::: » dans le texte d'une relation (lu par Mermaid comme une classe) est ramené à « :: » ; trouvé par la recette de robustesse sur GitHub.
- **Recette** : chaque page de la démonstration a un éditeur et se réécrit sans perte (test de logique) ; les 41 schémas comparables restent fidèles après réécriture (même textes, formes et traits), et rejoignent le corpus de `tests/fidelite.mjs` ; les sept nouveaux modèles rejoignent `tests/robustesse.mjs` (libellés hostiles et opérations aléatoires : 60 sur 60 par type, aucune exécution). Les caractères admis ont été mesurés dans Mermaid 12.3 : identifiant d'étape commençant par une lettre et pas par « title » en minuscules, pas de `[`, `(`, `{`, `>`, `\` ni `'` dans le texte d'une relation de cas d'utilisation, pas d'accent grave en tête d'un libellé.

## 0.25.0 — 14 novembre 2026 — prise en charge native de PlantUML (@startuml)

- **PlantUML (`js/plantuml.js`)** : interprétation et traduction 100 % locales (sans bibliothèque externe) des blocs `@startuml … @enduml`, `@startmindmap … @endmindmap`, `@startwbs … @endwbs` et `@startgantt … @endgantt` pour neuf familles de diagrammes (séquence, classes, états, activité, entités-relations, composants/cas d'utilisation, C4-PlantUML, carte mentale et Gantt).
- **Conversion visuelle et import `.puml`** : bouton « Convertir pour l'édition visuelle » permettant d'éditer un schéma PlantUML à la souris (annulable par `Ctrl+Z`), ouverture directe des fichiers `.puml`, `.plantuml` et `.iuml`, modèle dédié dans le catalogue, fiche dans l'index des syntaxes et diagnostic de fermeture.

## 0.24.0 — 14 novembre 2026 — mode diaporama et document de démonstration par défaut

- **Document de démonstration (`presentation-fusain.fusain.json`)** : catalogue complet de 60 pages illustrant tous les modèles de schémas de FUSAIN, avec liens colorés, liens animés, traits pleins, traits épais et pointillés. Ouvert par défaut à l'arrivée sur le site lorsqu'aucun brouillon personnel n'est enregistré.
- **Mode diaporama (`?diaporama=1`, touche `F5` ou bouton « Diaporama »)** : ouverture du document dans une nouvelle page web en plein écran, défilement clavier et lecture automatique, sélection d'une zone à la souris pour zoomer dessus, zoom au double-clic ou à la molette, et retour immédiat à la taille initiale (`Échap`, `0`, `1`, double-clic ou bouton « Taille initiale »).
- **Diagnostic (`agentflow-beta`)** : proposition de réparation automatique des flèches épaisses (`==>`) ou pointillées à texte (`-. texte .->`) vers les opérateurs de liaison pris en charge par `agentflow-beta`.

## 0.23.0 — 4 novembre 2026 — types de Mermaid 12.3

- **Inventaire** : FUSAIN couvrait 28 des 34 types de schémas de Mermaid 12.3. Il manquait les six types arrivés avec la 12.x, ainsi que les variantes dynamique et déploiement du C4.
- **Six nouveaux types, en mode code** : chacun a un modèle et son aide à la syntaxe (index des syntaxes, diagnostic des erreurs). L'édition visuelle viendra plus tard. Les types sont :
  - cas d'utilisation (`usecase`) ;
  - modélisation par événements (`eventmodeling`) ;
  - flux d'agents (`agentflow`) ;
  - diagramme syntaxique (`railroad-ebnf`, avec ses variantes ABNF et PEG) ;
  - cadre Cynefin (`cynefin`) ;
  - carte de Wardley (`wardley`).
- **C4** : l'éditeur visuel ouvre aussi `C4Dynamic` et `C4Deployment`. Les nœuds de déploiement (`Deployment_Node`, `Node`) portent leur type et leur description et s'imbriquent comme les frontières. Deux modèles sont ajoutés : « Scénario dynamique » et « Déploiement ».
- **Rendu** : la modélisation par événements écrit ses libellés en HTML incorporé, que l'assainissement retire. Seul leur texte est relevé avant l'assainissement (jamais de balise), puis réécrit en texte SVG. Le schéma reste ainsi lisible à l'écran, en image et en PDF.
- **Recette** : chaque modèle proposé a un éditeur visuel ou, pour les six types en code seul, son aide à la syntaxe. Les nœuds de déploiement C4 sont relus puis réécrits à l'identique.

## 0.22.0 — 4 novembre 2026 — audit de sécurité, revue de code, nomenclature CycloneDX 1.7

- **Audit et revue** : 32 constats, dont 31 corrigés et un documenté ; le détail est dans `AUDIT_SECURITE_FUSAIN.md`, ouvert depuis « À propos ».
- **Sécurité** :
  - le diagnostic ne bloque plus l'onglet sur une ligne piégée (une ligne mesurée à 49 s dans Chrome) ;
  - les en-têtes `--- ` suivis d'espaces et les directives `%%{` non fermées ne contournent plus la liste blanche de configuration ;
  - les échappements CSS et `image-set()` ne contournent plus le filtre des ressources extérieures ;
  - la clé `"img"` écrite entre guillemets est retirée ;
  - la décompression d'un classeur est arrêtée dès que la taille admise est dépassée.
- **Bibliothèques** : Mermaid 12.3.0, svg2pdf.js 2.9.0 et D3 7.9.2 ; aucune n'était vulnérable. L'extension ZenUML 1.0.1 embarque une copie de DOMPurify 3.3.1, visée par 21 avis : le risque est atténué par Trusted Types, la CSP et le second assainissement, et l'analyse est publiée dans le CycloneDX.
- **Nomenclature** : CycloneDX 1.7, validée contre le schéma officiel. Elle décrit désormais :
  - les fournisseurs et les dépôts amont ;
  - les composants inclus dans Mermaid et ZenUML ;
  - les fonds de carte et les icônes, comme jeux de données ;
  - l'analyse des avis connus, dans la section `vulnerabilities`.

  La veille mensuelle contrôle aussi les copies internes de version connue.
- **Cartes** :
  - le fichier CSV n'est plus relu après Annuler ou Rétablir, qui ne perdent donc plus l'historique ;
  - le fichier est oublié après « Effacer les données » et à l'ouverture d'un autre document ;
  - seules les colonnes utiles sont gardées en mémoire.
- **Listes déroulantes** : Ctrl+S applique d'abord un choix en attente, et un choix en attente n'est plus appliqué à une autre page.
- **Fichiers** :
  - un brouillon illisible au démarrage est mis de côté au lieu d'être écrasé ;
  - un fichier enregistré que FUSAIN ne pourrait pas rouvrir est signalé ;
  - l'import `.mmd` refuse un code trop long au lieu de le couper.
- **Éditeurs visuels** :
  - `accTitle:` et `accDescr:` sont reconnus ;
  - `linkStyle` suit son lien quand des liens sont supprimés ;
  - les textes commençant par `%%` sont protégés (les entités `#…;` restent lues comme Mermaid les lit) ;
  - `Etat:::classe` fait passer la page en « code seul » ;
  - une tâche Gantt identifiée exige un début.
- **Export Visio** : les noms de page en double sont numérotés.
- **Outils et déploiement** :
  - chemins portables sous Windows, et code INSEE contrôlé dans `outils/adresses.py` ;
  - cache nginx revalidé hors de `libs/` ;
  - actions GitHub épinglées par empreinte.
- Recette : 51 tests de logique (6 nouveaux) ; recette navigateur sur GitHub.

## 0.21.2 — 3 novembre 2026 — cartes : données relues au changement de zone, bouton « Actualiser les données »

- **Constat** : sur une carte de région remplie par import CSV, changer de région laissait la carte grise, et le changement de palette semblait sans effet. L'import ne garde que les territoires de la carte affichée. Après le changement, aucune valeur ne concernait la nouvelle région, et rien ne le signalait.
- **Fichier gardé en mémoire** : le dernier fichier importé dans chaque page est gardé pendant la session (cinq pages au plus), avec ses réglages (colonnes, calcul). Quand la zone ou l'échelle change, il est relu pour la nouvelle carte une fois celle-ci dessinée. Un message indique le nombre de territoires renseignés, et Ctrl+Z revient en arrière.
- **« Actualiser les données »** : ce bouton relit le fichier à la demande, par exemple après des valeurs corrigées à la main.
- **Avertissement** : quand des valeurs concernent des territoires absents de la carte, le bloc Données l'indique, par exemple « 12 territoires, 0 sur la carte ». Il explique pourquoi la carte reste grise et propose de réimporter ou d'effacer.
- **Listes déroulantes au clavier** : taper les premières lettres (« Occ ») changeait la valeur à chaque lettre, et chaque changement reconstruisait le panneau. La recherche repartait de zéro (Occitanie, puis Centre-Val de Loire, puis Corse), et le focus pouvait sauter sur un autre champ. La valeur est désormais appliquée à la fin de la frappe (0,7 s, Entrée ou sortie du champ). Après la reconstruction, le focus revient au champ de même libellé.
- Icône `refresh-line` du DSFR ajoutée aux icônes embarquées.
- Recette : changement de zone d'un EPCI après import (Lyon → Grand Paris → Lyon), données relues à chaque fois.

## 0.21.1 — 3 novembre 2026 — message d'erreur et zoom, ligne précédente contrôlée

- **Zoom** : le message d'erreur faisait partie de la zone zoomée. Au premier zoom avant ou arrière, la vue se recentrait sur la feuille et le message sortait de l'écran. Il est désormais posé au-dessus de la scène, hors de la zone qui défile. Il reste visible à tout niveau de zoom ; sa hauteur est limitée à un peu plus de la moitié de la vue, et il défile s'il est plus long. La feuille est redimensionnée selon la place qu'il laisse.
- **Ligne précédente** : une faute en fin de ligne (guillemet ou crochet non fermé, par exemple) n'est souvent signalée par Mermaid qu'à la ligne suivante. La dernière ligne écrite avant la ligne signalée passe donc aussi par les règles du diagnostic, en sautant les lignes vides et les commentaires.
  - Ses réparations s'ajoutent à la liste, sous la forme « Ligne N : … », et sont vérifiées comme les autres.
  - Si la ligne signalée ne présente aucune faute, le message désigne la ligne d'avant : titre « Erreur ligne N — … (signalée ligne N+1) », cause, extrait des deux lignes. « Aller à la ligne » y mène.
- **Libellé entre guillemets abandonné** (`B["Texte`) : nouvelle réparation, qui ferme le guillemet et le crochet ensemble.
- Recette : le contrôle du diagnostic attend le nouveau message avant de le lire ; il lisait parfois celui de l'étape précédente.

## 0.21.0 — 3 novembre 2026 — diagnostic des erreurs de syntaxe, index des syntaxes, réparations proposées

- **Constat de départ** : une faute dans le code n'était signalée que par « Erreur dans le code, vers la ligne N » et le message anglais de Mermaid. Rien ne disait quelle écriture était attendue. La ligne pouvait être fausse : Mermaid ne compte ni le bloc `---` de tête, ni les commentaires, ni les lignes vides du début, et signale un `end` oublié en fin de code.
- **Index des syntaxes** (`js/syntaxes.js`) : pour les 28 types de schéma, la première ligne, les mots clés et chaque sorte d'objet, avec son écriture, un conseil et un exemple. Il est consultable par le bouton « Syntaxes » du mode code, et chaque exemple peut être inséré dans le code.
- **Diagnostic** (`js/diagnostic.js`) :
  - la ligne réelle est retrouvée en reproduisant la numérotation de Mermaid ;
  - les blocs ouverts ou fermés en trop (`subgraph`/`end`, `loop`/`end`, accolades) sont désignés à leur ouverture ;
  - la ligne fautive est rattachée à un objet de l'index ;
  - des règles par type proposent des réparations, une quarantaine de fautes courantes étant couvertes sur 25 types ;
  - un mot clé mal orthographié est corrigé par le mot le plus proche ;
  - la mise en commentaire reste le dernier recours.
- **Réparations vérifiées** : chaque proposition est rendue avant d'être affichée. Seules restent celles qui donnent un schéma, ou qui corrigent la ligne quand une autre faute suit ; au plus trois sont proposées. Le rendu réussi reste en cache, si bien que le schéma apparaît dès qu'on applique la réparation. « Appliquer » s'annule par Ctrl+Z.
- **Message d'erreur** : ligne et objet en titre, cause en français, extrait de la ligne avec repère, syntaxe attendue, exemple, réparations, « Aller à la ligne », lien vers l'index et détail technique replié.
- **Constats sur Mermaid 12** :
  - le diagramme de flux (Sankey) refuse les lettres accentuées, même entre guillemets, et l'index le dit ;
  - un service d'architecture sans icône est accepté.
- Tests :
  - tests de logique : complétude de l'index, et relecture de ses exemples par les éditeurs visuels ; numérotation (bloc de tête, directives, commentaires, lignes vides, fin de code, messages Langium et de FUSAIN) ; corpus de 25 fautes (ligne, objet, réparation attendue, une seule ligne modifiée) ; en-tête, sens, blocs, carte mentale, « end » ; libellé hostile ;
  - essai dans Chrome sur 50 fautes : chacune reçoit une réparation validée par le rendu ;
  - recette : faute saisie, réparation appliquée, faute suivante, annulation, index.

## 0.20.0 — 3 novembre 2026 — export Microsoft Visio (.vsdx)

- **Constat de départ** : un schéma de FUSAIN, en particulier un réseau importé d'IMC, devait pouvoir être repris dans Microsoft Visio. Un SVG inséré dans Visio n'y devient qu'une image ou un dessin dégroupé, sans liaisons.
- **Nouveau format d'export « Visio (.vsdx, modifiable) »** : un fichier, une page Visio par page FUSAIN (format et orientation conservés). Le SVG de chaque page est préparé comme pour le PDF (styles calculés, position exacte de chaque fragment de texte), puis chaque élément est ramené aux coordonnées de la page et traduit en forme Visio : tracés (lignes, courbes et arcs aplatis à 0,06 mm près, formules qui suivent un redimensionnement), remplissage, trait, pointillés, transparences, flèches, textes en Marianne, images incorporées.
- **Nœuds et connecteurs** : chaque étape, état, classe ou équipement repéré par l'éditeur visuel devient un groupe (forme, icône, libellé). Les liaisons des logigrammes (réseaux importés compris), diagrammes d'états, de classes, entités-relations et d'architecture deviennent des connecteurs dynamiques collés aux groupes : une forme déplacée dans Visio entraîne ses liaisons. Le libellé d'une liaison devient le texte du connecteur.
- **Archive ZIP sans bibliothèque** : nouveau module `zip.js` (lecture, déjà utilisée par l'import Excel, et écriture : CRC-32, compression du navigateur). Tout texte écrit dans le XML est échappé, les caractères interdits retirés.
- Vérifications : chaque partie XML bien formée ; fichiers exportés relus par LibreOffice Draw (logigrammes, états, séquence, classes, entités, C4, architecture, réseaux physique et logique illustrés, Kanban, diapositive, carte), rendu comparé à l'écran. L'ouverture dans Microsoft Visio reste à confirmer sur un poste qui en dispose.
- Tests : lecteur de tracés SVG (toutes commandes, relatives, arcs aux drapeaux collés, tracé tronqué), aplatissement transformé, unités et axe Y, connecteur collé, libellé hostile, paquet complet relu par le lecteur ZIP avec CRC ; recette : export Visio de tout le document (27 pages).

## 0.19.0 — 3 novembre 2026 — zoom et déplacement dans le schéma

- **Constat de départ** : sur un schéma agrandi, il fallait passer par les ascenseurs pour aller voir une autre partie, et le zoom (boutons seulement) partait du coin de la feuille.
- **Molette** : zoom progressif sous le pointeur, le point visé restant sous la souris (vérifié à 2 px près sur une trentaine de crans aller-retour, le reste fractionnaire du défilement étant reporté d'un cran à l'autre). Pincement du pavé tactile pris en charge ; le glissement à deux doigts et Maj + molette font défiler.
- **Glisser pour se déplacer**, à la souris, au stylet ou au doigt, avec un seuil de 4 px qui laisse le clic sélectionner ; le clic qui suit un déplacement est ignoré, la sélection ne change pas. Les éléments qui se glissent (épingles, points de matrice) gardent leur geste ; Espace maintenue ou le bouton du milieu déplacent la vue partout.
- **Clic molette** : 100 % sous le pointeur (sans défilement automatique ni collage). **Ctrl++ / Ctrl+− / Ctrl+0 / Ctrl+1** : zoom avant, arrière, 100 %, ajuster. Le pourcentage de la barre ouvre un menu de niveaux. Pincement à deux doigts sur écran tactile.
- **Toile de travail** : en zoom manuel, une marge d'une vue presque entière entoure la feuille ; le point visé reste sous le pointeur à tout niveau (10 % à 800 %), et chaque coin peut être amené au milieu de l'écran. « Ajuster à la fenêtre » retrouve la présentation centrée.
- Un renommage en cours est validé au zoom ; la poignée « + » suit l'élément ; au redimensionnement de la fenêtre, le centre de la vue est conservé ; le niveau de zoom est annoncé aux lecteurs d'écran.
- Tests : facteur de molette (pixels, lignes, pincement), détection du pavé tactile, bornes, ancrage ; recette : molette sous le pointeur, glisser sans perte de sélection, clic molette, raccourcis.

## 0.18.0 — 3 novembre 2026 — schémas de réseau importés des exports d'HPE IMC et des rapports LLDP

- **Constat de départ** : dessiner à la main un réseau déjà décrit par l'outil de supervision (HPE IMC) est long et vite faux. Aucun export réel n'étant disponible, le format a été établi d'après la documentation d'IMC : champs de la gestion des liens (nœud, interface, alias, type de port VLAN et VLAN autorisés de chaque côté, débit), liste des équipements (libellé, IP, catégorie, modèle, emplacement), objets `deviceLink` de l'API REST (`leftSymbolName`, `leftIfDesc`, `bandWidth`…), colonnes usuelles des rapports de voisins LLDP / CDP.
- **« Importer un réseau »** (rubrique Réseaux informatiques) : un fichier de liens, une liste d'équipements facultative, les colonnes reconnues d'après leur intitulé et corrigeables, des options de présentation, un bilan avant création. Résultat : schéma physique et, si les VLAN sont connus, schéma logique ; au-delà de 25 équipements d'infrastructure, vue d'ensemble des sites et une page par site. Les pages sont des logigrammes à icônes, modifiables comme les autres ; l'ajout se défait d'un seul Ctrl+Z.
- Lecture dans le navigateur, sans bibliothèque ajoutée : CSV (séparateur cherché sur les dix premières lignes, une ligne de titre est sautée ; UTF-8, UTF-16 ou Windows-1252), classeur `.xlsx` (archive décompressée par le navigateur, XML lu sans être interprété), tableau HTML enregistré en `.xls`.
- Nettoyage : nœuds « nom(IP) » séparés, liaison vue des deux côtés comptée une fois, liens parallèles et agrégats (BAGG, Port-channel) réunis, interfaces abrégées, débits normalisés (bit/s → 1G, 10G), VLAN en plages (« 1 to 4094 » → tous), liens en panne en pointillé, terminaux d'un même commutateur résumés. Catégorie et icône d'après la catégorie IMC, les capacités LLDP ou le nom.
- Tests : quatre exports fictifs aux noms de colonnes documentés (`Documentation/exemples-reseau/`, téléchargeables depuis « À propos » : gestion des liens en CSV et en `.xlsx`, liste des équipements, API REST, voisins LLDP), grand réseau multi-sites, valeurs (débits, VLAN, catégories, interfaces), nom d'équipement hostile ; chaque page produite est relue par l'éditeur du logigramme.

## 0.17.0 — 3 novembre 2026 — réseaux informatiques : pictogrammes, icônes et modèles

- **Constat de départ** : un schéma d'architecture trouvé ailleurs (icônes `logos:` et `carbon:`, jeux Iconify chargés en ligne) affichait des points d'interrogation. FUSAIN ne charge que ses jeux embarqués ; le guide l'explique désormais et indique par quoi remplacer ces icônes.
- **Pictogrammes en noir et blanc** (`picto:nom`) : 54 pictogrammes au trait dessinés pour FUSAIN, sur une grille de 48 : routeur, commutateur, commutateur de niveau 3, pare-feu, VLAN (tube de câbles), liaison agrégée, DMZ, proxy, sonde de détection d'intrusion, VPN, Wi-Fi, panneau de brassage, prise RJ45, fibre, baie, serveurs, NAS, hyperviseur, conteneur, onduleur, postes, téléphone IP, annuaire, DNS, supervision… en cinq catégories. Ils servent partout où servent les autres jeux (architecture, logigramme, diapositives, cartes) et prennent la couleur de la diapositive ou du pictogramme de carte.
- Leur fichier (`icones/pictogrammes.json`, 16 Ko, produit par `outils/pictogrammes.py`) ne contient que des formes simples, des nombres et trois couleurs ; la page revérifie chaque valeur avant de dessiner et reconstruit elle-même le SVG. Il est lu à la première utilisation, contrôlé par son empreinte, et conservé hors ligne.
- **11 icônes illustrées** générées avec Krea 2 pour les réseaux : commutateur de niveau 3, sonde IDS, proxy, DMZ, VLAN, annuaire, serveurs de supervision, de fichiers et de noms, réseau étendu, câble RJ45 (391 icônes illustrées en tout).
- **Rubrique « Réseaux informatiques »** dans les modèles : réseau physique (illustré, nature des câbles sur les liaisons), réseau logique en pictogrammes et en icônes illustrées (pare-feu, DMZ, cœur de niveau 3, un groupe par VLAN), interconnexion de sites (siège, agences, réseau de l'opérateur, VPN des nomades).
- **Correction** : dans un schéma d'architecture, une liaison qui part du bas d'un service barrait son libellé. Chaque libellé reçoit un fond blanc à sa mesure.
- Outillage des icônes illustrées remis à jour pour le labo (Krea 2 sur un nœud de calcul, détourage BiRefNet) ; l'installeur garde telles quelles les icônes déjà livrées au lieu de les réencoder ou de perdre celles dont l'image de travail a disparu.
- Tests : pictogrammes (formes, valeurs, empreinte), filtre et relecture du préfixe `picto:` dans trois éditeurs, relecture des modèles de réseaux ; ceux-ci entrent dans l'essai de robustesse. Un test échouait quand le dépôt est dans un dossier accentué (chemin encodé) : corrigé.

## 0.16.0 — 14 octobre 2026 — épingles à une adresse (Base Adresse Nationale) et réseau routier de ROUTE 500

- **Épingle à une adresse** : comme dans SimpleCarto, une épingle se place en choisissant un département, une commune, une voie puis un numéro, parmi les 26 millions d'adresses de la Base Adresse Nationale (édition du 14 octobre 2026, France entière avec l'outre-mer). Son libellé est l'adresse. Les adresses d'une commune sont téléchargées à son premier choix puis restent disponibles hors ligne.
- **Format compact** : un fichier par commune, adresses regroupées par voie, coordonnées au mètre près écrites en écarts entiers. La BAN tient en 329 Mo, contre 2,3 Go dans SimpleCarto. `outils/adresses.py` la prépare à partir du fichier national.
- **Intégrité** : les 34 894 fichiers de communes ne sont pas énumérés dans le service worker. Chacun est contrôlé par l'empreinte que donne l'index de son département, lui-même contrôlé par le catalogue des fonds : la chaîne part toujours d'`index.html`. Le service worker ne garde un fichier d'adresses qu'après l'avoir vérifié, dans un cache propre à l'édition de la BAN.
- Trois nouveaux fonds de carte pour la France métropolitaine, tirés de ROUTE 500 (IGN, édition 2021, la dernière : le produit est arrêté) : autoroutes et voies rapides, liaisons principales, liaisons régionales. Les routes sont classées par fonction et non par gestionnaire, ce qui évite le classement « nationale / départementale » que les transferts de la loi 3DS ont rendu caduc.
- Les tronçons sont fusionnés en lignes continues puis simplifiés : 4,3 Mo pour les trois fonds, téléchargés à la première carte qui en a besoin puis conservés hors ligne. `outils/cartes.py` les produit à partir du fichier `TRONCON_ROUTE.shp` de ROUTE 500 (il faut GDAL et mapshaper).
- Le fond « Routes nationales » (BD TOPO) est conservé.

## 0.15.0 — 14 octobre 2026 — quatre nouveaux types de schémas (Mermaid 12)

- **Logigramme en couloirs** (`swimlane-beta`) : le logigramme, dont chaque groupe devient le couloir d'un acteur. Une case du panneau fait passer un logigramme existant en couloirs, et inversement.
- **Diagramme d'Ishikawa** (causes et effet) et **arborescence** (`treeView-beta`) : écrits par retrait, ils s'éditent comme la carte mentale (élément fils ou frère, déplacement, changement de niveau). L'effet d'un Ishikawa est unique ; ses catégories et causes se rangent dessous.
- **Diagramme de Venn** (`venn-beta`) : jusqu'à six ensembles, intersections nommées, tailles relatives facultatives.
- Un modèle de départ pour chacun, dans les rubriques « Processus », « Architecture » et « Données ».
- Correction : l'import CSV d'une carte devinait mal le séparateur quand un nom de colonne contenait un retour à la ligne entre guillemets (jeu d'exemple des pays).

## 0.14.1 — 14 octobre 2026 — jeux de données d'exemple pour les cartes

- La fenêtre « À propos » propose au téléchargement les trois jeux d'exemple de SimpleCarto : départements de France, communes de France et pays du monde, à importer dans une page de carte. Hormis les codes des territoires, leurs valeurs sont fictives.
- Ces fichiers (1 Mo) sont lus à la demande, vérifiés par le service worker et conservés hors ligne, comme les fonds de carte.

## 0.14.0 — 14 octobre 2026 — cartes thématiques, moteur de SimpleCarto

- **Nouveau type de page : la carte.** Le moteur cartographique de SimpleCarto est repris en entier : échelles monde, région du monde (70 regroupements de pays, ou « pays ayant des données »), France, région par départements ou par communes, département, EPCI et commune (Paris, Lyon et Marseille par arrondissements) ; import CSV avec ses quatre calculs (somme, part, ratio, évolution) ; palettes Bleu France, divergentes et personnalisée ; étiquettes nom ou valeur placées sans chevauchement, filtrées par nom ou par seuil ; légende ; relief, cours d'eau, voies ferrées et routes nationales ; épingles avec légende. Les pictogrammes et annotations, qui étaient une surcouche de l'interface de SimpleCarto, deviennent des éléments de la carte.
- **Édition visuelle** : un clic sur un territoire pour saisir sa valeur ou son étiquette ; épingles, pictogrammes et annotations se glissent à la souris (la position d'une épingle est recalculée en latitude et longitude). Cinq modèles : monde, région du monde, France, région, EPCI ; ceux de la France, de la Bretagne et de la Métropole de Lyon portent la population municipale 2022.
- **Données** : 16 Mo de fonds préparés par `outils/cartes.py` à partir de ceux de SimpleCarto. Le fond communal (22 Mo) est découpé par région en gardant les limites partagées. Les pays portent leur nom français. Monde, départements et EPCI (1 Mo) sont préchargés ; communes et calques sont téléchargés à la première carte qui en a besoin, vérifiés par le service worker, puis conservés hors ligne d'une version à l'autre tant qu'ils ne changent pas.
- **Différences avec SimpleCarto** : le relief est reprojeté point par point au lieu d'être posé par tuiles ; tous les tracés sont découpés au cadre de la carte (un PDF d'une commune passe de 3 Mo à 40 Ko) ; un import CSV ne garde que les territoires représentés ; le titre de la carte est celui de la page. Non repris : la recherche d'adresse (2,3 Go), les routes par département (2,2 Go), les villes et aéroports, le choix de la police (Marianne) et l'export par lot.
- **Bibliothèques** : D3 7.9.0 et topojson-client 3.1.0, depuis le registre npm, à la nomenclature, sans vulnérabilité connue (OSV.dev), chargés seulement pour les cartes, avec contrôle de leur empreinte.

## 0.13.0 — 14 octobre 2026 — documents mis en forme dans « À propos »

- **Guide utilisateur, cahier des charges et nomenclature logicielle s'ouvrent mis en forme dans une modale**, au lieu d'un onglet de texte brut : titres, tableaux, listes, blocs de code, gras, liens. Le sommaire du cahier des charges mène à ses chapitres ; un bouton ramène à « À propos ». Ctrl+clic ouvre toujours le fichier dans un nouvel onglet.
- La mise en forme est faite par FUSAIN lui-même (`js/markdown.js`, sans bibliothèque ajoutée) : le texte est reconstruit nœud par nœud, jamais interprété comme du HTML ; seules les ancres du document et les adresses web deviennent des liens.
- **Défaut corrigé** : le bouton du pied des modales (« Exporter ») s'affichait réduit à un carré vide, son libellé masqué.

## 0.12.1 — 14 octobre 2026 — liens de la fenêtre « À propos »

- **Correction** : une fois l'application installée (service worker actif), les liens « Guide utilisateur », « Cahier des charges », « Nomenclature logicielle » et « format CycloneDX » rouvraient FUSAIN dans un nouvel onglet au lieu du document. Le service worker rendait la page d'entrée pour toute navigation ; il ne le fait plus que pour l'adresse de l'application, et sert les documents joints depuis le cache, y compris hors ligne.
- La recette Chrome ouvre désormais chacun de ces liens sous service worker.
- Configuration Nginx d'exemple : l'encodage UTF-8 des documents Markdown et JSON est annoncé, faute de quoi leurs accents s'affichaient mal.

## 0.12.0 — 13 octobre 2026 — icônes dans le logigramme et les diapositives

- Essai préalable, type par type, de ce que Mermaid sait dessiner avec nos jeux d'icônes : seuls le logigramme (étape-icône) et l'architecture les prennent ; carte mentale, Kanban, frise, blocs, états, séquence et C4 ne le permettent pas.
- **Logigramme** : une étape peut être représentée par une icône du DSFR ou une icône illustrée, son texte dessous. Nouveau modèle « Logigramme illustré ».
- **Diapositives de texte** : icône par élément dans le sommaire, les colonnes, les chiffres clés, la frise et les blocs ; bloc « icône » dans le texte libre.
- **Filtre du code resserré** : l'écriture `@{ icon: … }` n'est admise que pour les icônes embarquées (`dsfr:`, `illus:`) ; toute autre icône et toute image restent retirées avant le rendu. Au passage, le filtre délimite désormais le bloc `@{ … }` en tenant compte des guillemets : une accolade dans un libellé ne permettait pas de charger une image (la politique de sécurité l'aurait bloquée), mais laissait l'instruction arriver jusqu'à Mermaid.

## 0.11.1 — 13 octobre 2026 — 87 icônes illustrées générées pour FUSAIN

- **87 nouvelles icônes illustrées**, générées localement avec Krea 2 pour les thèmes absents du DSFR et de SimpleCarto : justice et droit (13), éducation et formation (11), santé et action sociale (14), ressources humaines et organisation (15), gestion de projet et pilotage (14), logiciels et données (20). Le jeu illustré compte 380 icônes en 18 thèmes, pour 2,6 Mo.
- Chaque icône a été générée en deux variantes et relue sur planche ; trois ont été refaites avec une description corrigée (code de lois, algorithme, examen), onze ont leur variante imposée dans `outils/illustrations/selection.json`.
- Onze sujets prévus existaient déjà dans SimpleCarto (tribunal, école, hôpital, télétravail…) : ils n'ont pas été générés une seconde fois.

## 0.11.0 — 13 octobre 2026 — icônes illustrées de SimpleCarto

- **293 icônes illustrées en couleur**, reprises de SimpleCarto (générées localement avec Krea 2), utilisables dans les schémas d'architecture (`illus:nom`) : informatique et réseaux, énergie, transports, finances publiques, cadastre, secours, bâtiments et services publics, environnement, agriculture, économie, météo, défense.
- **Fenêtre de choix commune** aux deux jeux (DSFR au trait, illustrées en couleur) ; les icônes illustrées se cherchent en français, par nom ou par thème.
- **Poids maîtrisé** : chaque image est ramenée de 256 px et 44 Ko à 192 px, 128 couleurs et environ 5 Ko, soit 2 Mo pour le jeu, en un fichier par thème lu à la demande.
- **Sécurité inchangée** : Mermaid ne reçoit jamais d'image. Il dessine un emplacement vide qui porte le nom de l'icône ; FUSAIN y pose l'image après l'assainissement du schéma, à partir de ses seuls fichiers embarqués, dont l'empreinte est contrôlée. Le schéma produit par Mermaid ne peut toujours contenir aucune image.
- Exports PDF et PNG vérifiés avec ces images.
- L'outillage de génération de nouvelles icônes est dans `outils/illustrations/`.

## 0.10.0 — 13 octobre 2026 — icônes du DSFR pour l'architecture technique

- Constat : Mermaid n'embarque que six icônes d'architecture (serveur, base de données, disque, nuage, Internet, carré plein) ; tout autre nom donne un « ? ». Ses jeux étendus se téléchargent depuis Internet, ce que FUSAIN interdit.
- **Les 1 038 icônes du DSFR sont embarquées** et utilisables dans les schémas d'architecture (`dsfr:nom` dans le code), dessinées comme celles de Mermaid : en blanc sur carré bleu. Elles viennent de l'archive officielle 1.15.4, déjà à la nomenclature (empreinte revérifiée) ; `outils/icones.py` n'en garde que les tracés, dans un fichier de 334 Ko lu à la première utilisation.
- **Fenêtre de choix** : recherche par nom (noms du DSFR, en anglais) et par catégorie. L'icône « carré plein » (`blank`) est ajoutée à la liste courte.
- Aucune requête externe, export PDF vectoriel vérifié.

## 0.9.0 — 13 octobre 2026 — diapositives de texte

- **Nouveau type de page : la diapositive de texte.** Treize mises en page : page de titre (deux variantes), sommaire (deux variantes), intercalaire (deux variantes), une colonne, deux ou trois colonnes, texte en colonnes, chiffres clés, frise d'étapes, texte et blocs, texte libre (titres, paragraphes, puces, tableau).
- **Style identique aux diapositives libres de VALOR** : les 14 modèles de VALOR ont été rendus dans un navigateur et mesurés élément par élément (taille, graisse, couleur, interligne, marges, filets) ; FUSAIN les redessine en SVG avec ces valeurs. Comparaison image contre image sur cinq modèles : moins de 1 % de pixels différents, dus au lissage des lettres.
- **Ce qui diffère de VALOR, par choix** : le contenu est du texte structuré et non du HTML libre (pas d'injection possible, export PDF vectoriel avec Marianne incorporée) ; le gras se note `**ainsi**` ; pas d'image, donc pas le modèle « image + texte » ; pas d'italique, de souligné ni de taille de police libre.
- Édition : clic et double-clic sur les textes, formulaire par mise en page, ajout et ordre des éléments, changement de mise en page en conservant les textes.
- Défaut trouvé à l'export et corrigé : un filet tracé par un chemin à commandes abrégées sortait avec la mauvaise couleur dans le PDF.

## 0.8.0 — 13 octobre 2026 — treemap et ZenUML

- **Carte proportionnelle (treemap)** : édition visuelle des rubriques et des cases (valeur, division en sous-cases, rangement par glisser, ordre).
- **Séquence ZenUML** : édition visuelle des participants, messages, appels avec retour, messages imbriqués et blocs (condition, boucle, option, parallèle, essai). Créations d'objets, affectations et appels sans émetteur restent en « code seul ».
- **Nouvelle bibliothèque embarquée** : ZenUML ne fait pas partie de Mermaid ; l'extension officielle `@mermaid-js/mermaid-zenuml` 1.0.1 (3,2 Mo, licence MIT, React inclus) est ajoutée à la nomenclature. Vérifié avant intégration : ni `eval` ni `new Function`, rendu en SVG pur sans HTML incorporé, aucune requête, fonctionnement sous la politique de sécurité et Trusted Types, export PDF vectoriel. Aucune vulnérabilité connue (OSV.dev).
- **Chargement à la demande** : l'extension n'est lue qu'à la première page ZenUML, avec contrôle de son empreinte par le navigateur ; le temps de démarrage est inchangé. Le service worker la met en cache en arrière-plan, ce qui porte le poids hors ligne de 8,7 à 12 Mo environ.
- **Défaut corrigé à l'export** : ZenUML place « [ condition ] » en trois textes d'après la largeur d'une autre police ; ils se chevauchaient dans le PDF en Marianne et sont maintenant réunis.
- Recette étendue : robustesse sur les 23 éditeurs, corpus de fidélité porté à 99 écritures, une modification visuelle vérifiée par nouveau type.

## 0.7.0 — 13 octobre 2026 — C4, blocs, exigences, radar

- **Quatre éditeurs visuels de plus**, avec leur modèle de départ : diagramme C4 (contexte, conteneurs, composants : éléments internes ou externes, limites imbriquées, relations), diagramme de blocs (colonnes, formes, largeurs, espaces, groupes, liens), diagramme d'exigences (exigences, éléments, relations typées) et diagramme radar (tableau axes × courbes). Vingt et un types en édition visuelle, 22 modèles.
- **Radar lisible** : Mermaid donnait la même couleur à toutes les courbes ; chacune prend maintenant une couleur de la palette du thème, à l'écran comme à l'export.
- **Règles de Mermaid reproduites** : pas de limite C4 ni de groupe de blocs vides (ils disparaissent avec leur dernier contenu), toujours au moins un élément, valeurs de radar positives, noms d'exigences uniques et mis entre guillemets s'ils sont aussi des mots du langage.
- **Constat utile aux utilisateurs avancés** : dans un diagramme de blocs, Mermaid 12.1 échoue au rendu d'un losange relié par un lien ; l'éditeur ne propose donc pas cette forme.
- Restent en « code seul » : déploiement et diagramme dynamique C4, blocs-flèches, liens en chaîne ou pointillés des blocs, options avancées C4 (`$tags`, `$sprite`).
- Recette étendue : robustesse sur les 21 éditeurs, 14 écritures de plus au corpus de fidélité (91), une modification visuelle vérifiée par nouveau type.

## 0.6.0 — 13 octobre 2026 — huit éditeurs visuels de plus, pages vierges

- **Tous les modèles proposés s'éditent désormais sans coder** : parcours usager, graphique (barres et courbes, avec tableau de données), diagramme de flux (Sankey), modèle de données, diagramme de classes, architecture technique, historique de versions et structure de paquet rejoignent les neuf types existants. Dix-sept types en édition visuelle.
- **Pages vierges** : « Ajouter une page » propose une page sans schéma (page de garde, intercalaire) ; un schéma peut lui être donné ensuite.
- **Défaut corrigé — icônes d'architecture absentes** : la politique Trusted Types lisait comme du HTML le fragment SVG de chaque icône et le vidait. Les fragments SVG sont maintenant assainis dans une enveloppe `<svg>`, sans rien céder sur le filtrage.
- **Règles de Mermaid reproduites pour ne jamais écrire un schéma invalide** : pas de circuit ni d'accent dans un diagramme de flux, pas de fusion impossible dans un historique de versions (branche inconnue, mêmes têtes, branche sans commit propre), au moins une classe, une série, un flux.
- **Défauts trouvés par les essais de robustesse** : un membre de classe contenant « ) » sans « ( » faisait échouer Mermaid ; `#` dans un nom de poste d'un diagramme de flux ; et, sur un éditeur existant, une transition d'état dont le texte se réduit à « : » (trouvé en portant les essais à 400 tirages).
- Recette étendue : robustesse sur les dix-sept éditeurs, 24 écritures de plus au corpus de fidélité (77 au total), une modification visuelle vérifiée par nouveau type, présence des icônes, page vierge.

## 0.5.0 — 13 octobre 2026 — confort d'édition

- **Logigramme** : espacement (resserré, normal, aéré), tracé des liens (courbes, droits, en escalier), duplication d'une étape avec sa forme et sa couleur.
- **Camembert** : couleur de chaque part, parmi les couleurs illustratives du DSFR.
- Ces réglages sont enregistrés dans une directive en tête du code Mermaid ; revenus à leur valeur par défaut, ils n'y laissent aucune trace.
- Constat utile aux utilisateurs avancés : Mermaid 12 dispose les logigrammes avec le moteur ELK, qui ignore `nodeSpacing` et `rankSpacing` ; l'espacement choisi dans FUSAIN bascule donc le schéma sur le moteur « dagre ».

## 0.4.3 — 13 octobre 2026 — paquet Debian

- `deploiement/construire-deb.sh` construit le paquet **`fusain-server`** (2,3 Mo) : fichiers de l'application sous `/var/www/html/FUSAIN`, site Nginx avec tous les en-têtes de sécurité, certificat auto-signé créé à la première installation. Ni outils, ni tests, ni dépôt ne sont livrés.
- **Validé en conteneur Debian 13.7** (Nginx 1.26.3) : installation par `apt`, configuration Nginx valide, sept en-têtes de sécurité présents, application chargée et fonctionnelle, encadrement par un site tiers bloqué, purge sans résidu.

## 0.4.2 — 13 octobre 2026 — intégrité de tous les fichiers

- Le service worker **vérifie l'empreinte SHA-256 de chaque fichier** avant de le mettre en cache (144 fichiers, empreintes produites par `outils/generer.py`). Un fichier altéré ou une publication incomplète fait échouer l'installation : la version précédente reste en service, sans bandeau de mise à jour. Cela couvre aussi les modules que l'attribut d'intégrité du navigateur ne protège pas.
- Essai ajouté au test du chemin de mise à jour : une version dont un fichier a été modifié après le calcul des empreintes est refusée.

## 0.4.1 — 13 octobre 2026 — intégration continue, longs documents

- **Intégration continue** (`.github/workflows/recette.yml`) : à chaque modification, GitHub rejoue les sept étapes de la recette — cohérence de la nomenclature, logique, Chrome, robustesse, fidélité, accessibilité, chemin de mise à jour, Firefox. Première exécution réussie sur Chrome 154 et Firefox 157.
- **Veille des vulnérabilités outillée** : `outils/veille.py` interroge OSV.dev pour chaque bibliothèque embarquée et signale les versions plus récentes ; GitHub l'exécute le 1er de chaque mois et prévient en cas de vulnérabilité. Contrôle du jour : aucune vulnérabilité connue.
- **Longs documents** : les vignettes ne sont rendues que lorsqu'elles deviennent visibles. Un document de 100 pages s'ouvre en 0,3 s (il fallait 5,2 s pour 30 pages).

## 0.4.0 — 13 octobre 2026 — diagramme d'états, écrans étroits

- Édition visuelle du **diagramme d'états** (états, transitions, états initial et final, boucles) : neuf types de schémas s'éditent sans coder. Les états composés, notes et branchements font passer la page en « code seul ».
- Libellés des états centrés dans leur forme (Mermaid les alignait à gauche en rendu SVG).
- **Écrans étroits** : plus de défilement horizontal sur téléphone ; en mode code sous 1280 px, les vignettes cèdent la place à l'éditeur et à l'aperçu (la feuille passe de 208 à 388 px de large sur une tablette).
- La vignette de la page courante reste visible dans la colonne des pages.
- Essais : le nouvel éditeur est couvert par les libellés hostiles (200 essais), les suites d'opérations aléatoires, la recette Chrome et 6 nouveaux codes du corpus de fidélité (53 au total : 41 réécritures fidèles, 12 passages en « code seul »).

## 0.3.2 — 13 octobre 2026 — fidélité de la réécriture

**Essai** — `tests/fidelite.mjs` : 47 codes Mermaid d'écritures variées (liens chaînés, groupes imbriqués, formes, styles, blocs de séquence, tâches de Gantt…). Pour chacun, soit l'éditeur visuel le refuse et la page reste en « code seul », soit le code qu'il réécrit doit produire le même schéma (mêmes textes, même nombre de formes, de liens et de groupes). Résultat : 38 réécritures fidèles, 9 passages en « code seul », aucune différence.

**Corrections** — trois écritures étaient acceptées à tort et réécrites en changeant le schéma ; elles passent désormais en « code seul » :

- libellés au format Markdown (entre accents graves) dans les logigrammes et les cartes mentales ;
- participants regroupés par `box` dans un diagramme de séquence ;
- participants créés ou détruits en cours de séquence (`create`, `destroy`).

## 0.3.1 — 13 octobre 2026 — accessibilité

- **Contrôle automatique** avec axe-core (`tests/accessibilite.mjs`, règles WCAG 2.1 A et AA automatisables) sur neuf états de l'interface : édition visuelle, sélection d'une étape et d'un lien, mode code avec et sans erreur, trois modales, thème sombre. Défauts trouvés et corrigés : absence de titre de niveau 1, hiérarchie des titres rompue par les alertes. Résultat : aucune règle en défaut.
- **Parcours au clavier seul** ajouté à la recette : sélectionner une étape, lui ajouter une étape liée, la nommer, la renommer sur place, la supprimer — sans souris.
- Limite : un contrôle automatique ne couvre qu'une partie du RGAA ; l'audit manuel et la déclaration d'accessibilité restent à faire.

## 0.3.0 — 13 octobre 2026 — pages, accessibilité, chemin de mise à jour

- **Sous-titre** de page et **description accessible** du schéma (lue par les lecteurs d'écran, conservée dans l'export SVG), valables pour tous les types de schémas.
- **Format de fichier en version 2** pour porter ces deux champs. Les fichiers de version 1 s'ouvrent sans intervention ; une version plus ancienne de FUSAIN refuse proprement un fichier plus récent en invitant à se mettre à jour.
- Indicateur d'occupation pendant le calcul d'un grand schéma.
- **Essais** : suites de 12 opérations aléatoires (ajouts, liaisons, suppressions, renommages) sur les huit éditeurs — 300 suites, le schéma reste valide à chaque pas. Nouveau test du **chemin de mise à jour** (`tests/mise-a-jour.mjs`) : un poste ayant l'ancienne version en cache voit le bandeau, se met à jour, retrouve son travail et n'a plus que le nouveau cache.

## 0.2.1 — 13 octobre 2026 — durcissement

- **Trusted Types activé** : dans les navigateurs qui le prennent en charge, toute écriture de HTML — y compris par Mermaid et le DSFR — passe par DOMPurify, et la création de script à partir de texte est refusée. Aucune régression sur les recettes Chrome et Firefox.
- **Analyse statique** ajoutée aux tests : aucune écriture HTML directe, aucune exécution dynamique, aucun script ni gestionnaire en ligne dans le code de FUSAIN.
- **Exemple de configuration Nginx** (`deploiement/nginx-fusain.conf`) posant la politique complète par en-têtes HTTP. Validé dans un conteneur Nginx 1.30 : en-têtes présents, encadrement par un site tiers bloqué, dossiers internes (`.git`, `outils`, `tests`) non servis, méthodes autres que GET / HEAD refusées.

## 0.2.0 — 13 octobre 2026 — trois nouveaux éditeurs visuels

- Édition visuelle de la **frise chronologique**, du **tableau Kanban** et de la **matrice à quadrants** : huit types de schémas s'éditent désormais sans coder.
- Matrice : les points se placent en les glissant à la souris (seul type de schéma à position libre).
- Kanban : une carte change de colonne en glissant sa pastille sur la colonne voulue.
- Les trois éditeurs sont couverts par les essais de libellés hostiles (200 essais chacun) et par la recette Chrome (43 contrôles).

## 0.1.2 — 13 octobre 2026 — robustesse et sécurité

**Essais** — nouvelle recette `tests/robustesse.mjs` : des libellés aléatoires hostiles (guillemets, crochets, balises, mots réservés, directives) sont injectés par les cinq éditeurs visuels, 400 essais par type ; le code produit doit rester valide pour Mermaid, se relire à l'identique et conserver le même nombre d'éléments. S'y ajoute un corpus de 14 codes malveillants, rendus puis inspectés. `tests/tout.sh` enchaîne désormais toutes les recettes.

**Corrections**

- Un libellé commençant par un accent grave rendait le schéma invalide (Mermaid y voyait une « chaîne Markdown ») : l'accent grave et la tabulation sont maintenant encodés.
- Gantt : un nom de tâche commençant par un mot-clé (`title`, `click`, `section`…) était lu comme une instruction : il est mis entre guillemets français.
- Sécurité : la forme étendue `@{ img: "https://…" }` faisait demander l'image par Mermaid pendant le rendu, avant tout assainissement. La politique de sécurité de contenu bloquait déjà la requête ; l'instruction est désormais retirée du code avant le rendu.

## 0.1.1 — 13 octobre 2026 — montée en charge et essais croisés

**Mesures** (`tests/charge.mjs`, Chrome, poste de développement)

| Opération | Temps |
|---|---|
| Analyse + réécriture d'un logigramme de 400 étapes | 5 ms |
| Rendu d'un logigramme de 50 / 200 / 400 étapes | 0,3 s / 1,0 s / 2,3 s |
| Ouverture d'un document de 30 pages (toutes vignettes) | 5,2 s |
| Modification d'une page dans ce document | 0,2 s |
| PNG A3 à 300 ppp / 600 ppp, 200 étapes | 0,1 s / 0,3 s |
| PDF vectoriel, 1 page A3 de 200 étapes / 10 pages | 0,3 s / 0,6 s |

Les cibles du cahier des charges (§10) sont tenues : 200 étapes en 1 seconde, PDF de 10 pages en moins de 10 secondes.

**Essais** — nouvelle recette Firefox (`tests/firefox.mjs`, protocole WebDriver, sans dépendance) : 24 contrôles, dont le rendu des 17 types de schémas et les exports réels PDF / PNG / JSON. Validée sur Firefox 157.

**Corrections**

- Export impossible dans Chrome pour les schémas à libellés HTML (parcours usager) : ces libellés sont désormais convertis en texte SVG dès le rendu ; ces schémas s'exportent en PDF vectoriel comme les autres.
- PDF : position verticale des textes fausse dans Firefox (matrices, graphiques) ; la ligne de base est maintenant calculée à partir de la boîte des glyphes, de façon identique dans les deux navigateurs.
- Identifiants de rendu rendus uniques par instance, pour qu'un rendu ne puisse jamais retirer un schéma affiché.
- Messages en français lorsque le plafond de liens ou de taille est atteint.

## 0.1.0 — 13 octobre 2026

Première version publiée : édition visuelle de cinq types de schémas, mode code, pages A4 / A3, exports PDF / PNG / SVG, sauvegarde JSON, fonctionnement hors ligne, nomenclature logicielle.
