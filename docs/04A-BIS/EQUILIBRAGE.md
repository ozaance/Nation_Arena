# 04A-BIS — Équilibrage du GIFT POWER SYSTEM

Campagne du 14 décembre 2026 : **8 000 matchs simulés**, 10 scénarios de 800 matchs, avec le moteur réel (`tests/balance.test.ts`). Données brutes : `equilibrage.json`. Commande :

```
RUN_BALANCE=1 npx vitest run tests/balance.test.ts
```

Variables facultatives : `BALANCE_N=800` (matchs par scénario) et `BALANCE_ONLY=base,super` (scénarios à lancer).

## Méthode

- **Matchs comparés.** Chaque scénario rejoue les mêmes 800 matchs : mêmes graines aléatoires, mêmes 36 affiches des 9 nations, côtés inversés une fois sur deux.
- **Équipe soutenue.** L'équipe A reçoit les bonus. « Victoire A » compte aussi les tirs au but.
- **Marge d'erreur.** Elle est d'environ ±3,4 points (intervalle de confiance à 95 %). Un écart de moins de 4 points avec la référence n'est donc pas significatif.
- **Bonus.** Ils passent par le vrai `BoostBook`, avec tous les plafonds et l'anti-spam.

## Réglages retenus

| Paramètre | Valeur |
|---|---|
| Intensité d'un bonus | 5 à 15 % |
| Durée d'un bonus | 5 à 15 s de jeu |
| Plafond par caractéristique | +15 % |
| Plafond par équipe | **20 points** (somme des 5 caractéristiques) |
| Bonus actifs par équipe | 3 au plus (un même bonus est prolongé, jamais cumulé) |
| SUPER | 40 % de son intensité sur chacune des 5 caractéristiques |
| Anti-spam | 1 bonus par supporter / 10 s ; 4 par équipe / 10 s ; 6 cadeaux par seconde au total |

Effets dans le moteur, pour un bonus de 10 % :

| Bonus | Effet |
|---|---|
| SPEED | course +10 % |
| SHOOT | dispersion du tir −30 %, frappe +10 % |
| ATTACK | risque de perdre le ballon sur un tacle −30 % |
| DEFENSE | réussite des tacles +20 % et rayon d'interception +10 % |
| KEEPER | portée du plongeon +15 % et temps de réaction −20 % |

### Réglage après la première campagne

La première campagne (8 000 matchs) a montré trois problèmes :
- **SHOOT imperceptible** : 51 % de victoires, conversion inchangée.
- **SUPER trop fort** : 65 % de victoires avec un seul cadeau toutes les 20 s.
- **Scénario maximal à 72 %.**

Corrections :
- SHOOT renforcé : dispersion ×3 au lieu de ×2, et puissance de frappe ajoutée ;
- ATTACK : ×3 au lieu de ×2 ;
- part du SUPER ramenée de 60 % à 40 % ;
- plafond d'équipe ramené de 30 à 20 points.

Les chiffres ci-dessous viennent de la seconde campagne complète.

## Résultats (800 matchs par scénario)

| Scénario | Programme de bonus (équipe A) | Victoire A | Écart | Buts A–B | Conversion des tirs A / B |
|---|---|---|---|---|---|
| Référence | aucun | 47,6 % | — | 1,61–1,62 | 24,0 / 22,2 % |
| SPEED | 10 % pendant 10 s, toutes les 20 s (50 % du temps) | 54,9 % | +7,3 | 1,73–1,47 | 23,9 / 21,2 % |
| SHOOT | idem | 55,5 % | +7,9 | 1,79–1,57 | **25,9** / 22,0 % |
| ATTACK | idem | 54,8 % | +7,2 | 1,73–1,52 | tacles subis par A : 5,94 → 4,86 |
| DEFENSE | idem | 52,8 % | +5,2 | 1,75–1,52 | tacles réussis par A : 6,23 → 6,78 |
| KEEPER | idem | 56,1 % | +8,5 | 1,65–**1,32** | 24,1 / **18,1** % |
| SUPER | 12 % pendant 10 s, toutes les 20 s | 63,2 % | +15,6 | 1,88–1,36 | 25,4 / 19,7 % |
| Intensif | les 6 bonus en boucle, un cadeau par seconde | 66,8 % | +19,2 | 1,95–1,28 | 26,0 / 19,3 % |
| **Maximum** | SUPER, SPEED et SHOOT à 15 %, plafonds atteints en permanence | **65,9 %** | +18,3 | 2,06–1,29 | 27,3 / 19,3 % |
| Symétrique | programme intensif pour les deux équipes | 48,5 % | +0,9 | 1,64–1,69 | 22,6 / 22,7 % |

## Lecture

- **Chaque bonus est perceptible et ciblé.**
  - KEEPER fait baisser la conversion adverse de 22 % à 18 %.
  - SHOOT fait monter la conversion de 24 % à 26 %.
  - ATTACK réduit les tacles subis de 18 %.
  - DEFENSE augmente les tacles réussis de 9 %.
- **Un bonus simple donne +5 à +9 points de probabilité de victoire.** C'est un coup de pouce, pas une décision du match.
- **Le SUPER, cadeau le plus rare, donne environ +16 points.**
- **Le plafond tient.** Même avec des cadeaux sans interruption, l'équipe soutenue ne dépasse pas **≈ 66–67 %** de victoires : l'adversaire gagne encore **un match sur trois**. Le scénario intensif (68 bonus acceptés par match) n'en tire pas davantage que le scénario maximal.
- **Aucune victoire garantie, aucun but automatique.** Le moteur ne crée jamais de but ; le test échoue si un scénario dépasse la référence de 30 points de pourcentage.
- **Soutiens égaux, match équilibré.** Avec les mêmes bonus des deux côtés, on retrouve 48,5 %, comme sans bonus.
- **Aucune régression sans bonus.** Le test `golden.test.ts` rejoue 60 matchs à l'identique, au tick près, par rapport au moteur d'avant 04A-BIS. Les bonus sont lus seulement s'ils sont actifs : sans bonus, la suite des tirages aléatoires ne change pas.

## Limites

- **Simulation sans spectateurs.** Les joueurs sont pilotés par l'IA, sans commandes TIR, PASSE ni SPRINT des spectateurs ; l'effet en conditions réelles peut différer légèrement.
- **Moyennes.** Un match isolé de 90 s reste très aléatoire : environ 1,6 but par équipe.
- **Seuil à valider par le porteur du projet.** Si 66 % au maximum paraît trop élevé, deux réglages simples, dans `src/engine/boosts.ts`, sont possibles :
  - plafond d'équipe à 15 points ;
  - intensité maximale à 12 %.
