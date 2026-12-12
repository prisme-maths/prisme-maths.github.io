# Spécification — Maths Twinger

Site web 100 % statique (HTML5, CSS3, JavaScript vanilla, zéro build, zéro requête externe) destiné à l'hébergement des ressources de mathématiques de collège sur **La Forge de l'Éducation nationale** (`forge.apps.education.fr`) via GitLab Pages sous `/maths-twinger/`.

---

## 1. Inventaire actuel de `public/pdfs/`

L'analyse récursive de `public/pdfs/` recense **11 fichiers PDF** répartis sur 3 niveaux :

| Niveau | Chapitre (dossier) | Fichiers détectés | Type proposé |
| :--- | :--- | :--- | :--- |
| **6e** (`6eme`) | `ch03-nombres-decimaux` | `activite-coffre-fort.pdf` (301 Ko)<br>`activite-coffre-fort-experts.pdf` (176 Ko) | Activités<br>Activités |
| **6e** (`6eme`) | `ch04-paralleles-perpendiculaires` | `leçon.pdf` (211 Ko)<br>`fiche-exercices-1.pdf` (179 Ko)<br>`fiche-exercices-2.pdf` (217 Ko) | Cours<br>Exercices<br>Exercices |
| **5e** (`5eme`) | `ch03-diviseurs-fractions` | `leçon.pdf` (153 Ko)<br>`fiche-comparaison-fractions.pdf` (111 Ko) | Cours<br>Exercices |
| **5e** (`5eme`) | `ch04-proportionnalite` | `leçon.pdf` (290 Ko) | Cours |
| **4e** (`4eme`) | `ch03-divisibilite-nombres-premiers` | `leçon.pdf` (173 Ko) | Cours |
| **4e** (`4eme`) | `ch04-reciproque-pythagore` | `activité-introduction.pdf` (190 Ko)<br>`leçon.pdf` (153 Ko) | Activités<br>Cours |
| **3e** (`3eme`) | *(dossier vide / absent)* | *Aucun PDF* → 2 chapitres fictifs clairement marqués (`Exemple`) couvrant les 5 types de documents | Exemple |

