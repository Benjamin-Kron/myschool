# MySchool (anciennement Cap Scolaire) – brief de passation pour Claude Code

Ce fichier sert de point de départ pour construire la vraie application. Le prototype `cap-scolaire-app.html` est la spécification exécutable : il montre les écrans et les règles métier, mais son code n’est pas destiné à la production.

## 1. Objectif

ERP scolaire tout-en-un, un mélange de Pronote (vie scolaire, notes, emploi du temps), de Moodle (ressources, devoirs) et d’un CRM (admissions, familles), pour un établissement d’environ 500 élèves, de la petite section à la terminale. Deux parcours coexistent :

- **BI** : Baccalauréat International (notes de 1 à 7, TdC, CAS, mémoire).
- **BFI** : Baccalauréat Français International. Les règles exactes sont à confirmer avec les textes officiels.

Interface en français, avec anglais et bulgare à prévoir. Le cadre réglementaire (France hors de France, ou local) est à confirmer. Il décide des identifiants nationaux, du livret scolaire et des seuils d’absence.

## 2. Ce qui existe déjà

| Livrable | Contenu |
|---|---|
| `cap-scolaire-app.html` | Prototype d’une seule page, en JavaScript sans framework, avec 500 élèves fictifs générés. L’état reste en mémoire et disparaît au rechargement. |
| Document « Master data élève – modèle de données v1 » | Entités, champs, règles, confidentialité, ordre de réalisation : https://claude.ai/artifact/S939qMcNrErAj1uHMStGKJ |

**À faire en premier : lire le prototype pour en extraire les règles métier, puis les réimplémenter proprement.** Ne pas porter son code tel quel.

## 3. Modules du prototype (menu horizontal)

1. **Vie scolaire** : tableau de bord du jour. Appels attendus, faits, non faits, en cours, à venir. Cours sans professeur. Professeurs absents, avec choix du remplaçant. Élèves absents ou en retard.
2. **Élèves** : dossier en 10 onglets : Dossier, Responsables, Santé, Absences, Discipline, Résultats (bulletin), Orientation, Services (consentements, élève autorisé à sortir), Documents, Chronologie.
3. **Classes** : aperçu, élèves (changement de classe), groupes, enseignements (heures, coefficients), emploi du temps, conseil de classe, indicateurs.
4. **Professeurs** : fiche et service, enseignements, emploi du temps, disponibilités, absences.
5. **Responsables** : familles (fratries), coordonnées, enfants, finances, communication, compte.
6. **Vue professeur** : tableau de bord, emploi du temps de la semaine, appel, notes, cahier de textes et devoirs, ressources, vie de classe, indisponibilités.

## 4. Règles métier à conserver

**Modèle de données**
- Un identifiant stable par élève. Ce qui change chaque année (niveau, classe, parcours, régime, groupes) va sur l’**inscription** (élève × année scolaire).
- Les **personnes** (responsables) sont des fiches séparées, reliées à l’élève par un lien porteur de droits d’accès (bulletins, absences, factures, messages), de l’ordre de contact et du contact d’urgence.
- Rien ne se supprime : tout se clôture, avec dates et auteur.
- Les nomenclatures (motifs d’absence, sanctions, échelles de notation) sont paramétrables par établissement.

**Absences et appel**
- Valider un appel crée l’absence ou le retard dans le dossier de l’élève. Une seconde validation remplace les entrées de ce même appel, sans doublon.
- Une absence signalée par un parent reste « en attente de justificatif ».
- Alerte au seuil de signalement (paramétrable, 4 absences non justifiées dans le prototype).
- Statut d’un appel : fait, non fait (cours terminé sans appel), en cours, à venir, professeur absent sans remplaçant.

**Évaluation**
- Moyenne pondérée sur 20, avec barème et coefficient par évaluation. Pour le BI, conversion indicative vers l’échelle 1–7, jamais utilisée à la place de la note officielle.
- Bulletin : Provisoire, puis Validé, puis Publié. Une fois publié, il est figé et une correction crée une nouvelle version.
- Alerte de charge de travail à partir de 3 devoirs le même jour pour une classe, toutes matières confondues.

