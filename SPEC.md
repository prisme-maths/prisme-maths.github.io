# Spécification technique — PRISME

**PRISME** est un site web **100 % statique** (HTML5, CSS3, JavaScript ES6 natif, zéro build, zéro framework, zéro CDN, zéro cookie, zéro traceur) dédié aux ressources de mathématiques de collège (**6e, 5e, 4e**).

Il est déployé en miroir sur deux hébergements statiques :
- **La Forge des communs numériques éducatifs** (`forge.apps.education.fr`) via `.gitlab-ci.yml` (`origin`)
- **GitHub Pages** (`https://prisme-maths.github.io/`) via `.github/workflows/deploy.yml` (`github`)

---

## 1. Principes d'architecture et RGPD

- **100 % autonome & chemins relatifs (`./...`)** : fonctionne indifféremment à la racine d'un domaine ou dans un sous-répertoire.
- **Zéro dépendance distante** : polices (`Newsreader`, `Inter`, `JetBrains Mono`) et moteur mathématique (`KaTeX` + 20 polices `.woff2`) hébergés localement dans `public/assets/`.
- **Confidentialité stricte** : aucun compte, aucun serveur applicatif, aucun outil d'analytics, aucun cookie. La progression (flashcards, quiz, préférences) est stockée uniquement sur l'appareil de l'élève via `localStorage`.
- **Liens vidéo externes sobres** : la rubrique *Méthodes* utilise uniquement des liens sortants (`target="_blank" rel="noopener noreferrer"`), sans aucune `<iframe>` ni miniature chargée depuis un tiers.

---

## 2. Arborescence du dépôt

```text
PRISME/
├── .github/workflows/deploy.yml    # Déploiement GitHub Pages (dossier public/)
├── .gitlab-ci.yml                  # Déploiement GitLab Pages sur La Forge (dossier public/)
├── .gitignore
├── SPEC.md                         # Présente spécification
├── scripts/
│   └── check.py                    # Script local de vérification avant commit (Python 3, hors public/)
└── public/
    ├── index.html                  # Point d'entrée unique + métadonnées Open Graph / PWA
    ├── manifest.webmanifest        # Installation sur écran d'accueil (iOS / Android)
    ├── sw.js                       # Service Worker léger (hors-ligne flashcards & quiz)
    ├── robots.txt                  # Directives d'indexation
    ├── sitemap.xml                 # Plan du site
    ├── css/
    │   ├── fonts.css               # Polices locales @font-face
    │   ├── tokens.css              # Variables CSS (couleurs par classe, typo, animations)
    │   ├── layout.css              # Mise en page, coque principale, barre de navigation
    │   ├── components.css          # Cartes, filtres, tiroir PDF, recherche ⌘K, mentions
    │   ├── quiz.css                # Modale Quiz, bilan, calculatrice Casio / TI
    │   ├── flashcards.css          # Modale Flashcards 3D, gestes tactiles (swipe)
    │   ├── methods.css             # Modale Méthodes (vidéos externes groupées)
    │   └── dark.css                # Thème sombre calibré (graphite + touches de couleur)
    ├── js/
    │   ├── app.js                  # Routage hash (#6eme/ch04), thème, confort, reprise, SW
    │   ├── render.js               # Rendu DOM des cartes, progression, filtres mobiles
    │   ├── preview.js              # Tiroir PDF sur ordinateur / ouverture directe mobile
    │   ├── search.js               # Recherche transversale ⌘K (chapitres, PDF, quiz, vidéos)
    │   ├── flashcards.js           # Paquet 3D, tri actif, swipe mobile, retour au bilan
    │   ├── quiz.js                 # Sous-thèmes mélangés, bilan, reprise erreurs, passerelles
    │   ├── interactive.js          # Exercices interactifs SVG natifs (droite graduée)
    │   ├── geo-tools.js            # Atelier de géométrie interactif SVG (équerre & règle)
    │   ├── calculator.js           # Calculatrice collège Casio / TI (BigInt, zéro eval)
    │   ├── methods.js              # Modale Méthodes (avec retour au bilan si empilée)
    │   ├── math.js                 # Rendu KaTeX local + normalisation typographique
    │   ├── haptics.js              # Micro-retours tactiles
    │   └── toast.js                # Notifications discrètes
    ├── data/
    │   ├── ressources.json         # Source unique de vérité (niveaux, chapitres, PDF, liens)
    │   ├── flashcards/*.json       # Banques de flashcards (6 banques, 95 cartes)
    │   └── quizzes/*.json          # Banques de quiz (6 banques, 271+ questions)
    ├── assets/
    │   ├── favicon.svg
    │   ├── icons/                  # Icônes PWA (apple-touch-icon, 192, 512)
    │   ├── fonts/                  # Polices locales .woff2 (Newsreader, Inter, JetBrains Mono)
    │   └── vendor/katex/           # KaTeX minifié + 20 polices .woff2 locales
    └── pdfs/                       # Cours, activités et fiches d'exercices (6e, 5e, 4e)
```

