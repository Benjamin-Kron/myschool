# Pile technique proposée (à valider)

## Choix
| Couche | Proposition | Pourquoi |
|---|---|---|
| Langage | TypeScript, de bout en bout | Un seul langage, avec des types partagés entre l’API et l’interface. |
| Application web | Next.js (App Router), React, Tailwind, composants shadcn/ui | Se déploie nativement sur Vercel. Responsive, donc l’appel peut se faire au téléphone. |
| API | Server Actions et tRPC, validation avec Zod | API typée, comme le demande le brief. |
| Base de données | PostgreSQL hébergé dans l’UE (Neon via Vercel, ou Supabase, région Francfort) | Sécurité au niveau des lignes (RLS) pour les droits d’accès. Sauvegardes, données dans l’UE. |
| Accès aux données | Drizzle ORM et migrations SQL versionnées | Le SQL reste lisible. Les politiques RLS sont écrites en clair. |
| Authentification | Auth.js ou Supabase Auth, avec double authentification | Rôles : direction, vie scolaire, professeur, parent, élève, comptabilité. |
| Fichiers et ressources | **Google Drive**, avec un Drive partagé de l’établissement et l’API Drive via un compte de service | Ressources de cours, documents des élèves, pièces justificatives. La base garde les métadonnées et les droits, Drive garde les fichiers. |
| Données sensibles | Chiffrement au niveau des champs (santé, PAI, finances), journal d’audit en base | RGPD, données de mineurs. |
| Tests | Vitest pour les règles métier (section 4 du brief), Playwright pour les parcours | Les règles critiques (appel, seuils, bulletins figés) sont testées automatiquement. |
| Langues | next-intl (fr, puis en et bg) | Le brief prévoit l’anglais et le bulgare. |
| Hébergement | Vercel, région Francfort (fra1), et GitHub pour le code | Une prévisualisation à chaque modification, mise en production par fusion. |

## Organisation des fichiers sur Google Drive
```
Cap Scolaire (Drive partagé)
├── Ressources pédagogiques/<année>/<classe>/<matière>/
├── Dossiers élèves/<n° élève>/          (accès restreint : vie scolaire, direction)
│   ├── Administratif/
│   └── Justificatifs d’absence/
├── Professeurs/<nom>/
└── Exports/                              (bulletins PDF publiés, versions figées)
```
Les droits sont décidés dans l’application. Drive n’est jamais partagé directement avec les familles : l’application sert les fichiers après avoir vérifié les droits.

## Points à trancher
1. Supabase (authentification, base et RLS au même endroit) ou Neon avec Auth.js ? Je recommande **Supabase en région UE** pour aller plus vite sur le jalon 1.
2. Données de santé sur Drive : je recommande de **ne pas** les y mettre et de les garder chiffrées en base.
3. Pays de l’établissement : il décide de l’identifiant national, des seuils d’absence et de l’hébergement.