**Professeurs et remplacements**
- Un professeur déclare une indisponibilité future (un cours ou la journée). Elle apparaît tout de suite dans le tableau de bord de la vie scolaire, qui assigne un remplaçant.
- Remplaçant proposé : même matière, libre à ce créneau. Le cours apparaît alors dans l’emploi du temps du remplaçant, qui fait l’appel.
- Service maximum par professeur (15, 18 ou 20 heures dans le prototype), avec alerte en cas de dépassement.

**Familles et vie privée**
- Garde alternée : alerte avant tout envoi, droits d’accès par responsable.
- Un SMS n’est pas envoyé si le consentement est refusé.
- Consentements historisés : droit à l’image, sortie seul, soins d’urgence, SMS.
- Journal d’audit sur la lecture des données de santé. Niveaux de confidentialité : courant, pédagogique, vie scolaire, santé, restreint, financier.

## 5. Limites connues du prototype (à ne pas reproduire)

- **L’emploi du temps n’est pas unifié** : celui des classes et celui des professeurs sont générés séparément. Il faut une vraie entité *séance* (créneau × classe × enseignant × salle × matière × groupe) et, plus tard, un moteur de génération sous contraintes. C’est le point technique le plus difficile du projet.
- Les droits d’accès cochés dans un dossier élève ne sont pas partagés entre frères et sœurs.
- Les tarifs, la remise fratrie de 10 %, les enseignants et les horaires sont fictifs.
- Les devoirs et ressources publiés par les professeurs ne sont pas encore visibles côté élève ou parent.
- La case « Élève autorisé à sortir » et le consentement « Sortie seul » sont deux données séparées qui peuvent se contredire : à fusionner.
- Pas d’authentification, de rôles, de base de données, de messagerie ni de comptabilité complète.

## 6. Ce qui est demandé

Construire l’application réelle, par étapes, en validant chaque jalon avec l’utilisateur.

**Avant d’écrire du code :** proposer et faire valider la pile technique. Suggestion à confirmer : TypeScript, PostgreSQL avec sécurité au niveau des lignes pour les droits, API typée, authentification avec rôles (direction, vie scolaire, professeur, parent, élève, comptabilité), application web responsive.

**Ordre proposé**
1. Socle : établissement, années scolaires, niveaux, classes, parcours, comptes et rôles, journal d’audit.
2. Dossier élève : élève, personnes et liens, inscription, groupes, documents, consentements.
3. Santé et accompagnement (PAI, PAP, PPS), avec accès restreint.
4. Absences, retards et appel, puis tableau de bord vie scolaire.
5. Discipline et climat scolaire.
6. Évaluation, bulletins, conseils de classe, puis orientation et examens BI et BFI.
7. Vue professeur : cahier de textes, ressources, indisponibilités et remplacements.
8. Emploi du temps unifié, puis moteur de génération.
9. Services (cantine, transport, internat) et comptabilité.

**Premier jalon réaliste :** étapes 1 à 4, avec import CSV des élèves et des classes.

## 7. Contraintes de travail

- Données de mineurs et de santé : RGPD strict, chiffrement des champs sensibles, durées de conservation paramétrables.
- Tests automatisés sur les règles métier de la section 4.
- Accessibilité (RGAA) et usage mobile pour l’appel.
- Jeux de données de démonstration à générer à partir des mêmes volumes que le prototype (500 élèves, 22 classes, environ 60 enseignants).

## 8. Questions ouvertes à poser à l’utilisateur

1. Cadre réglementaire et pays de l’établissement ?
2. Échelle de notation en interne : sur 20 pour les classes françaises et 1–7 pour le BI, ou une échelle unique ?
3. Primaire et maternelle : compétences uniquement, ou des notes en CM1 et CM2 ?
4. Langues de l’interface et traduction automatique des messages aux familles ?
5. Hébergement et contraintes de souveraineté des données ?
6. Import depuis un système existant (Pronote, SIECLE) ?
