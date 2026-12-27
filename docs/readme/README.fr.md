<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — Lancez votre Yarn Loop" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.en.md">English</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bo.md">བོད་ཡིག</a> ·
  <a href="README.mn.md">Монгол</a> ·
  <a href="README.ug.md">ئۇيغۇرچە</a> ·
  <b>Français</b> ·
  <a href="README.th.md">ไทย</a> ·
  <a href="README.eo.md">Esperanto</a> ·
  <a href="README.tr.md">Türkçe</a>
</p>

<br/>

[![Version](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=VERSION)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=CI%20V%C3%89RIF)](https://github.com/Yabuki0707/Yoop/actions)
[![Licence](https://img.shields.io/badge/LICENCE-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Propulsé par Pi](https://img.shields.io/badge/MOTEUR-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Langues](https://img.shields.io/badge/LANGUES-17-6366F1?style=for-the-badge)](#sept-atouts-cl%C3%A9s-sur-le-terrain)

<br/>

[![⚡ Installation rapide](https://img.shields.io/badge/%E2%9A%A1_Installation_rapide-F59E0B?style=for-the-badge&logoColor=black)](#-installation-en-une-commande)
[![🔥 Pourquoi Yoop](https://img.shields.io/badge/%F0%9F%94%A5_Pourquoi_Yoop-18181B?style=for-the-badge)](#-pourquoi-yoop)
[![🧱 Prompts en 6 couches](https://img.shields.io/badge/%F0%9F%A7%B1_Prompts_en_6_couches-18181B?style=for-the-badge)](#1-prompts-modulaires-en-6-couches-fa%C3%A7on-lego-avec-rechargement-%C3%A0-chaud-prompt)
[![🧠 Pensée native](https://img.shields.io/badge/%F0%9F%A7%A0_Pens%C3%A9e_native-18181B?style=for-the-badge)](#2-cha%C3%AEne-de-pens%C3%A9e-en-langue-maternelle--think-clean-pour-pr%C3%A9server-la-puret%C3%A9-de-votre-langue)
[![🪝 Hooks](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks-18181B?style=for-the-badge)](#3-hooks-de-cycle-de-vie-d%C3%A9terministes-hooks)
[![📦 Release v1.0.4](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.0.4-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4)

<br/>

> **Un agent d'écriture indépendant en terminal pour les créateurs libres.**
> **Ni circuits d'approbation bureaucratiques, ni contextes dévorés par des fiches de lore tentaculaires, ni censure, ni édulcoration, ni leçons de morale — façonnez vos idées et vos rêves en vos meilleures œuvres sans devoir d'abord passer dix ans à forger votre plume.**

</div>

---

## 🔥 Pourquoi Yoop

Après des centaines de milliers de mots de fiction écrits avec l'IA, on constate que presque tous les outils du marché finissent dans l'une de ces deux impasses :

| Critère | Plateformes commerciales d'écriture IA (usines à plats préparés) | Pipelines open source lourds (workflows administratifs) | **Yoop (YarnLoop)** |
|---|---|---|---|
| **Processus créatif** | Des centaines de modèles « 3 premiers chapitres en or » qui crachent du contenu standardisé | Impose un « parcours en 9 étapes verrouillées, interdit de passer à la suite sans validation » | **Zéro workflow imposé** : assemblez le vôtre selon le genre et le format |
| **Univers et contexte** | Troncature opaque côté serveur, perte de mémoire sur les longs récits | Oblige à bâtir un wiki, des fiches de personnages et une base d'états avant la première ligne : **le lore dévore tout le contexte** | **L'auteur reste maître du récit** : des notes légères qui poussent selon les besoins, pas de tour d'ivoire |
| **Transparence des prompts** | Boîte noire totale, impossible même de voir le modèle sous-jacent | Des milliers de mots de règles rigides figés dans le pipeline, très pénibles à modifier | **JSON/MD en 6 couches façon Lego avec rechargement à chaud**, rien de caché, aperçu en temps réel |
| **Liberté créative** | Censure stricte + refus moralisateurs à répétition | Verrouillé sur un hôte unique et des dépendances lourdes | **Compatible sans censure avec interrupteurs de débridage** (`/setting` + modules à la carte) : le pouvoir créatif revient à l'auteur |
| **Style et « touche humaine »** | Tournures de traduction mécanique et parfum IA prononcé | Inonde le prompt de mots interdits au point de pousser le modèle à écrire des phrases bancales | **Chaîne de pensée native en 17 langues + nettoyage `/think-clean`** + **scan post-écriture de mots bannis par paliers** |
| **Ouverture et personnalisation** | Code fermé avec double facturation (abonnement + crédits) | Greffé sur un hôte lourd, difficile à adapter | **Open source (MITNC-1.1) + basé sur le moteur léger Pi**, pur TS facile à modifier, avec un Skill externe permettant à une IA de personnaliser Yoop pour vous |

> [!IMPORTANT]
> **Yoop n'est pas conçu pour les « machines à générer des romans en pilote automatique ».**
> Notre conviction tient en une phrase : **protéger le flow du créateur — le Yarn Loop entre l'inspiration et l'histoire.** Nous fournissons des briques pratiques, sans jamais enfermer votre liberté créative dans des règles rigides.

---

## ⚡ Installation en une commande

> Prérequis : **Node.js >= 22.19** (le script vérifie automatiquement la version et installe le moteur sous-jacent Pi `@earendil-works/pi-coding-agent`).
>
> *L'installateur (`install.ps1` / `install.sh`) et les réglages au premier lancement détectent automatiquement la langue du système parmi les 17 langues intégrées (avec repli sur `zh-CN`).*

### Windows (recommandé · une seule ligne PowerShell, sans droits administrateur)

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux (une seule ligne)

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### Pas à l'aise avec le terminal ? Téléchargez l'archive Release

Rendez-vous sur [**Releases v1.0.4**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4) pour télécharger `yoop-v1.0.4.zip`, extrayez l'archive puis double-cliquez simplement sur **`双击安装-Windows.cmd`** pour terminer l'installation.

### Développeurs / installation depuis les sources

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## Sept atouts clés sur le terrain

### 1. Prompts modulaires en 6 couches façon Lego avec rechargement à chaud (`/prompt`)

Toutes les règles sont découpées en fichiers JSON / Markdown indépendants : chaque modification s'applique instantanément sans redémarrer, et vous pouvez prévisualiser le prompt système final assemblé à tout moment :

```mermaid
flowchart LR
    L1["1. Identité<br/>identity.json<br/>(interrupteur sans censure / identité distincte des sous-agents)"]
    L2["2. Socle d'écriture standard<br/>craft-base.json<br/>(monté à la demande, sans contraindre les presets libres)"]
    L3["3. Preset de style principal<br/>Anti-clichés IA / sobre / libre et concis..."]
    L4["4. Briques activables<br/>Pensée native / naturel humain / débridage / mots bannis / variantes"]
    L5["5. Goûts personnels globaux<br/>~/.yoop/prompts/taste.md"]
    L6["6. Thème du projet<br/><projet>/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **Assemblage à la carte selon le contexte** : activez ou désactivez les modules d'un appui sur Espace, et modifiez-les au choix dans l'éditeur intégré au terminal ou dans votre éditeur externe.
- **Écriture sans censure et extension de débridage** : inclut un **interrupteur de débridage de l'identité** (`/setting` bascule l'interface d'extension `identity.json` en un clic) et un module autonome de création sans censure (à cocher dans `/prompt`), ainsi qu'une interface dédiée `subagent-identity.json` pour les sous-agents — finies les leçons de morale et les restrictions thématiques injustifiées, place à l'imagination de la fiction adulte.
- **Une conversation détendue qui connaît la mesure** : lors des échanges informels, l'agent suit votre rythme sans vous ramener de force au travail, sans sermonner ni conclure en dissertation.

---

### 2. Chaîne de pensée en langue maternelle + `/think-clean` pour préserver la pureté de votre langue

> [!TIP]
> **La vérité terrain n°1 de l'écriture intensive avec l'IA** : pour écrire de la fiction dans votre langue, l'IA **doit raisonner dans cette même langue**. Si le modèle réfléchit en anglais avant de répondre, il ne produit qu'une traduction mécanique rigide — tournures calquées, parfum IA écrasant et phrases absurdes.

Yoop apporte une double protection exclusive :
1. **Module de langue maternelle pour la chaîne de pensée** : prend en charge **17 langues** (chinois simplifié/traditionnel, japonais, anglais, coréen, tibétain, mongol, ouïghour, français, etc.), en exigeant du modèle qu'il travaille son ressenti, son rythme et ses dialogues dans la langue cible dès la phase de réflexion.
2. **Nettoyage natif `/think-clean` de la chaîne de pensée** : après plusieurs tours d'écriture, des raisonnements historiques confus finissent par dégrader discrètement la fluidité des chapitres suivants. `/think-clean` (`/think-clean [n]` pour nettoyer les `n` derniers tours, `/think-clean --strip` pour tout vider, ou nettoyage automatique après chaque tour) purge le bruit cognitif **sans casser le fil du dialogue** tout en verrouillant strictement votre langue maternelle — **la pureté de la langue reste intacte, pas une demi-phrase de traduction mécanique ne vient polluer le chapitre suivant**.

---

### 3. Hooks de cycle de vie déterministes (`/hooks`)

Tout ce qui est mécanique revient à des scripts déterministes à zéro token, pas au cerveau du modèle. Désactivés par défaut, ils se gèrent depuis `/hooks` (ajout, activation par Espace, test à blanc, édition interne/externe de `hooks.json` et des scripts `.mjs`) :

- **Bilan de longueur et de rythme après écriture** (`post_write` · rappelle l'IA) : au lieu de spammer sur chaque `.md`, le hook rappelle à l'IA de **vérifier elle-même s'il s'agit bien d'un chapitre narratif** (en ignorant plans, fiches et notes), puis d'appeler `text_stats` selon les règles Fanqie pour rapporter le nombre net de caractères et la distribution moyenne / écart-type des paragraphes.
- **Vérification légère de la ponctuation** (`post_write` · rappelle l'IA) : script pur à zéro token qui détecte guillemets/parenthèses non fermés et ponctuations dupliquées ; totalement silencieux si tout est propre.
- **Alerte sur les modifications Git non commitées** (`turn_end` · **prévient uniquement l'auteur, jamais l'IA**) : n'intervient qu'au-delà du seuil (≥3 fichiers ou ≥80 lignes par défaut, configurable) pour vous inviter à préparer un commit propre, **sans jamais commiter automatiquement à votre place**.
- **Signal sonore / notification de bureau en fin d'écriture** (`turn_end`) : vous alerte automatiquement quand un long chapitre ou un concours de sous-agents se termine.

---

### 4. Scan post-écriture des mots bannis par paliers & diagnostic Fanqie du rythme

- **Mots bannis par paliers après écriture** : au lieu d'entasser des centaines d'interdictions dans le prompt au risque de rendre la prose maladroite, Yoop analyse automatiquement le texte produit selon trois niveaux — **strictement interdit / répété (≥2) / haute fréquence** — avec action configurable (aucune / avertissement / renvoi pour réécriture) et packs prêts à l'emploi anti-tics IA / anti-clichés.
- **Outil intégré `text_stats`** : compte le volume net selon les règles des romans web Fanqie tout en affichant les extrêmes de paragraphes, la moyenne, la variance, l'écart-type et un histogramme personnalisable, pour repérer d'un coup d'œil les « pavés » ou les phrases trop hachées.

---

### 5. Parallélisme et garde-fous pour préserver votre flow

- **Embranchements narratifs et double terminal** : `/branch` crée une nouvelle session sans perte depuis n'importe quel point de l'historique ; `/btw` ouvre un second terminal en un clic pour consulter le lore ou retoucher un autre chapitre. Chaque session possède un identifiant unique et les deux agents peuvent s'envoyer des messages via `send_message`.
- **Variantes parallèles par sous-agents visuels** : l'agent principal prépare le contexte et la liste des fichiers à lire, puis lance des sous-agents en parallèle pour produire 2 à 4 versions candidates à comparer ; trois emplacements indépendants configurent le modèle principal, le modèle des sous-agents et le modèle de secours.
- **Révisions sans stress** : autocomplétion floue `@nomdefichier` dans le projet, **aperçu Diff ligne par ligne rouge/vert** ancré au-dessus du champ de saisie, trois niveaux d'autorisation (lecture seule / confirmation / autonome), `/undo` par point de contrôle de fichier, et **verrou d'empreinte de fichier façon oh-my-pi** (après une retouche manuelle, l'IA n'écrasera jamais vos modifications).

---

### 6. Compétences intégrées prêtes à l'emploi (`/skills`)

Conçues selon le principe de divulgation progressive, sans aucune dépendance externe, déclenchées uniquement à la demande :

- **Bonnes pratiques Yoop (`yoop-best-practices`)** : vous aide à bâtir votre propre flux de travail — en partant du principe qu'un Skill seul n'efface pas le parfum IA d'un modèle. Distingue trois modes selon la puissance de votre modèle (**copilote / autonome / apprenti**), calibre la fermeté des contraintes, rappelle de relire les documents pour éviter la dérive, sépare les idées vives de la fiction des fiches figées et encourage le **tirage multi-versions** façon modèle de diffusion.
- **Écriture par entretien (`oil-write`)** : adapté de [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write) (MIT), sans jamais inventer les idées ni les scènes à la place de l'auteur — pose 1 à 2 questions clés par tour, conserve les échanges bruts selon le besoin (sans créer de fichiers superflus pour les textes courts), fixe d'abord la ligne directrice et le plan, fait reformuler les zones à combler par l'auteur avant la rédaction. Fonctionne aussi bien en **non-fiction** (essais, tutoriels, bilans, longs posts) qu'en **entretien narratif léger** pour histoires/chapitres, en s'appuyant sur `web-search` pour vérifier les sources primaires.
- **Déconstruction de livres (`book-deconstruction`)** : comme un ami lecteur averti doublé d'un éditeur à vos côtés — analyse directement les courts extraits dans la conversation sans créer de fichiers poussiéreux ; choisit la grille adaptée (ossature générale / style, naturel humain + extraits bruts + mesure du rythme via `text_stats` / feuilleton commercial / nouvelle à chute) ; n'active `split-chapters.mjs` (zéro dépendance) pour indexer et prendre des notes par lots que sur les romans longs, afin de synthétiser sans relire tout le livre.
- **Recherche web (`web-search`)** : Tavily en priorité, API DeepSeek Search en secours (signale automatiquement une clé manquante sans jamais inventer de résultats).
- **Audit structurel léger (`novel-structure-audit`)** : l'auteur contrôle son récit, pas de tour d'ivoire de lore imposée ; ne se déclenche que si vous demandez explicitement un contrôle de cohérence, d'indices ou de continuité.

---

### 7. Open source, léger, ultra-modulaire et ouvert aux agents externes

- **Architecture claire en 3 couches en pur TypeScript** (`core → agent → ui`, zéro dépendance runtime tierce, limite stricte de ≤380 lignes par fichier et zéro `any` vérifiée par script), propulsée par le moteur léger Pi sans aucune boîte noire.
- **Mode pipeline non interactif (`-p` / `--print` / `--json`)** et Skill standard destiné aux agents externes ([`external-skill/yoop`](../../external-skill/yoop/SKILL.md)). Tapez `/agent-prompt` dans le terminal pour copier une instruction permettant à Claude Code ou tout autre agent externe d'installer, d'utiliser voire de personnaliser Yoop à votre place.

---

## 📋 Récapitulatif détaillé (cliquer pour déplier)

<details>
<summary><b>⌨️ Aide-mémoire complet des commandes slash (19 commandes principales)</b></summary>

| Commande | Description |
|---|---|
| `/prompt` | Orchestration des prompts en 6 couches (identité / identité sous-agent / socle / preset / modules / goûts / thème du projet / aperçu en direct) |
| `/hooks` | Gestion des hooks de cycle de vie (activer/désactiver / presets / créer / éditer champ par champ / test / édition interne et externe JSON et scripts) |
| `/skills` | Gestion des compétences et appel direct `/skill:<nom>` (entretien d'écriture, déconstruction, recherche web, audit léger, bonnes pratiques) |
| `/model` | Gestion des 18 presets de fournisseurs + bascule indépendante entre modèle principal / sous-agent / secours |
| `/thinking` | Réglage de l'intensité de raisonnement (`off` / `minimal` / `low` / `medium` / `high` / `xhigh`) |
| `/think-clean` | Nettoyage de l'historique natif de chaîne de pensée (`/think-clean [n] [--strip]`) |
| `/mode` | Bascule entre trois niveaux d'autorisation (lecture seule / confirmation / autonome) |
| `/agents` | Affichage et gestion des sous-agents visuels en cours d'exécution |
| `/branch` | Embranchement sans perte vers une nouvelle ligne narrative ou retour arrière pour réécrire |
| `/btw` | Ouvre un nouveau terminal parallèle basé sur le contexte actuel |
| `/resume` | Reprend une session précédente |
| `/undo` | Annule les modifications de la session selon les points de contrôle de fichier |
| `/compact` | Compression de contexte dédiée aux romans |
| `/retry` | Relance la dernière requête échouée (`/retry -f` bascule sur le modèle de secours) |
| `/project` | Change de répertoire de projet ou en crée un nouveau |
| `/setting` | Paramètres globaux (interface en 17 langues, permissions par défaut, affichage de la réflexion, interrupteur de débridage, éditeur externe, etc.) |
| `/agent-prompt` | Génère et copie en un clic le prompt permettant à un agent externe d'installer et d'utiliser le skill yoop |
| `/new` / `/help` / `/quit` | Nouvelle session / aide / quitter (fonctionne aussi avec `Ctrl+Q` ou `Ctrl+D` sur ligne vide ; `Ctrl+C` reste libre pour copier) |

</details>

<details>
<summary><b>🔌 18 fournisseurs de modèles et passerelles intégrés</b></summary>

`DeepSeek` · `MiMo (API/Subscription)` · `MiniMax (API/Subscription)` · `GLM Zhipu (API/Subscription)` · `Alibaba Bailian (CN/Intl/Subscription)` · `Kimi (CN/Intl/Subscription)` · `StepFun` · `OpenRouter` · `SiliconFlow` · `OpenCode Go / Zen` · `Tencent Hunyuan` · `Gemini API` · `Volcengine Ark (API/Plan)` · `Ollama` · `LM Studio` · `Magpie AI Gateway` · `CCSwitch AI Gateway` · `Endpoint personnalisé compatible OpenAI/Anthropic/Gemini`

</details>

<details>
<summary><b>🌍 17 langues prises en charge pour l'interface et la pensée native</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་སྐད (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 Documentation de personnalisation et guides d'architecture</b></summary>

- [Guide de personnalisation (prompts / modules / mots bannis / extension de débridage)](../../docs/customization.md)
- [Architecture et conventions de développement (AGENTS.md)](../../AGENTS.md)
- [Skill Yoop pour agents externes](../../external-skill/yoop/SKILL.md)
- [Journal des modifications (CHANGELOG.md)](../../CHANGELOG.md)

</details>

---

## 📄 Licence

Ce projet est distribué sous la dernière [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`) :
- Pour la grande majorité des créateurs individuels, des communautés open source et des utilisateurs commerciaux respectueux, les mêmes libertés qu'avec la licence MIT s'appliquent (utilisation, modification, distribution et usage commercial gratuits) ;
- Tous les droits sont explicitement réservés vis-à-vis des entités IA qui « capturent des connaissances publiques pour entraîner leurs modèles tout en imposant au public un verrouillage asymétrique ou un accès privilégié ».

---

<div align="center">

**Si Yoop vous a aidé à retrouver le plaisir et le flow de l'écriture, pensez à laisser une ⭐ Star !**

*Lancez votre Yarn Loop.*

</div>
