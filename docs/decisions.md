# Décisions

Décisions prises en construisant l’application, avec leur raison. La plus récente en haut.

| Date | Décision | Raison |
|---|---|---|
| 15/12/2026 | Inscriptions et appartenances aux groupes datées : actives du `starts_on` inclus au `ends_on` exclu. Un changement de classe ou de groupe ferme la ligne courante à la date d’effet et en ouvre une nouvelle ; une ligne future annulée est fermée à sa date de début. Les dates d’effet passées sont refusées. | Les appels, les emplois du temps et les moyennes d’un trimestre restent justes avant et après le changement ; l’historique est conservé. |
| 15/12/2026 | Spécialités de lycée en groupes rattachés au niveau, placées sur des barrettes (créneaux communs à toutes les classes du niveau) : 3 en 1re (4 h, une par barrette), 2 en Terminale (6 h). Une séance vise soit une classe, soit un groupe. Changer de niveau ferme les spécialités. | Organisation habituelle d’un lycée ; les élèves de plusieurs classes se retrouvent dans un même groupe sans conflit d’emploi du temps. |
| 15/12/2026 | Notes de la 6e à la Terminale : 3 trimestres, évaluations notées sur un barème (ramené sur 20) avec un coefficient ; absent, dispensé, non rendu et non évalué ne comptent pas. Moyenne générale pondérée par le coefficient de la matière. Le primaire (compétences) viendra à part. | Fonctionnement courant AEFE ; réponse provisoire à la question des échelles de notation. |
| 15/12/2026 | Bulletin : provisoire (calculé en direct) → validé (contenu figé) → publié (visible par l’élève et les responsables ayant le droit « bulletins »). Un bulletin publié ne se modifie pas : la correction crée une nouvelle version, la précédente reste dans l’historique. Un avertissement signale les notes modifiées depuis la validation. | Traçabilité d’un document officiel envoyé aux familles. |
| 15/12/2026 | Pour l’instant, seule l’administration · CPE saisit et corrige les notes et les bulletins. | Demande en cours centrée sur la vue CPE ; la saisie par les professeurs suivra. |
| 13/12/2026 | Un seul établissement (Lycée international Les Tilleuls, fictif) : pas de colonne `school_id`, pas d’isolation multi-établissements. La table `school` contient une ligne (nom, ville, réglages). | Demande du porteur du projet : rester simple. |
| 13/12/2026 | Cadre AEFE : réglementation française hors de France, seuil d’absence 4 demi-journées par mois (paramétrable). | Réponse à la question ouverte du brief. Le RGPD s’applique (établissement dans l’UE). |
| 13/12/2026 | Hébergement Vercel, région Francfort (`fra1`). Base PostgreSQL à prévoir dans la même région (Neon via le Marketplace Vercel, ou Supabase). | Données de mineurs dans l’UE. |
| 13/12/2026 | Documents sur Google Drive (Drive partagé, compte de service) dans un premier temps. Les données de santé restent dans la base, chiffrées, jamais sur Drive. | Choix du porteur du projet. Les familles n’auront pas de lien Drive direct : l’application vérifie les droits et sert le fichier. |
| 13/12/2026 | Next.js 16 (App Router, Cache Components), Drizzle ORM, PostgreSQL ; PGlite en mémoire pour le développement, les tests et la démonstration. | Une seule pile TypeScript ; la démo tourne sans base externe. |
| 13/12/2026 | Consentements et journal d’audit en insertion seule (déclencheurs en base). Le périmètre de chaque utilisateur (ses classes, ses enfants) est appliqué par la couche d’accès aux données. | Historique non modifiable garanti par la base ; le reste reste simple tant qu’il n’y a qu’un établissement. |
| 13/12/2026 | Emploi du temps en séances hebdomadaires ; un appel par séance et par date. Revalider un appel remplace ses entrées ; une absence signalée par la famille n’est pas dupliquée et reste en attente de justificatif. | Repris du prototype et du cahier (§4). Premier degré : appel par demi-journée, les spécialistes de langue ne font pas l’appel. |
| 13/12/2026 | Démo : la base est en mémoire et recréée à chaque démarrage du serveur ; les appels saisis ne sont pas conservés. | Pour conserver les données, brancher une base PostgreSQL (`DATABASE_URL`, région Francfort). |
| 13/12/2026 | Santé : détail chiffré (AES-256-GCM) ; les enseignants voient l’alerte et les aménagements pédagogiques, pas le détail ; l’administration l’ouvre par une action explicite, journalisée. | Niveaux de confidentialité du modèle de données (§9). |
| 13/12/2026 | « Autorisé à sortir » et « sortie seul » fusionnés en un seul champ de l’inscription (`exit_authorization`). | Limite du prototype : deux données qui pouvaient se contredire. |
| 14/12/2026 | Cinq profils seulement : administration · CPE, professeur, élève, parent, comptabilité. Pas de profil infirmerie (le détail santé relève de l’administration). Compteurs BI/BFI retirés des écrans. | Écrans plus simples, une vue par profil. |
| 13/12/2026 | Un responsable = une fiche Personne liée à chaque enfant ; les droits (bulletins, notes, absences, factures, messages) sont portés par le lien. | Fratries et gardes alternées sans dupliquer les fiches (limite du prototype). |
| 13/12/2026 | Connexion de démonstration par profils fictifs, activée seulement avec `MYSCHOOL_DEMO=1`. Connexion réelle prévue avec Google Workspace. | L’établissement utilise Google (Drive) ; à confirmer. |

## Questions ouvertes

- Base de production : Neon (Marketplace Vercel) ou Supabase, région Francfort ?
- Connexion : comptes Google Workspace de l’établissement pour le personnel ; quelle solution pour les familles (Google, lien par e-mail) ?
- Compétences au primaire, publication des bulletins par classe, langues de l’interface, import depuis Pronote ou SIECLE (brief, questions ouvertes).