> **Point de vigilance technique (accents macOS vs GitLab Pages / Linux)**  
> Les fichiers `leçon.pdf` et `activité-introduction.pdf` utilisent actuellement un encodage Unicode **NFD** (caractères accentués décomposés par macOS : `c` + cédille, `e` + accent aigu). Sur Linux (GitLab Pages), une différence NFD/NFC entre le système de fichiers et le JSON provoque des erreurs `404`.
> - **Option recommandée** : renommer ces fichiers en ASCII sans accent (`lecon.pdf`, `activite-introduction.pdf`) pour garantir une portabilité absolue entre macOS, Git et GitLab Pages (les titres affichés sur le site restent bien accentués : « Leçon », « Activité d'introduction »).
> - **Option alternative** : conserver les noms actuels tels quels (en les encodant soigneusement dans `ressources.json`).  
> *Merci d'indiquer votre préférence lors de la validation.*

---

## 2. Arborescence du dépôt

Tous les fichiers servis vivent dans `public/` avec uniquement des chemins relatifs (`./...` dans le HTML/JS, `../...` dans le CSS).

```text
maths-twinger/
├── .gitlab-ci.yml                  # Déploiement GitLab Pages (dossier public/ sur la branche par défaut)
├── .gitignore                      # Ignore .DS_Store et fichiers temporaires
├── SPEC.md                         # Présente spécification
└── public/
    ├── index.html                  # Point d'entrée sémantique unique
    ├── css/
    │   ├── tokens.css              # Variables CSS (couleurs, typo, espacements, courbes d'animation)
    │   ├── layout.css              # Reset, typographie locale (@font-face), mise en page mobile-first
    │   └── components.css          # Onglets + sliding pill, filtres, cartes, tiroir PDF, animations
    ├── js/
    │   ├── app.js                  # État, routage hash (#6eme…), localStorage, recherche & filtres
    │   ├── render.js               # Rendu DOM modulaire, badges, animations échelonnées, icônes SVG inline
    │   └── preview.js              # Tiroir latéral d'aperçu PDF (desktop) & gestion clavier (Échap, /)
    ├── data/
    │   └── ressources.json         # Source unique de vérité pour les niveaux, chapitres et fiches PDF
    ├── assets/
    │   └── fonts/                  # Polices locales .woff2 (latin + latin-ext, zéro requête externe)
    │       ├── newsreader-*.woff2
    │       ├── inter-*.woff2
    │       └── jetbrains-mono-*.woff2
    └── pdfs/
        ├── 6eme/
        ├── 5eme/
        ├── 4eme/
        └── 3eme/                   # Prêt à recevoir vos futurs PDF
```

---

## 3. Structure de `public/data/ressources.json`

Conçu pour être édité directement à la main sans jamais toucher au HTML :

```json
{
  "niveaux": [
    {
      "id": "6eme",
      "label": "6e",
      "nomComplet": "Sixième",
      "chapitres": [
        {
          "numero": "03",
          "titre": "Nombres décimaux",
          "motsCles": ["décimaux", "numération", "énigme", "coffre-fort"],
          "documents": [
            {
              "titre": "Activité — Le coffre-fort",
              "type": "activite",
              "fichier": "./pdfs/6eme/ch03-nombres-decimaux/activite-coffre-fort.pdf",
              "taille": "301 Ko"
            },
            {
              "titre": "Activité — Le coffre-fort (parcours experts)",
              "type": "activite",
              "fichier": "./pdfs/6eme/ch03-nombres-decimaux/activite-coffre-fort-experts.pdf",
              "taille": "176 Ko"
            }
          ]
        }
      ]
    },
    {
      "id": "3eme",
      "label": "3e",
      "nomComplet": "Troisième",
      "chapitres": [
        {
          "numero": "01",
          "titre": "Théorème de Thalès",
          "exemple": true,
          "motsCles": ["thalès", "géométrie", "agrandissement", "réduction"],
          "documents": [
            {
              "titre": "Cours — Théorème de Thalès et réciproque",
              "type": "cours",
              "fichier": "",
              "exemple": true
            }
          ]
        }
      ]
    }
  ]
}
```

- **Valeurs normalisées de `type`** : `"cours"`, `"activite"`, `"exercice"`, `"corrige"`, `"evaluation"`.
- **Champs optionnels** : `motsCles` (enrichit la recherche instantanée), `taille` (affichée discrètement en police monospace), `exemple` (affiche un marqueur explicite « Exemple — document à ajouter » pour les entrées fictives de 3e et évite tout lien cassé).

---

## 4. Direction artistique & palette chromatique

Esthétique éditoriale suisse / papier de qualité, en harmonie avec la typographie LaTeX : aucune couleur fluo, aucun dégradé décoratif, aucun emoji.

### Surfaces, bordures et encres

| Rôle | Variable CSS | Valeur |
| :--- | :--- | :--- |
| Fond principal (papier blanc cassé) | `--bg-paper` | `#F9F8F6` |
| Surface de carte | `--bg-surface` | `#FFFFFF` |
| Surface secondaire / survol / barre | `--bg-subtle` | `#F2F0EC` |
| Bordure fine par défaut | `--border-subtle` | `#E6E4DF` |
| Bordure active / survol | `--border-strong` | `#CFCBC2` |
| Texte principal (encre profonde) | `--ink-primary` | `#161615` |
| Texte secondaire | `--ink-secondary` | `#5C5B57` |
| Métadonnées / légendes | `--ink-muted` | `#87857E` |

### Couleurs d'accent par niveau (utilisées avec retenue : pastille, bordure active, indicateur)

| Niveau | Teinte | Accent principal | Fond subtil | Bordure douce |
| :--- | :--- | :--- | :--- | :--- |
| **6e** | Bleu ardoise | `#2E5A78` | `#EDF3F7` | `#C7DAE6` |
| **5e** | Vert sauge profond | `#2D6352` | `#ECF4F1` | `#C3DDD4` |
| **4e** | Terracotta | `#9E4730` | `#F8EFEA` | `#E6CAC1` |
| **3e** | Prune sombre | `#613B5C` | `#F4EEF3` | `#DBC8D8` |

### Badges de type de document

Badges typographiques sobres (petites capitales/monospace net, bordure `1px`, contraste WCAG AA) :
- **Cours** : fond teinté de l'accent du niveau courant + texte accent (identifie immédiatement la leçon).
- **Activités**, **Exercices**, **Corrigés**, **Évaluations** : badges neutres/encres minérales très discrets (`#F4F3EF` / `#52504B` avec point indicateur discret) afin de préserver la lisibilité éditoriale.

---

## 5. Typographie (100 % locale `.woff2`)

Toutes les polices seront téléchargées en `.woff2` (`latin` + `latin-ext` pour les caractères français : `é`, `è`, `ç`, `ê`, `œ`, `« »`) dans `public/assets/fonts/` :

1. **Titres éditoriaux** : **Newsreader** (`400`, `500`, `600`, + italique `400`) — titre « Maths Twinger » et titres de chapitres. Écho naturel à la rigueur typographique de Computer Modern / LaTeX.
2. **Interface & lecture** : **Inter** (`400`, `500`, `600`) — navigation, filtres, intitulés de documents, champ de recherche.
3. **Numérotation & métadonnées** : **JetBrains Mono** (`400`, `500`) — numéros de chapitres (`CH. 03`), compteurs de fiches, raccourcis clavier (`/`, `Échap`), tailles de PDF.

---

## 6. Interactions, animations & ergonomie (Mobile-first)

- **En-tête minimaliste** : titre *Maths Twinger* + sous-titre *Mathématiques — Collège* + champ de recherche instantanée (filtre sur titre de chapitre, titre de document, mots-clés et type ; raccourci `/` sur ordinateur, `Échap` pour vider). Si aucun résultat n'est trouvé dans le niveau courant mais qu'il en existe dans d'autres niveaux, un bandeau discret permet de basculer directement vers le niveau concerné.
- **Navigation par niveau (`6e`, `5e`, `4e`, `3e`)** :
  - Indicateur coulissant animé (*sliding pill*) avec courbe `cubic-bezier(0.16, 1, 0.3, 1)`.
  - Synchronisation avec le hash d'URL (`#6eme`, `#5eme`, `#4eme`, `#3eme`) pour le partage direct aux élèves, avec repli sur le dernier niveau consulté dans `localStorage`.
- **Filtres par type** : `Tous`, `Cours`, `Activités`, `Exercices`, `Corrigés`, `Évaluations` (avec compteurs discrets par type pour le niveau affiché).
- **Cartes de chapitres & micro-interactions** :
  - Numérotation claire (`CH. 03`, `CH. 04`…) et apparition échelonnée fluide (*staggered fade + translateY(8px)*, 30 ms d'écart) lors des changements de niveau ou de filtre.
  - Au survol d'une fiche : bordure affinée, fond subtil, léger décalage horizontal de l'icône flèche (`3px`).
- **Lecture & téléchargement PDF adaptés au support** :
  - **Ordinateur (`>= 768px`, pointeur fin)** : `Aperçu` ouvre un tiroir latéral (*drawer*) coulissant fluide avec visionneuse `<iframe src="./pdfs/...">`, bouton « Nouvel onglet », bouton « Télécharger » et fermeture au clic extérieur ou via `Échap`. Action directe `Télécharger` également disponible sur la ligne.
  - **Mobile (`< 768px` ou écran tactile)** : `Ouvrir` ouvre le PDF directement dans le lecteur natif du téléphone (`target="_blank" rel="noopener"`) + bouton `Télécharger`.
- **Accessibilité** : respect strict de `@media (prefers-reduced-motion: reduce)`, navigation clavier complète, attributs ARIA (`role="tablist"`, `aria-selected`, `role="dialog"`, `aria-modal`).

---

## 7. Déploiement GitLab Pages (La Forge)

Le fichier `.gitlab-ci.yml` à la racine publiera directement `public/` sur la branche par défaut :

```yaml
pages:
  image: busybox:latest
  script:
    - echo "Publication du site statique Maths Twinger"
  artifacts:
    paths:
      - public
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
```

---

## 8. Séparation « Quiz » (sous-thèmes) et « Méthodes » (vidéos externes)

Afin de garder chaque espace clair et lisible sur ordinateur comme sur iPhone, les **Quiz** (entraînement par savoir-faire + Bilan mélangé) et les **Méthodes** (vidéos externes pas à pas) sont gérés dans deux structures distinctes et indépendantes.

### 8.1. Structure des fichiers de quiz (`public/data/quizzes/<niveau>-<slug>.json`)

Chaque chapitre doté d'un quiz dispose d'un **unique fichier JSON**, référencé depuis `public/data/ressources.json` via `"quiz"`.

```json
{
  "id": "6eme-paralleles-perpendiculaires",
  "niveau": "6eme",
  "chapitreNumero": "04",
  "chapitreTitre": "Droites parallèles et perpendiculaires",
  "nombreQuestionsSerie": 12,
  "subthemes": [
    {
      "id": "notations-geometrie",
      "titre": "Utiliser les notations de géométrie ([AB], (AB), ∈, ∉)",
      "conseil": "Associe chaque objet à sa notation : segment [AB], droite (AB), demi-droite [AB)..."
    }
  ],
  "questions": [
    {
      "id": "par-01",
      "subthemeId": "notations-geometrie",
      "type": "qcm",
      "enonce": "Quelle est la notation exacte de l'objet géométrique représenté ci-dessous ?",
      "choix": ["$[KR]$", "$(KR)$", "$[KR)$", "$(KR]$"],
      "reponse": "$[KR]$",
      "explication": "La ligne s'arrête aux deux extrémités $K$ et $R$ : c'est un segment $[KR]$.",
      "calculatrice": false
    }
  ]
}
```

- **Sous-thèmes (`subthemes`)** : 3 à 6 savoir-faire clairs par chapitre ; chaque question est rattachée à un sous-thème via `"subthemeId"`. Seuls les sous-thèmes possédant au moins une question apparaissent dans la modale Quiz.
- **Types de questions** : `"qcm"` (4 choix mélangés), `"vrai-faux"` (`reponse` booléen), `"numerique"` (`reponse` entier strict), avec `"calculatrice": true | false` explicite. Rendu mathématique KaTeX local (`$...$` / `$$...$$`) et SVG inline autonomes.
- **Vue d'accueil du Quiz** : liste directe des sous-thèmes avec questions (titre, nombre de questions, progression locale `localStorage`, meilleur score) + bloc **« Bilan mélangé »** (`nombreQuestionsSerie` questions équilibrées sans remise, 12 par défaut).
- **Clés `localStorage`** : `prisme_quiz_tested_<id>`, `prisme_quiz_seen_<id>`, `prisme_quiz_total_<id>`, `prisme_quiz_subscores_<id>` (et `prisme_quiz_subseen_<id>_<subthemeId>` si un sous-thème dépasse 15 questions).

### 8.2. Structure dédiée « Méthodes » (`methods` dans `public/data/ressources.json`)

Chaque chapitre de `public/data/ressources.json` peut déclarer un tableau `"methods"` indépendant des quiz (ce qui permet d'ajouter des vidéos de construction à l'équerre/compas ou sur un chapitre sans quiz) :

```json
"methods": [
  {
    "group": "Angles alternes-internes et correspondants",
    "title": "Reconnaître des angles alternes-internes",
    "url": "https://www.youtube.com/watch?v=...",
    "source": "Yvan Monka"
  },
  {
    "title": "Construire une parallèle à la règle et à l'équerre",
    "url": "",
    "source": "Yvan Monka"
  }
]
```

- **Sous-sections optionnelles (`group`)** : lorsque les entrées d'un chapitre comportent un champ `"group"`, la modale **Méthodes** les regroupe automatiquement en sous-sections distinctes avec compteur et numérotation propre ; sans `"group"`, une liste simple est affichée.

- **Règle d'affichage stricte (zéro entrée vide)** :
  - Tant qu'un chapitre ne comporte **aucune URL non vide valide** (`http://` ou `https://`) dans `methods`, l'entrée **Méthodes** n'apparaît pas du tout sur sa carte (ni dans la recherche `⌘K`).
  - Dans la modale dédiée **Méthodes**, seules les entrées dont `"url"` est renseigné sont affichées, sous forme de cartes sobres et confortables au doigt (icône vidéo, numéro, titre du savoir-faire, indication « Vidéo · YouTube · Source » et flèche sortante `↗`).
- **Conformité RGPD stricte** : simples liens externes `target="_blank" rel="noopener noreferrer"` uniquement — **strictement aucune `<iframe>`, aucun lecteur embarqué, aucune miniature YouTube**. Aucune donnée n'est transmise tant que l'utilisateur ne clique pas.

---

## 9. Calculatrice scientifique collège intégrée aux quiz (`public/js/calculator.js`)

Une calculatrice scientifique complète de niveau collège (6e à 3e), codée en **100 % JavaScript natif** (zéro bibliothèque externe, zéro `eval()` / `new Function()`), est intégrée exclusivement à la modale Quiz.

### 9.1. Condition d'affichage et cycle de vie
- **Autorisation question par question** : le bouton `Calculatrice` n'apparaît que lorsque `question.calculatrice === true` (ou à défaut `quiz.calculatrice === true`). Aucun bouton global ailleurs sur le site.
- **Masquage automatique** : dès que l'élève passe à une question où la calculatrice n'est pas autorisée, la fenêtre se ferme et se masque automatiquement.
- **Historique persistant et réinitialisation** : l'historique (jusqu'aux 20 derniers calculs) reste conservé pendant toute la question en cours (et peut être vidé manuellement via le bouton `Vider`, double-clic sur `AC` ou `2nde + AC`). Il est entièrement réinitialisé lorsqu'on ferme la modale Quiz, qu'on revient au hub des sous-thèmes ou qu'on atteint l'écran Bilan.

### 9.2. Écran multi-lignes & réutilisation des résultats
- **Barre d'état** : témoin **`SECONDE`** / **`2nde`** (allumé lorsqu'une fonction secondaire est armée pour le prochain appui), plus un bouton discret `Vider`. Les fonctions trigonométriques travaillent toujours en degrés (programme du collège).
- **Zone d'historique défilable** (3 à 4 lignes visibles d'un coup, scroll sur les 20 derniers calculs) : chaque ligne affiche l'expression calculée à gauche et le résultat aligné à droite (pratique pour la réciproque de Pythagore : `7,5² = 56,25` puis `4,5² + 6² = 56,25` restent lisibles ensemble).
- **Réutilisation rapide** : touche **`Rép`** (insère le dernier résultat calculé) et **clic sur une ligne d'historique** (injecte directement le résultat dans la saisie active, ou recharge l'expression si c'était une erreur).
- **Ligne de saisie active** : police monospace contrastée avec curseur visible et fermeture automatique des parenthèses ouvrantes en fin de ligne.