---

## 3. Direction artistique, thèmes et accessibilité

- **Identité chromatique par classe** (utilisée avec retenue : accents, badges, en-têtes) :
  - **6e** : Bleu marine profond (`#162F50`)
  - **5e** : Vert forêt (`#1B4332`)
  - **4e** : Bordeaux (`#7A1426` / `#8B182C`)
- **Mode clair par défaut + Mode sombre calibré** : bascule instantanée sans flash (`html.is-theme-switching` sur 1 frame), mémorisée dans `localStorage` (`prisme_theme`). En mode sombre, palette graphite neutre et touches de couleur chirurgicales pour préserver les contrastes (WCAG AA).
- **Confort de lecture (`Aa`)** : bascule discrète dans le pied de page augmentant légèrement la taille de texte et l'interligne (`prisme_reading_comfort`).
- **Accessibilité** : respect strict de `@media (prefers-reduced-motion: reduce)`, attributs ARIA (`role="dialog"`, `aria-modal`, `role="tablist"`, `role="radiogroup"`), **piège du focus clavier (*focus trap*)** sur toutes les modales, fermeture `Échap` et gestion du bouton Précédent sur Safari iOS.

---

## 4. Structure de `public/data/ressources.json`

Source unique de vérité éditable à la main sans toucher au HTML :

