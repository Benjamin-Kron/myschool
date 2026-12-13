# Design system v1

Défini dans `public/prototype/design.css`. L’application réelle reprend les mêmes jetons (variables CSS, puis thème Tailwind).

## Principes
- Interface calme et lisible pour un usage toute la journée : fond légèrement bleuté, cartes blanches, une seule couleur d’action.
- Les couleurs d’état (succès, attention, alerte) servent uniquement à porter un sens, toujours accompagnées d’un texte.
- Les parcours ont chacun leur couleur : **BI** en bleu, **BFI** en framboise.
- Thème clair et thème sombre, selon le système, avec un bouton de bascule.
- Accessibilité (RGAA) : focus visible, contrastes AA, cibles de 32 px minimum, usage au téléphone pour l’appel.

## Jetons
| Rôle | Clair | Sombre |
|---|---|---|
| Action (`--ac`) | `#3b4fd8` | `#8b9bff` |
| BI (`--bi`) | `#2f6fe0` | `#7aa7ff` |
| BFI (`--bf`) | `#d6406a` | `#ff8aa8` |
| Succès (`--ok`) | `#14804a` | `#4ad08a` |
| Attention (`--wa`) | `#b4690e` | `#f5b84a` |
| Alerte (`--ko`) | `#c8364f` | `#ff8597` |
| Fond, carte | `#f5f6fb`, `#ffffff` | `#0c1020`, `#151b33` |

Chaque couleur d’état a une version douce (`--oks`, `--was`, `--kos`, `--bis`, `--bfs`) pour les fonds de badges.

Rayons : 14 px pour les cartes, 9 px pour les champs. Police : Inter (à héberger nous-mêmes, pas via le CDN Google, pour le RGPD), avec la police système en secours.

## Composants
Barre supérieure translucide avec navigation en pastilles, liste latérale avec sélection marquée, en-tête de dossier avec avatar, onglets soulignés, tableaux à en-tête discret, tuiles d’indicateurs, badges doux, encadrés d’alerte avec icône, grille d’emploi du temps avec une couleur par matière.
