# MySchool

Vie scolaire, dossiers élèves et familles pour un établissement du réseau **AEFE** (enseignement français à l’étranger) d’environ 500 élèves, de la PS à la Terminale, avec les parcours **BI** et **BFI**. Un seul établissement pour l’instant.

Cinq profils : **Administration · CPE** (appels, absences et retards du jour en indicateurs cliquables ; dossier élève avec changement de classe, spécialités et groupes, notes et bulletins ; classes), **Professeur** (cours du jour, appel, emploi du temps, ses classes), **Élève** (sa journée, son emploi du temps, ses absences, ses bulletins publiés), **Parent** (ses enfants : absences, bulletins publiés, coordonnées, autorisations) et **Comptabilité** (familles et responsables payeurs).

## Lancer en local

```bash
npm install
npm run dev        # http://localhost:3000 — base PGlite en mémoire, données fictives, connexion par profil
npm test           # règles métier + base de démonstration
npm run typecheck
```

Sans `DATABASE_URL`, l’application démarre une base PostgreSQL en mémoire (PGlite), applique les migrations et charge les données fictives : rien n’est conservé entre deux démarrages.

## Variables d’environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | PostgreSQL de production (région Francfort). Absente : base de démonstration en mémoire. |
| `SESSION_PASSWORD` | Clé de chiffrement du cookie de session (32 caractères minimum). Obligatoire en production. |
| `HEALTH_DATA_KEY` | Clé AES-256 (32 octets en base64) des données de santé. Obligatoire avec `DATABASE_URL`. |
| `MYSCHOOL_DEMO` | `1` : écran de connexion par profils fictifs. Ne jamais l’activer avec de vraies données. |

Avec une vraie base : `npm run db:migrate`, puis `npm run db:seed` pour charger la démonstration dans une base vide.

## Contenu du dépôt

| Chemin | Rôle |
|---|---|
| `src/app` | Écrans (Next.js App Router) : connexion, accueil par rôle, absences, emploi du temps, appel, élèves, dossier élève, classes. |
| `src/db/schema.ts`, `drizzle/` | Modèle de données et migrations SQL (un seul établissement ; journal d’audit et consentements en insertion seule). |
| `src/db/seed*.ts` | Données de démonstration fictives et déterministes (~500 élèves, 22 classes, spécialités de lycée en barrettes, notes et appréciations des trimestres 1 et 2). |
| `src/lib/dal.ts`, `src/lib/data/` | Accès aux données : utilisateur vérifié à chaque requête, périmètre par rôle, audit. |
| `src/lib/rules/` | Règles métier testées : appel et absences, moyennes et bulletins, charge de travail, service et remplacements, familles et consentements, matrice d’accès. |
| `public/prototype/` | Prototype cliquable d’origine (spécification), servi sur `/prototype`. |
| `docs/` | Brief, modèle de données (master data), pile, design system, décisions. |

## Où en est-on

Jalon 1 : socle, dossier élève (identité, scolarité, responsables et droits, consentements, groupes, absences et retards), santé à accès restreint et journalisé, classes, emploi du temps, appel (par séance au second degré, par demi-journée au premier degré), tableau de bord vie scolaire (appels du jour, absences et retards, justificatifs, seuil de signalement). 

Jalon 2 (CPE) : indicateurs du jour cliquables (appels, absents, retards, professeurs) ; dossier élève en onglets **Scolarité** (changement de classe à une date d’effet, spécialités de 1re et Terminale par barrette, LV2, clubs et options, historique), **Notes** (saisie et correction par évaluation, moyennes par matière et générale) et **Bulletins** (appréciations, avis du conseil, validation, publication aux familles, correction par nouvelle version). Les appels, l’emploi du temps et les moyennes suivent les changements de classe et de groupe à partir de leur date d’effet.

Suite : saisie des notes par les professeurs, publication des bulletins par classe, compétences au primaire, import CSV. Voir `docs/decisions.md`.
