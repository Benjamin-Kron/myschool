
# Master data élève – modèle de données v1
Cap Scolaire · établissement BI / BFI · PS → Terminale · base de départ pour la production
## 1. Principes de conception
Un identifiant stable par élève : UUID interne plus un numéro d’élève lisible, jamais réutilisés. Absences, notes, factures et incidents pointent tous vers lui.
Ce qui change chaque année va sur l’inscription (élève × année scolaire), pas sur la fiche élève : niveau, classe, parcours, régime, groupes.
Rien ne se supprime, tout se clôture. Chaque donnée datée a une date de début, une date de fin et un auteur, pour garder l’historique.
Les personnes sont des fiches à part, reliées à l’élève par un lien typé. Un parent peut avoir plusieurs enfants, et deux parents séparés n’ont pas les mêmes droits.
Chaque champ sensible porte un niveau de confidentialité (voir §9) qui décide qui le voit.
Tout est rattaché à un établissement, pour permettre le multi-sites plus tard.
Les nomenclatures sont paramétrables (motifs d’absence, types de sanction, échelles de notation) car elles varient d’un établissement à l’autre.
## 2. Carte des entités
Domaine
Entités
Noyau
Élève, Personne, Lien élève-personne, Adresse, Établissement, Année scolaire
Scolarité
Inscription, Classe, Groupe, Appartenance à un groupe, Scolarité antérieure, Parcours (BI / BFI)
Santé et accompagnement
Fiche santé, Dispositif (PAI, PAP, PPS, PPRE), Allergie, Traitement, Passage infirmerie, Suivi psycho-social
Absences
Appel, Présence, Absence, Retard, Justificatif, Dispense, Autorisation de sortie
Discipline
Incident, Participant, Punition, Sanction, Valorisation, Signalement
Évaluation
Matière, Enseignement, Évaluation, Résultat, Appréciation, Bulletin, Conseil de classe, Compétence, Examen
Orientation
Vœu, Avis, Décision, Stage, Projet
Services
Régime, Cantine, Transport, Internat, Garderie, Activité, Prêt de matériel
Administratif
Document, Consentement, Contrat, Compte utilisateur, Journal d’audit
## 3. Dossier élève
### 3.1 Élève (fiche permanente)
Champ
Type
Règle
id
UUID
Clé interne, jamais affichée
numero_eleve
texte
Unique, lisible, généré à l’admission
identifiant_national
texte
INE ou équivalent, optionnel, unique s’il existe
nom, prenoms
texte
Tels qu’à l’état civil
nom_usage, prenom_usage
texte
Utilisés à l’écran et sur les listes
date_naissance, lieu_naissance, pays_naissance
date, texte
Date obligatoire
sexe_etat_civil
liste
Pour les exports officiels
nationalites
liste
Plusieurs possibles, une principale
langue_maternelle, langues_parlees
liste
Sert au placement BI / BFI et à la traduction des messages
photo
fichier
Soumise au consentement droit à l’image
statut
liste
Candidat, Admis, Inscrit, Actif, Sorti, Ancien
date_entree, date_sortie
date
La sortie demande un motif
motif_sortie, etablissement_destination
liste, texte
Déménagement, changement d’école, fin de cycle
fratrie
liens
Calculée à partir des responsables communs
### 3.2 Personne et lien avec l’élève
Une Personne contient : nom, prénom, civilité, téléphones, e-mail, profession, employeur, langue de communication, adresse, compte utilisateur éventuel.
Le Lien élève-personne porte ce qui change d’un enfant à l’autre :
Champ
Règle
type_lien
Père, mère, tuteur, beau-parent, grand-parent, éducateur, autre
autorite_parentale
Oui ou non, avec la pièce justificative (jugement)
residence_enfant
Principale, alternée, aucune
ordre_contact
1, 2, 3 : qui appeler en premier
contact_urgence
Oui ou non
autorise_recuperer
Oui ou non, avec pièce d’identité à présenter
est_payeur
Oui ou non, avec la part de facture prise en charge
droits_acces
Bulletins, notes, absences, factures, messages : coché un par un
date_debut, date_fin
Historique des changements de situation
Les droits d’accès permettent de gérer une garde alternée ou une interdiction de contact sans dupliquer la fiche de l’élève.
### 3.3 Inscription annuelle (élève × année)
Champ
Règle
annee_scolaire, etablissement
Clé avec l’élève
niveau
PS, MS, GS, CP … Tle
classe
Une classe principale
parcours
BI, BFI ou aucun avant la 6e
regime
Externe, demi-pensionnaire, interne
redoublant
Oui ou non
statut_inscription
Pré-inscrit, Confirmé, Annulé, Liste d’attente
contrat_signe, date_signature
Lien vers le contrat
date_debut, date_fin
Permet les arrivées et départs en cours d’année
### 3.4 Groupes
Groupe : nom, type (LV2, option, spécialité, soutien, club, garderie, composante BI ou BFI), année, enseignant référent, effectif maximum.
Appartenance : élève, groupe, date de début, date de fin.
Un groupe peut regrouper des élèves de plusieurs classes. C’est ce qui alimente l’emploi du temps individuel.
### 3.5 Scolarité antérieure
Établissement d’origine, pays, système scolaire, niveau, années, langue d’enseignement, bulletins joints, résultats d’évaluation d’entrée. Sert à l’admission et au placement en parcours BI ou BFI.
### 3.6 Santé et accompagnement
Entité
Contenu
Fiche santé
Groupe sanguin facultatif, médecin traitant, hôpital préféré, assurance, vaccins à jour
Allergie
Substance, gravité, conduite à tenir, alerte affichée à la cantine
Traitement
Médicament, posologie, horaires, ordonnance, autorisation d’administration
Dispositif
PAI, PAP, PPS, PPRE, aménagements d’examen : dates, documents, adaptations pédagogiques
Accompagnant
AESH ou autre, volume d’heures, planning
Suivi psycho-social
Entretiens avec psychologue, assistant social ou CPE : accès très restreint
### 3.7 Documents et consentements
Document : type (acte de naissance, pièce d’identité, jugement, certificat médical, bulletin antérieur), fichier, date de validité, statut (à fournir, reçu, validé, expiré), niveau de confidentialité.
Consentement : type (droit à l’image, sortie seul, sorties scolaires, transport, soins d’urgence, communication par SMS), accordé ou refusé, signataire, date, date d’expiration.
Contrat et règlement : version signée, date, signataire.
## 4. Absences et retards
### 4.1 Appel et présence
Entité
Champs principaux
Appel
Cours ou créneau, enseignant, date et heure d’ouverture, date et heure de validation
Présence
Élève, appel, état (présent, absent, en retard, en sortie, infirmerie, dispensé)
L’appel se fait par créneau en collège et lycée, par demi-journée en maternelle et élémentaire.
### 4.2 Absence, retard, justificatif
Entité
Champs principaux
Absence
Élève, début, fin, nombre de demi-journées, origine (appel, parent, vie scolaire), statut (non justifiée, justifiée, en attente de pièce, refusée)
Retard
Élève, date, minutes, motif, cours manqué en partie
Justificatif
Absence(s) liée(s), motif, pièce jointe, déposé par, date, décision, auteur de la décision
Motif
Nomenclature paramétrable : maladie, rendez-vous médical, famille, transport, religieux, autre
Dispense
Matière (souvent EPS), période, certificat, présence obligatoire en salle ou non
Autorisation de sortie
Permanente ou ponctuelle, créneaux concernés, signée par
### 4.3 Règles à prévoir
Une absence signalée par un parent crée une absence en attente de justificatif, qui n’est pas validée automatiquement.
Relances automatiques paramétrables (par exemple à J+1, J+3, J+7), sur le canal choisi par le responsable.
Seuil de signalement paramétrable : en France, 4 demi-journées non justifiées sur un mois déclenchent le signalement.
Calcul des totaux par période : demi-journées, heures, retards, taux, justifié ou non. Ces chiffres alimentent le bulletin.
Alerte immédiate quand un élève de maternelle ou d’élémentaire est absent sans prévenance.
Contrôle croisé avec le transport et la cantine : un élève marqué présent au bus mais absent en classe déclenche une alerte.
## 5. Discipline et climat scolaire
Entité
Champs principaux
Incident
Date, heure, lieu, déclarant, description factuelle, gravité, contexte, statut (ouvert, traité, clos)
Participant
Élève ou adulte, rôle (auteur, victime, témoin, intervenant), observations
Punition
Type (devoir supplémentaire, retenue, excuse écrite), prononcée par, date, échéance, effectuée ou non
Sanction
Type (avertissement, exclusion de cours, exclusion temporaire, conseil de discipline), décision, durée, notification aux responsables, appel éventuel
Mesure éducative
Mesure de responsabilisation, médiation, engagement écrit, fiche de suivi
Valorisation
Encouragement, félicitation, points, badge, remise de prix
Signalement
Harcèlement ou autre : origine (élève, parent, adulte, anonyme), enquête, mesures de protection, suites
Conseil de discipline
Date, composition, élève et représentants convoqués, décision motivée
### Règles à prévoir
Séparer le fait (incident), la réponse (punition ou sanction) et la valorisation. Un incident peut mener à plusieurs mesures, ou à aucune.
Les signalements de harcèlement ont un accès très restreint (direction, CPE, référent). Un enseignant ne voit pas qui a signalé.
Une sanction notifie les responsables selon leurs droits d’accès : un parent sans droit n’est pas notifié.
Un barème de points optionnel, paramétrable par établissement, pour le climat scolaire.
Les récidives et les mesures non exécutées remontent automatiquement dans un tableau de suivi.
Les statistiques du climat scolaire sont agrégées et sans nom pour la direction.
## 6. Évaluation, bulletins, orientation
### 6.1 Structure pédagogique
Entité
Rôle
Matière
Code, libellé, langue d’enseignement, groupe de matières BI (1 à 6) ou discipline BFI
Enseignement
Matière × classe ou groupe × enseignant × année × volume horaire × coefficient
Période
Trimestre ou semestre, avec dates d’ouverture et de clôture de la saisie
Échelle de notation
Sur 20, sur 10, de 1 à 7 (BI), niveaux de compétence, lettres, avec règle de conversion
Compétence
Domaine, libellé, niveaux d’acquisition (en cours, acquis, maîtrisé)
### 6.2 Évaluation et résultats
Entité
Champs principaux
Évaluation
Enseignement, date, intitulé, type (contrôle, oral, projet, examen blanc), barème, coefficient, compétences visées, visible par les familles à partir de
Résultat
Élève, évaluation, valeur ou niveau, statut (noté, absent, dispensé, non rendu, non évalué), commentaire
Moyenne calculée
Élève, enseignement, période, valeur, moyenne de classe, rang optionnel
Appréciation
Texte, auteur, enseignement, période, validée ou non
### 6.3 Bulletin et conseil de classe
Bulletin : élève, période, version (provisoire, validé, publié), moyennes par matière et générale, appréciations, absences et retards de la période, avis du conseil, signature, date de publication aux familles.
Conseil de classe : date, participants, avis par élève (félicitations, encouragements, mise en garde, avertissement), observations du délégué, décision de passage.
Livret scolaire (LSU ou équivalent) : synthèse par cycle, validation du socle, exports officiels.
Un bulletin publié est figé. Une correction crée une nouvelle version et garde la précédente.
### 6.4 Spécificités BI et BFI
BI : notes de 1 à 7 par matière, tronc commun TdC, CAS et Mémoire (EE), évaluations internes et externes, notes prédites, résultat final. Un bulletin BI et un bulletin français peuvent coexister pour un même élève.
BFI : contrôle continu, épreuves terminales, DNL et langues renforcées, oraux, dossiers. Les règles exactes sont à confirmer avec le texte officiel en vigueur.
Conversion : une table paramétrable entre l’échelle BI et la note sur 20, utilisée seulement pour les statistiques, jamais pour remplacer la note officielle.
Examen : session, épreuve, convocation, résultat, centre, statut de la candidature, aménagement accordé.
### 6.5 Orientation
Entité
Champs principaux
Vœu
Élève, année, niveau, rang, formation ou établissement visé, statut (saisi, avis rendu, confirmé, accepté, refusé)
Avis
Auteur (professeur principal, conseil, direction), avis, motivation
Décision
Passage, redoublement, orientation, appel, date, notification aux familles
Stage
Entreprise, tuteur, dates, convention signée, rapport, évaluation
Projet
Projet d’orientation, entretiens avec le conseiller, plateformes externes (Parcoursup ou équivalent)
## 7. Ce qui manque dans ta liste
Voici les domaines à ajouter à la master data, classés par urgence pour une première version.
Indispensables dès le départ
Personnes et responsables : fiche séparée de l’élève, avec droits d’accès et garde alternée (voir §3.2).
Santé et accompagnement : allergies, PAI, traitements. Obligatoire pour la sécurité de l’élève.
Autorisations et consentements : droit à l’image, sortie seul, soins d’urgence, communication par SMS.
Documents : pièces justificatives avec validité et expiration.
Inscription annuelle : classe, parcours et régime changent chaque année.
Compte utilisateur et identité numérique : élève, parent, enseignant, avec rôles et authentification.
Journal d’audit : qui a lu ou modifié quoi, indispensable pour les données de mineurs.
Très utiles
Régime et services : demi-pension, transport, internat, garderie, avec jours et arrêts.
Activités et clubs : inscriptions, effectifs, présences.
Sorties et voyages : autorisations, liste des participants, accompagnateurs.
Facturation (lien) : payeur, part prise en charge, remises, bourses.
Infirmerie : passages, soins, accidents, avec notification aux responsables.
Prêts : manuels, ordinateur, casier, badge, avec date de retour.
Chronologie de l’élève : une vue unique qui regroupe les événements marquants (arrivée, incident, absence longue, changement de classe).
À prévoir mais plus tard
Suivi psycho-social avec accès très restreint.
Scolarité antérieure et dossier d’admission (CRM).
Anciens élèves : coordonnées, attestations.
Archivage et RGPD : durées de conservation, anonymisation, droit d’accès et d’effacement.
Fratrie : calcul automatique et remises associées.
Rendez-vous parents-professeurs ou parents-direction.
## 8. Relations clés
Un Élève a de nombreuses Inscriptions (une par année) ; une Inscription a une Classe et un Parcours.
Un Élève est lié à plusieurs Personnes par des Liens ; une Personne peut avoir plusieurs Élèves.
Un Élève appartient à plusieurs Groupes par des Appartenances datées.
Les Absences, Retards, Incidents, Résultats, Passages infirmerie et Consentements se rattachent à l’Élève et à l’année scolaire.
Un Résultat appartient à une Évaluation, qui appartient à un Enseignement (matière × classe ou groupe × enseignant).
Un Bulletin consolide, pour un élève et une période, les Moyennes, les Appréciations, les Absences et l’avis du Conseil de classe.
Un Incident a plusieurs Participants, et peut donner lieu à plusieurs Punitions ou Sanctions.
Un Document est rattaché à un Élève, une Personne ou un Contrat, avec son propre niveau de confidentialité.
## 9. Confidentialité et RGPD
Niveau
Qui y accède
Exemples
Courant
Équipe pédagogique de l’élève, vie scolaire
Identité, classe, groupes, emploi du temps, présences
Pédagogique
Enseignants concernés, parents, élève selon l’âge
Notes, appréciations, bulletins
Vie scolaire
CPE, direction, vie scolaire
Incidents, sanctions, détails d’absences
Santé
Infirmerie, direction, enseignants pour l’alerte seulement
Allergies, PAI, traitements
Restreint
Direction, référent désigné
Signalements, suivi psycho-social, jugements
Financier
Compta, direction, payeur
Factures, impayés, bourses
Règles transversales :
Les droits sont décidés par rôle, lien avec l’élève et niveau de confidentialité : un enseignant ne voit pas la santé détaillée, un parent sans droit d’accès ne voit pas les bulletins.
Élève majeur : droits propres, avec choix de partager ou non avec les parents.
Journal d’audit sur toute lecture de données santé, discipline et restreintes.
Durées de conservation paramétrables par type de donnée, à valider avec un DPO.
Chiffrement des champs de santé et des pièces d’identité.
Droit d’accès, de rectification et d’effacement géré par une procédure, avec exports et anonymisation.
Consentements historisés, avec la possibilité de les retirer.
## 10. Ordre de réalisation proposé
Socle : établissement, années, niveaux, classes, parcours, comptes et rôles, journal d’audit.
Dossier élève : élève, personnes et liens, inscription, groupes, documents, consentements.
Santé et accompagnement : fiche santé, allergies, PAI, PAP, PPS.
Absences et retards : appel, justificatifs, relances, totaux.
Discipline et climat : incidents, mesures, valorisations, signalements.
Évaluation et bulletins : matières, enseignements, résultats, bulletins, conseils de classe.
Orientation et examens : vœux, avis, examens BI et BFI.
Services : régime, transport, internat, clubs, prêts.
### Questions ouvertes
Pays et réglementation : l’établissement suit-il le cadre français hors de France (AEFE ou homologation), ou un cadre local ? Cela décide des identifiants nationaux, du livret scolaire et des seuils d’absence.
Échelles de notation : sur 20 pour les classes françaises et de 1 à 7 pour le BI, ou une échelle unique en interne ?
Primaire et maternelle : compétences seulement, ou des notes en CM1 et CM2 ?
Langues de l’interface : français, anglais, bulgare, avec traduction automatique des messages aux familles ?
Technologie : base de données et framework choisis, ou je propose une pile pour la production ?