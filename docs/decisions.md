# Décisions

Décisions prises en construisant l’application, avec leur raison. La plus récente en haut.

| Date | Décision | Raison |
|---|---|---|
| 13/12/2026 | Un seul établissement pour l’instant (Lycée international Les Tilleuls, fictif). | Demande du porteur du projet. La colonne `school_id` reste sur chaque table, comme le prévoit le modèle de données (« tout est rattaché à un établissement »), pour ne pas devoir migrer plus tard. |
| 13/12/2026 | Cadre AEFE : réglementation française hors de France, seuil d’absence 4 demi-journées par mois (paramétrable). | Réponse à la question ouverte du brief. Le RGPD s’applique (établissement dans l’UE). |
| 13/12/2026 | Hébergement Vercel, région Francfort (`fra1`). Base PostgreSQL à prévoir dans la même région (Neon via le Marketplace Vercel, ou Supabase). | Données de mineurs dans l’UE. |
| 13/12/2026 | Documents sur Google Drive (Drive partagé, compte de service) dans un premier temps. Les données de santé restent dans la base, chiffrées, jamais sur Drive. | Choix du porteur du projet. Les familles n’auront pas de lien Drive direct : l’application vérifie les droits et sert le fichier. |
| 13/12/2026 | Next.js 16 (App Router, Cache Components), Drizzle ORM, PostgreSQL ; PGlite en mémoire pour le développement, les tests et la démonstration. | Une seule pile TypeScript ; la démo tourne sans base externe. |
| 13/12/2026 | Droits en base : rôle `myschool_app` soumis à la RLS, sans droit `DELETE` ; consentements et journal d’audit en insertion seule. | « Rien ne se supprime, tout se clôture » et historique non modifiable, garantis par la base et pas seulement par le code. |
| 13/12/2026 | Santé : détail chiffré (AES-256-GCM) ; enseignants et vie scolaire voient l’alerte et les aménagements pédagogiques, pas le détail ; la direction et l’infirmerie l’ouvrent par une action explicite, journalisée. | Niveaux de confidentialité du modèle de données (§9). |
| 13/12/2026 | « Autorisé à sortir » et « sortie seul » fusionnés en un seul champ de l’inscription (`exit_authorization`). | Limite du prototype : deux données qui pouvaient se contredire. |
| 13/12/2026 | Un responsable = une fiche Personne liée à chaque enfant ; les droits (bulletins, notes, absences, factures, messages) sont portés par le lien. | Fratries et gardes alternées sans dupliquer les fiches (limite du prototype). |
| 13/12/2026 | Connexion de démonstration par profils fictifs, activée seulement avec `MYSCHOOL_DEMO=1`. Connexion réelle prévue avec Google Workspace. | L’établissement utilise Google (Drive) ; à confirmer. |

## Questions ouvertes

- Base de production : Neon (Marketplace Vercel) ou Supabase, région Francfort ?
- Connexion : comptes Google Workspace de l’établissement pour le personnel ; quelle solution pour les familles (Google, lien par e-mail) ?
- Échelles de notation, compétences au primaire, langues de l’interface, import depuis Pronote ou SIECLE (brief, questions ouvertes).