### 9.3. Double disposition fidèle `Casio` / `TI` (mémorisée en local)
- **Sélecteur segmenté `Casio` | `TI`** dans la barre de titre (sans conflit avec le glisser-déposer), mémorisé dans `localStorage` sous la clé **`prisme_calc_model`** (`"casio"` par défaut, `"ti"` sinon). Le changement de modèle conserve l'historique et la ligne active.
- **Libellés secondaires au-dessus des touches** : comme sur les calculatrices physiques, chaque fonction secondaire (`SECONDE` / `2nde`) est affichée juste au-dessus de sa touche dans la couleur de la touche secondaire, et s'arme pour un seul appui avant de se désactiver automatiquement.
- **Style Casio** (inspiré fx-92+ Collège — boîtier vert menthe doux, touches pilules claires, touche **`SECONDE`** bleue) :
  - 2 lignes scientifiques (6 colonnes) : `SECONDE`, `□/□`, `√`, `xʸ`, `x²`, `Rép` / `(-)`, `sin` (`sin⁻¹`), `cos` (`cos⁻¹`), `tan` (`tan⁻¹`), `(`, `)`.
  - 4 lignes pavé principal (5 colonnes) : `7` (`π`), `8`, `9`, `⌫`, `AC` (`Hist.`) / `4`, `5`, `6`, `×` (`Rép`), `÷` (`⊢`) / `1`, `2`, `3`, `+`, `−` (`(-)`) / `0`, `,`, `×10ˣ`, **`FORMAT`** (bascule immédiate en 1 clic fraction ⇔ décimal), **`EXE`**.
