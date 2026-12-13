# MySchool

Vie scolaire, dossiers élèves et familles pour un établissement du réseau **AEFE** (enseignement français à l’étranger) d’environ 500 élèves, de la PS à la Terminale, avec les parcours **BI** et **BFI**. Un seul établissement pour l’instant.

## Lancer en local

```bash
npm install
npm run dev        # http://localhost:3000 — base PGlite en mémoire, données fictives, connexion par profil
npm test           # règles métier + droits de la base (RLS)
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
| `src/app` | Écrans (Next.js App Router) : connexion, accueil par rôle, élèves, dossier élève, classes, journal d’audit. |
| `src/db/schema.ts`, `drizzle/` | Modèle de données et migrations SQL, dont `0001_rls.sql` (droits du rôle applicatif). |
| `src/db/seed.ts` | Données de démonstration fictives et déterministes (~500 élèves, 22 classes). |
| `src/lib/dal.ts`, `src/lib/data/` | Accès aux données : utilisateur vérifié à chaque requête, périmètre par rôle, audit. |
| `src/lib/rules/` | Règles métier testées : appel et absences, moyennes et bulletins, charge de travail, service et remplacements, familles et consentements, matrice d’accès. |
| `public/prototype/` | Prototype cliquable d’origine (spécification), servi sur `/prototype`. |
| `docs/` | Brief, modèle de données (master data), pile, design system, décisions. |

## Où en est-on

Jalon 1, première partie : socle, dossier élève (identité, scolarité, responsables et droits, consentements, groupes), santé à accès restreint et journalisé, classes. Suite : appel, absences et justificatifs, tableau de bord vie scolaire, import CSV. Voir `docs/decisions.md`.
