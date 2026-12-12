# Cap Scolaire

ERP scolaire tout-en-un (vie scolaire, notes, emploi du temps, ressources, admissions et familles) pour un établissement d’environ 500 élèves, de la PS à la Terminale, avec les parcours **BI** et **BFI**.

## Contenu du dépôt

| Chemin | Rôle |
|---|---|
| `prototype/index.html` + `prototype/design.css` | Prototype cliquable avec le nouveau design. C’est la spécification exécutable, pas du code de production. |
| `prototype/original.html` | Prototype d’origine, conservé tel quel pour référence. |
| `docs/brief.md` | Brief de passation (objectifs, règles métier, ordre de réalisation, questions ouvertes). |
| `docs/stack-proposal.md` | Pile technique proposée, **à valider avant d’écrire l’application réelle**. |
| `docs/design-system.md` | Couleurs, typographie et composants, repris dans l’application réelle. |
| `vercel.json` | Déploiement du prototype en site statique, non indexé par les moteurs de recherche. |

## Lancer le prototype

Ouvrir `prototype/index.html` dans un navigateur. Aucune installation n’est nécessaire. Les données sont fictives et les modifications disparaissent au rechargement.

## Prochaine étape

Valider `docs/stack-proposal.md` et répondre aux questions ouvertes de `docs/brief.md` (section 8), puis démarrer le jalon 1 : socle, dossier élève, santé, absences et appel, avec import CSV.
