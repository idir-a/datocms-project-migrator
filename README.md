# datomig — migration de contenu DatoCMS entre projets

CLI Node pour **exporter** le schéma, les records et les assets d'un projet DatoCMS,
puis les **importer dans un sandbox isolé** d'un autre projet — sans toucher au
contenu existant de la cible (le `primary` reste intact).

---

## Sommaire

1. [Le principe en 30 secondes](#le-principe-en-30-secondes)
2. [Prérequis](#prérequis)
3. [Installation](#installation)
4. [Étape 1 — récupérer les deux tokens d'API](#étape-1--récupérer-les-deux-tokens-dapi)
5. [Étape 2 — les exporter dans le terminal](#étape-2--les-exporter-dans-le-terminal)
6. [Étape 3 — lancer la migration](#étape-3--lancer-la-migration)
7. [Étape 4 — vérifier puis promouvoir](#étape-4--vérifier-puis-promouvoir)
8. [Les trois commandes en détail](#les-trois-commandes-en-détail)
9. [À quoi ressemble l'artefact d'export](#à-quoi-ressemble-lartefact-dexport)
10. [Ce que fait l'import, étape par étape](#ce-que-fait-limport-étape-par-étape)
11. [Dépannage](#dépannage)
12. [Tests](#tests)
13. [Limites connues](#limites-connues)

---

## Le principe en 30 secondes

```
Projet SOURCE ──(datomig export)──▶  dossier sur disque  ──(datomig import)──▶  Projet CIBLE
 (lecture)                            schéma + records                          sandbox dédié
                                      + binaires d'assets                       (le primary est intact)
```

- L'**export** lit le projet source et écrit tout dans un dossier local (inspectable,
  versionnable, réutilisable).
- L'**import** crée un **nouvel environnement sandbox** dans le projet cible (forké du
  `primary`) et y recrée le schéma, les assets et les records. **Rien n'est écrit dans
  le `primary` de la cible.**
- Vous inspectez le sandbox dans DatoCMS, puis vous le **promouvez** manuellement si
  tout est correct.

---

## Prérequis

- **Node.js ≥ 18** (la CLI utilise `fetch` natif).
- Accès à **deux projets DatoCMS** : la source (lecture) et la cible (écriture).
- Sur la cible, le droit de **créer des environnements** (plan DatoCMS le permettant).

---

## Installation

```bash
git clone <ce-repo> && cd datocms-addon
npm install
npm run build      # compile vers dist/
```

Après build, la CLI s'invoque via `node dist/cli.js <commande>`.

> Astuce : pour la lancer comme `datomig` directement, faites `npm link` (crée un lien
> global), ou utilisez `npm run dev -- <commande>` en développement (exécute le TypeScript
> sans build via `tsx`).

Vérifiez que tout répond :

```bash
node dist/cli.js --help
```

---

## Étape 1 — récupérer les deux tokens d'API

Dans **chaque** projet DatoCMS : **Settings → API tokens**.

- **Projet source** : un token avec accès en **lecture** au contenu et au schéma
  (le token « Read-only API token » convient, ou un token CMA complet).
- **Projet cible** : un token avec accès en **écriture** (CMA complet), car la CLI doit
  créer un environnement, des models, des champs, des assets et des records.

> ⚠️ Ne collez jamais un token directement dans une commande : il resterait dans
> l'historique du shell. La CLI les lit **uniquement** via des variables d'environnement.

---

## Étape 2 — les exporter dans le terminal

```bash
export DATOCMS_SOURCE_API_TOKEN="le-token-du-projet-source"
export DATOCMS_TARGET_API_TOKEN="le-token-du-projet-cible"
```

Ces variables ne valent que pour la session de terminal courante. La CLI ne les écrit
jamais sur disque (le `manifest.json` ne contient que l'id du projet, pas le token).

> Dans une session Claude Code, vous pouvez aussi lancer ces commandes en les préfixant
> par `!` pour qu'elles s'exécutent dans la session.

---

## Étape 3 — lancer la migration

Le plus simple : **une seule commande** qui enchaîne export puis import.

```bash
node dist/cli.js migrate --sandbox migration-2026-06
```

Cela :
1. exporte le projet source dans un dossier `export-<horodatage>/` (créé automatiquement) ;
2. crée le sandbox `migration-2026-06` dans le projet cible (fork du `primary`) ;
3. y importe schéma, assets et records.

Vous suivez la progression en direct sur le terminal :

```
▶ Export depuis l'environnement « primary » vers /…/export-2026-06-23T…
▶ Schéma (item types, fieldsets, champs)
  ✓ 12 item types, 3 fieldsets, 84 champs
▶ Uploads (métadonnées + binaires)
  ✓ 57 uploads
▶ Records (avec blocs imbriqués)
  ✓ 240 records
▶ Fork de « main » vers le sandbox « migration-2026-06 »
  ✓ Sandbox « migration-2026-06 » prêt
▶ Schéma : item types
  ✓ 12 item types créés, 0 réutilisés
…
▶ Records : passe 1/2 — création (240)
▶ Records : passe 2/2 — résolution des références
▶ Records : publication (180)
▶ Import terminé dans le sandbox « migration-2026-06 »
```

### Variante en deux temps

Utile pour inspecter ou conserver l'artefact, ou rejouer l'import plusieurs fois :

```bash
# 1) Export seul (réutilisable)
node dist/cli.js export --out ./export-projet

# 2) Import depuis l'artefact
node dist/cli.js import --in ./export-projet --sandbox migration-2026-06
```

---

## Étape 4 — vérifier puis promouvoir

1. Ouvrez DatoCMS sur le **projet cible**.
2. En haut, basculez d'environnement et sélectionnez le sandbox (`migration-2026-06`).
3. Vérifiez models, records et médias.
4. Si tout est bon, **promouvez** le sandbox en `primary` depuis
   **Settings → Environments** (ou gardez-le comme environnement de travail). Cette
   promotion est une action manuelle dans DatoCMS — `datomig` ne la fait pas pour vous,
   par sécurité.

Si quelque chose ne va pas, relancez l'import dans un sandbox tout neuf (voir `--force`
ci-dessous) sans aucun impact sur le `primary`.

---

## Les trois commandes en détail

### `export`
Exporte un projet source vers un dossier.

| Option            | Obligatoire | Description                                         |
| ----------------- | ----------- | --------------------------------------------------- |
| `-o, --out <dir>` | oui         | Dossier de sortie de l'artefact.                    |
| `-e, --env <id>`  | non         | Environnement source à lire (défaut : le `primary`).|

```bash
node dist/cli.js export --out ./export-projet --env primary
```

### `import`
Importe un artefact dans un sandbox **dédié** du projet cible.

| Option                 | Obligatoire | Description                                              |
| ---------------------- | ----------- | -------------------------------------------------------- |
| `-i, --in <dir>`       | oui         | Dossier de l'artefact à importer.                        |
| `-s, --sandbox <name>` | oui         | Nom du sandbox à créer dans la cible.                    |
| `--force`              | non         | Détruit et recrée le sandbox s'il existe déjà.           |

```bash
node dist/cli.js import --in ./export-projet --sandbox migration-2026-06 --force
```

### `migrate`
Raccourci : `export` puis `import` en une fois.

| Option                  | Obligatoire | Description                                            |
| ----------------------- | ----------- | ------------------------------------------------------ |
| `-s, --sandbox <name>`  | oui         | Nom du sandbox cible à créer.                          |
| `-e, --env <id>`        | non         | Environnement source (défaut : `primary`).             |
| `-w, --work-dir <dir>`  | non         | Dossier de l'artefact intermédiaire (défaut : auto).   |
| `--force`               | non         | Détruit et recrée le sandbox s'il existe déjà.         |

```bash
node dist/cli.js migrate --sandbox migration-2026-06 --work-dir ./export-projet
```

> `--version`, `-h/--help` (global ou par commande) sont disponibles partout :
> `node dist/cli.js import --help`.

---

## À quoi ressemble l'artefact d'export

```
export-projet/
  manifest.json                 # projet/env source, locales, compteurs, version du format
  schema/item_types.json        # models
  schema/fieldsets.json         # groupes de champs
  schema/fields.json            # champs (avec validators)
  items/items.json              # records, blocs imbriqués inclus
  uploads/uploads.json          # métadonnées des assets (alt, titre, tags…)
  uploads/files/<id>-<nom>      # binaires téléchargés → import possible hors-ligne
```

C'est du JSON lisible : vous pouvez l'inspecter, le committer, ou le diff entre deux exports.

---

## Ce que fait l'import, étape par étape

Ordre strict, avec remap des ids source → cible à chaque étape :

1. **Fork** du `primary` cible → sandbox isolé (le `primary` n'est jamais modifié).
2. **Locales** : le sandbox reçoit au moins les locales de la source.
3. **Schéma** : item types → fieldsets → champs (validators remappés). Si un item type
   existe déjà (même `api_key`) dans le sandbox forké, il est **réutilisé**, pas dupliqué.
4. **Uploads** : ré-upload (binaire local sinon URL), puis métadonnées réappliquées.
5. **Records — 2 passes** : création avec les champs de référence vidés, puis `update`
   complet qui remappe liens, uploads et **blocs imbriqués** (modular content, single
   block, structured text). Ce double passage absorbe les références circulaires entre
   records.
6. **Publication** des records qui étaient publiés à la source.

---

## Dépannage

| Message / symptôme                                                   | Cause & solution                                                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `Variable d'environnement manquante : DATOCMS_SOURCE_API_TOKEN`      | Le token n'est pas exporté dans la session. Refaites l'[étape 2](#étape-2--les-exporter-dans-le-terminal). |
| `L'environnement « … » existe déjà dans le projet cible`             | Choisissez un autre nom de sandbox, ou ajoutez `--force` pour le recréer.                         |
| `Aucune correspondance itemType/field/item pour l'id source …`       | L'artefact est incomplet ou modifié à la main. Refaites un `export` propre.                       |
| `Publication impossible pour le record … (validations ?)`            | Un record ne passe pas les validations à la publication ; il reste en **brouillon** dans le sandbox. À corriger dans DatoCMS. |
| Trop d'erreurs réseau / 429                                          | Le client CMA réessaie automatiquement ; relancez la commande si besoin (l'import dans un sandbox neuf est rejouable). |

Pour une trace complète en cas d'erreur :

```bash
DATOMIG_DEBUG=1 node dist/cli.js migrate --sandbox migration-2026-06
```

---

## Tests

```bash
npm test                 # unitaires : remap d'ids, réécriture des références/blocs (zéro réseau)
npm run test:integration # bout-en-bout sur de vrais projets (requiert les 2 tokens ; crée puis détruit un sandbox)
```

---

## Limites connues (hors périmètre MVP)

- **Non migrés** : webhooks, rôles/permissions, plugins tiers, build triggers.
- Les champs lien **requis** peuvent gêner la passe 1 si le projet n'utilise pas la
  validation à la publication (les records sont créés en brouillon).
- Les références de validators entre champs de **types différents** ne sont pas
  garanties (le cas courant `slug` → `title_field` du même type est géré).