- **Style TI** (inspiré TI-Collège Plus Solaire — façade bleu marine, touches scientifiques turquoise, `2nde` et pavé `0–9 , (-)` blancs en mode clair / ardoise sombre en mode sombre, colonne d'opérateurs droite bleu marine) :
  - Grille uniforme 5 colonnes × 7 lignes : `2nde`, `n/d`, `×10ⁿ`, `suppr`, `annul` (`hist.`) / `π`, `sin` (`arcsin`), `cos` (`arccos`), `tan` (`arctan`), `÷` (`⊢`) / `xⁿ`, `%`, `(`, `)`, `×` / `x²` (`√` uniquement via `2nde + x²`), `7`, `8`, `9`, `−` / `x³`, `4`, `5`, `6`, `+` / `rép`, `1`, `2`, `3`, **`◄  ►`** (flèches espacées, bascule immédiate fraction ⇔ décimal) / `C` (vider historique), `0`, `,`, `(-)` (`rép`), **`entrer =`**.

### 9.4. Moteur mathématique rigoureux (descente récursive + rationnels exacts `BigInt`)
- **Priorités opératoires strictes** : parenthèses, puissances associatives à droite (`2^3^2 = 512`), pourcentage postfixe `%` (`25% = 0,25`, `80 × 25% = 20`), signes unaires (`-3² = -9` vs `(-3)² = 9`), multiplications/divisions, additions/soustractions.
- **Multiplication implicite** : `2π`, `3(4+5)`, `(2+3)(4+1)`, `2√(9)`, `2Rép`, `3cos(60)`.
- **Arithmétique exacte sans erreur IEEE 754** : les nombres décimaux et fractions sont calculés en rationnels irréductibles `BigInt` (`0,1 + 0,2 = 0,3`, `5,2² = 27,04 ⇔ 676/25`, `2/3 + 1/6 = 5/6 ⇔ 0,8333333333`).
- **Trigonométrie en degrés avec valeurs remarquables exactes** : `cos(60) = 0,5`, `cos(90) = 0`, `arccos(0,5) = 60`, `tan(90)` → `Domaine invalide`.
- **Division euclidienne (`⊢`)** : `17 ⊢ 5` → `Q = 3 ; R = 2` (entiers positifs uniquement, diviseur non nul).
- **Messages d'erreur propres en français** : `Division par 0`, `Erreur de syntaxe`, `Domaine invalide`, `Résultat hors limite` (jamais `NaN` ni `Infinity`).

### 9.5. Ergonomie ordinateur et mobile
- **Ordinateur (`>= 640px`)** : fenêtre flottante compacte (`344px`), déplaçable à la souris via sa barre de titre (*Pointer Events*, poignée 6 points, curseur `grab`/`grabbing`) avec butée stricte dans le viewport (y compris au redimensionnement). Le clavier physique pilote la calculatrice tant qu'aucun champ `<input>` / `<textarea>` du quiz n'a le focus.
- **Mobile / iPhone (`< 640px`)** : tiroir ancré en bas d'écran (*bottom sheet*) sans glisser-déposer instable, repliable/dépliable en un tap et respectant `env(safe-area-inset-bottom)` et la barre inférieure Safari iOS.