- **Niveaux** (`6eme`, `5eme`, `4eme`), chacun avec ses **domaines** (`themes`) et ses **chapitres** (`chapitres`).
- **Champs d'un chapitre** : `numero`, `titre`, `theme`, `motsCles`, `documents` (`type`: `"cours"`, `"activite"`, `"exercice"`, `"corrige"`, `"evaluation"`), et optionnellement `flashcards`, `quiz` et `methods`.
- **URL directe par chapitre, quiz ou savoir-faire** : `#6eme/ch04`, `#6eme/ch04/quiz`, `#6eme/ch04/quiz/<subthemeId>` ou `#6eme/ch04/quiz/bilan`. Le bouton « Copier le lien » de la barre haute adapte dynamiquement son infobulle (`title` / `aria-label`) au chapitre actif, et la modale Quiz propose un bouton discret pour copier directement le lien PRONOTE du quiz, d'un savoir-faire ou du bilan mélangé. Sur ordinateur, la colonne des chapitres supporte la navigation clavier (`↑`, `↓`, `Début`, `Fin`).
- **Recherche transversale `⌘K`** (`search.js`) : ouvrir un quiz, des flashcards ou une vidéo Méthodes d'un autre chapitre (même classe ou autre classe) synchronise aussi le chapitre actif en arrière-plan et met à jour l'ancre `#<niveau>/ch<XX>`.
- **Reprise rapide** : mémorisation du dernier chapitre consulté globalement (`prisme_last_chapter`, pilule « Reprendre » sur l'accueil) et par niveau (`prisme_last_chapter_by_level`, réouverture automatique du dernier chapitre de la classe).

---

## 5. Quiz interactifs, Flashcards et Méthodes

### 5.1. Quiz (`public/data/quizzes/<niveau>-<slug>.json`)
- **Découpage par savoir-faire (`subthemes`)** + **Bilan mélangé** (`nombreQuestionsSerie`, 12 par défaut).
- **Mélange systématique** : les questions d'un sous-thème sont mélangées à chaque lancement (avec tirage sans remise sur les sous-thèmes de plus de 15 questions et rotation garantie de la première question), et les choix QCM sont mélangés à chaque affichage.
- **Types de questions** : `"qcm"` (4 choix), `"vrai-faux"` (booléen), `"numerique"` (entier ou nombre décimal signé en `inputMode="decimal"`, acceptant `,` et `.` avec tolérance `1e-9` pour l'équivalence `4,8` / `4,80` et affichage français avec virgule ; l'option facultative `"autoriserNegatif": true` au niveau du quiz ou de la question affiche un bouton discret `+/−` sans trahir le signe attendu), `"fraction"` (saisie empilée numérateur / dénominateur en `inputMode="numeric"`, comparaison exacte par `BigInt`, option `"irreductible": true` avec diagnostic dédié si la fraction est égale mais encore simplifiable), `"droite-graduee"` (exercice interactif SVG natif via `public/js/interactive.js` : placement au clic, au glisser Pointer Events, aux boutons `← −1 cran` / `+1 cran →` et aux flèches `←` / `→`, sans jamais afficher la coordonnée avant validation, puis correction visuelle verte/rouge et formatage décimal français dans le bilan des erreurs) et `"geometrie-outils"` (atelier de géométrie SVG natif via `public/js/geo-tools.js`, structuré par modes extensibles `"perpendiculaire"` — équerre semi-transparente déplaçable/orientable/retournable testant les deux côtés de l'angle droit — et `"parallele"` — guidage en 2 étapes : pose sur $(d)$ → règle verrouillée → glissement 1D jusqu'au point cible — intégré notamment dans le 4e sous-thème *Construire avec l'équerre et la règle* de 6e CH. 04), avec `"calculatrice": true | false` explicite, formules KaTeX et schémas SVG inline (**cliquables/touchables pour agrandir** en plein écran dans Quiz et Flashcards).
- **Bilan pédagogique** : bouton **« Refaire mes erreurs (N) »** en 1 clic (avec remélange des choix QCM), et passerelle **« Revoir les vidéos de méthode / Réviser les flashcards »** ouvrant la modale correspondante *par-dessus* le bilan avec bouton retour `←` pour reprendre ensuite ses erreurs sans perdre la session.
- **Progression basée sur la réussite & réinitialisation** : la micro-barre de progression du chapitre, la coche verte « Chapitre révisé » et la jauge de l'encart Quiz (style `.is-done` vert à 100 %) ne progressent qu'avec les questions réellement réussies (`prisme_quiz_mastered_<id>`), tandis que `prisme_quiz_tested_<id>` et `prisme_quiz_seen_<id>` pilotent la pioche sans remise et le bilan. Dès qu'une progression existe, un bouton discret **« Réinitialiser »** (confirmation en deux clics `Confirmer ?` sur 4 s) sur l'accueil du quiz permet d'effacer toutes les clés `localStorage` du chapitre.
- **Clés `localStorage`** : `prisme_quiz_mastered_<id>`, `prisme_quiz_tested_<id>`, `prisme_quiz_seen_<id>`, `prisme_quiz_total_<id>`, `prisme_quiz_subscores_<id>`, `prisme_quiz_subseen_<id>_<subthemeId>`.

### 5.2. Flashcards (`public/data/flashcards/<niveau>-<slug>.json`)
- Cartes recto/verso avec retournement 3D, schémas SVG (`svgRecto` / `svgVerso`), encart *Astuce* ou *Exemple*, et tri actif **« À revoir » / « Je maîtrise »** (clavier `Espace`, `←`, `→` sur ordinateur ; geste tactile *swipe* sur mobile).
- **Clés `localStorage`** : `prisme_flashcards_mastered_<id>`, `prisme_flashcards_total_<id>`.

### 5.3. Méthodes (`methods` dans `public/data/ressources.json`)
- Regroupement optionnel par sous-sections (`"group"`).
- **Zéro entrée vide** : seules les entrées dotées d'une URL `http(s)://` valide sont affichées ; un chapitre sans URL valide n'affiche pas la rubrique Méthodes.

---

## 6. Service Worker hors-ligne (`public/sw.js`)

- **Network-First** pour le HTML, CSS, JS et JSON (garantit la fraîcheur dès qu'il y a du réseau, avec repli cache hors connexion).
- **Cache-First** pour les polices locales, icônes et l'intégralité des **20 polices KaTeX `.woff2`**.
- **Préchargement automatique** de tous les fichiers JSON de `flashcards` et `quiz` référencés dans `ressources.json` afin de permettre la révision hors-ligne sur téléphone.
- **Exclusion volontaire des `.pdf`** pour ne pas saturer le stockage local des smartphones (les PDF téléchargés restent accessibles dans les fichiers de l'appareil).

---

## 7. Calculatrice scientifique collège intégrée aux quiz (`public/js/calculator.js`)

Une calculatrice scientifique complète de niveau collège (6e à 3e), codée en **100 % JavaScript natif** (zéro bibliothèque externe, zéro `eval()` / `new Function()`), est intégrée exclusivement à la modale Quiz.

### 7.1. Condition d'affichage et cycle de vie
- **Autorisation question par question** : le bouton `Calculatrice` n'apparaît que lorsque `question.calculatrice === true` (ou à défaut `quiz.calculatrice === true`). Aucun bouton global ailleurs sur le site.
- **Masquage automatique** : dès que l'élève passe à une question où la calculatrice n'est pas autorisée, la fenêtre se ferme et se masque automatiquement.
- **Historique persistant et réinitialisation** : l'historique (jusqu'aux 20 derniers calculs) reste conservé pendant la session de quiz (et peut être vidé via `Vider`, double-clic sur `AC`/`annul`, `SECONDE`/`2nde + AC/annul`, ou `C` sur TI). Il est entièrement réinitialisé à la fermeture du quiz, au retour au hub ou sur l'écran Bilan.

### 7.2. Écran multi-lignes & réutilisation des résultats
- **Barre d'état** : témoin **`SECONDE`** / **`2nde`** (allumé lorsqu'une fonction secondaire est armée pour le prochain appui), plus un bouton discret `Vider`. Les fonctions trigonométriques travaillent toujours en degrés (programme du collège).
- **Zone d'historique défilable** (3 à 4 lignes visibles d'un coup, scroll sur les 20 derniers calculs) : expression à gauche, résultat aligné à droite (pratique pour la réciproque de Pythagore : `7,5² = 56,25` puis `4,5² + 6² = 56,25` restent lisibles ensemble).
- **Réutilisation rapide** : touche **`Rép` / `rép`** et **clic sur une ligne d'historique** pour injecter directement le résultat dans la saisie active (ou recharger une expression en erreur).

### 7.3. Double disposition fidèle `Casio` / `TI` (mémorisée en local)
- **Sélecteur segmenté `Casio` | `TI`** dans la barre de titre (sans conflit avec le glisser-déposer), mémorisé dans `localStorage` sous la clé **`prisme_calc_model`** (`"casio"` par défaut, `"ti"` sinon). Le changement de modèle conserve l'historique et la ligne active.
- **Libellés secondaires au-dessus des touches** : chaque fonction secondaire est affichée juste au-dessus de sa touche dans la couleur de la touche secondaire, et s'arme pour un seul appui avant de se désactiver automatiquement.
- **Style Casio** (inspiré fx-92+ Collège — boîtier vert menthe doux / menthe sombre en dark mode, touches pilules, **`SECONDE`** bleu) :
  - 2 lignes scientifiques (6 colonnes) : `SECONDE`, `□/□`, `√`, `xʸ`, `x²`, `Rép` / `(-)`, `sin` (`sin⁻¹`), `cos` (`cos⁻¹`), `tan` (`tan⁻¹`), `(`, `)`.
  - 4 lignes pavé principal (5 colonnes) : `7` (`π`), `8`, `9`, `⌫`, `AC` (`Hist.`) / `4`, `5`, `6`, `×` (`Rép`), `÷` (`⊢`) / `1`, `2`, `3`, `+`, `−` (`(-)`) / `0`, `,`, `×10ˣ`, **`FORMAT`** (bascule immédiate en 1 clic fraction ⇔ décimal), **`EXE`**.
- **Style TI** (inspiré TI-Collège Plus Solaire — façade bleu marine, touches scientifiques turquoise, `2nde` et pavé `0–9 , (-)` blancs en clair / ardoise sombre en mode sombre, colonne d'opérateurs droite bleu marine) :
  - Grille uniforme 5 colonnes × 7 lignes : `2nde`, `n/d`, `×10ⁿ`, `suppr`, `annul` (`hist.`) / `π`, `sin` (`arcsin`), `cos` (`arccos`), `tan` (`arctan`), `÷` (`⊢`) / `xⁿ`, `%`, `(`, `)`, `×` / `x²` (`√` uniquement via `2nde + x²`), `7`, `8`, `9`, `−` / `x³`, `4`, `5`, `6`, `+` / `rép`, `1`, `2`, `3`, **`◄  ►`** (flèches SVG espacées, bascule immédiate fraction ⇔ décimal) / `C` (vider historique), `0`, `,`, `(-)` (`rép`), **`entrer =`**.

### 7.4. Moteur mathématique rigoureux (descente récursive + rationnels exacts `BigInt`)
- **Priorités opératoires strictes** : parenthèses, puissances associatives à droite (`2^3^2 = 512`), carré `²`, cube `³`, pourcentage postfixe `%` (`25% = 0,25`, `80 × 25% = 20`), signes unaires (`-3² = -9` vs `(-3)² = 9`), **notation scientifique serrée `×10^`** (token dédié `sci10` lié plus fortement que `×` et `÷` : `1×10^6 ÷ 2×10^3 = 500`, `2×10^-3 = 0,002`, `-2×10^3 = -2000`, `(2×10^3)² = 4000000`, tandis que `6 ÷ 2 × 10^3 = 3000`), multiplications/divisions, additions/soustractions.
- **Multiplication implicite** : `2π`, `3(4+5)`, `(2+3)(4+1)`, `2√(9)`, `2Rép`, `3cos(60)`.
- **Arithmétique exacte sans erreur IEEE 754** : rationnels irréductibles `BigInt` (`0,1 + 0,2 = 0,3`, `5,2² = 27,04 ⇔ 676/25`, `2/3 + 1/6 = 5/6 ⇔ 0,8333333333`).
- **Trigonométrie en degrés avec valeurs remarquables exactes** : `cos(60) = 0,5`, `cos(90) = 0`, `arccos(0,5) = 60`, `tan(90)` → `Domaine invalide`.
- **Division euclidienne (`⊢`)** : `17 ⊢ 5` → `Q = 3 ; R = 2` (entiers positifs uniquement, diviseur non nul).
- **Erreurs propres en français** : `Division par 0`, `Erreur de syntaxe`, `Domaine invalide`, `Résultat hors limite` (jamais `NaN` ni `Infinity`).

### 7.5. Ergonomie ordinateur et mobile
- **Ordinateur (`>= 640px`)** : fenêtre flottante compacte (`348px`), déplaçable à la souris via sa barre de titre (*Pointer Events*, poignée 6 points, curseur `grab`/`grabbing`) avec butée stricte dans le viewport (y compris au redimensionnement). Le clavier physique pilote la calculatrice tant qu'aucun champ `<input>` / `<textarea>` du quiz n'a le focus.
- **Mobile / iPhone (`< 640px`)** : tiroir ancré en bas d'écran (*bottom sheet*) sans glisser-déposer instable, repliable/dépliable en un tap et respectant `env(safe-area-inset-bottom)` et la barre inférieure Safari iOS.
