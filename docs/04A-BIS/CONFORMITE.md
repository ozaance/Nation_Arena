# 04A-BIS — Conformité TikTok du GIFT POWER SYSTEM

Recherche du 14 décembre 2026. Ce rapport ne remplace pas un avis juridique ni une validation de TikTok.

## 1. Conclusion

| Question | Réponse |
|---|---|
| Les cadeaux peuvent-ils influencer un jeu en LIVE ? | **Oui, le principe existe chez TikTok.** La fonction officielle « Interactive Games » de LIVE Studio laisse les spectateurs influencer le jeu par des cadeaux. |
| Notre jeu (autonome, navigateur, OBS sur Mac) y est-il admissible ? | **Non vérifié.** Les conditions d'inscription au programme de jeux interactifs n'ont pas pu être lues. |
| Les bonus par cadeau sont-ils autorisés hors de ce programme officiel (OBS + connecteur non officiel) ? | **Inconnu.** Aucun texte lu ne l'autorise ni ne l'interdit explicitement. C'est le principal risque. |
| Paris, gains en argent, lots, tirages payants ? | **Interdits.** Le jeu n'en contient aucun. |

**Décision technique :** les effets sportifs des cadeaux réels sont **bloqués dans le code** (`REAL_GIFT_EFFECTS_ENABLED = false`). Seuls les cadeaux **simulés** de la régie produisent des bonus. Aucun contournement n'est prévu.

## 2. Sources consultées

1. **Inscription au programme de jeux interactifs** : https://cp-game.tiktok.com/interactive-game-registration
   - La page est une application JavaScript dont le contenu n'est pas lisible sans compte ni navigateur.
   - Rien n'a pu être lu sur l'admissibilité, les critères techniques ou les règles des effets de cadeaux.
2. **Aide LIVE Studio, « Interactive Game: Bring Gifts into your gameplay »** (mise à jour le 27 novembre 2026) : https://www.tiktok.com/live/studio/help/article/Boost-viewer-engagement/Bring-Gifts-into-your-gameplay?lang=en
   - Citation : « Interactive Games lets viewers influence the game you are playing by sending Gifts that trigger in-game effects ».
   - Accès : Outils > Engage > Interactive Games, puis téléchargement du jeu.
   - L'onglet « In-game effects » liste les correspondances cadeau → effet. Exemple de la page : Metro Rush.
   - À la fin du jeu, LIVE Studio désactive le modèle « Viewer Wishes » associé.
   - Lecture : les effets de cadeaux passent par des jeux référencés et téléchargés dans LIVE Studio. LIVE Studio fonctionne sous Windows, alors que notre configuration est OBS sur Mac.
3. **Objets virtuels, page EEE** (mise à jour le 16 février 2026)
   - Les objets virtuels ne s'échangent pas contre de l'argent et ne servent pas de monnaie.
   - Offrir un cadeau n'est pas un transfert d'argent.
   - Il faut avoir 18 ans pour les pièces et les diamants. Les cadeaux ne sont pas remboursables.
   - Les diamants ne donnent pas droit à des récompenses.
   - La page ne dit rien sur l'issue d'un jeu.
4. **Règles de la communauté** (août 2026) : sections sur les comportements trompeurs, la fraude et les produits réglementés (jeux d'argent).
5. **Pages illisibles** (JavaScript) : le support des matchs LIVE, les règles de monétisation et la politique des cadeaux LIVE.
6. **Sources tierces, non officielles** :
   - jeux de hasard et tirages au sort interdits en LIVE ;
   - incitation insistante aux cadeaux (« gift baiting ») interdite ;
   - LIVE Studio réservé à Windows.

## 3. Ce que le jeu garantit déjà

| Exigence | Mise en œuvre | Vérification |
|---|---|---|
| Aucun cadeau ne garantit un but | Les bonus ne modifient que des paramètres (vitesse, précision, tacles, portée du gardien). Le moteur ne crée jamais de but. | Code `sim.ts` ; tests |
| Aucune victoire garantie | Plafonds +15 % par caractéristique, 20 points par équipe, 3 bonus, durée 15 s au plus, anti-spam | `tests/power.test.ts`, campagne d'équilibrage (`EQUILIBRAGE.md`) |
| Pas d'avantage permanent | Les bonus expirent et ne sont jamais reportés au match suivant | Tests d'expiration et de changement de match |
| Participation gratuite | L'inscription et les commandes TIR, PASSE et SPRINT restent gratuites | Inchangé |
| Pas de paris, gains, lots ni tirage payant | Aucune mise ni récompense ; aucun hasard acheté. Un bonus a un effet fixe et annoncé. | Revue de code |
| Transparence | Chaque bonus affiche le pseudo, la nation, le type, la puissance et le temps restant, et la voix l'annonce | Captures `captures-04a-bis/` |
| Pas de pression | Remerciements neutres (« Merci X pour ton soutien ! ») ; aucune phrase du type « envoyez des cadeaux pour gagner » | `commentator.ts` |
| Coupure immédiate | Bouton de coupure dans la régie : bonus en cours supprimés, cadeaux suivants sans effet | Test « coupure immédiate » |
| Cadeaux réels bloqués | `REAL_GIFT_EFFECTS_ENABLED = false` ; le canal de la régie ne peut produire que des cadeaux simulés | Test « cadeaux réels bloqués » |

## 4. Incertitudes à lever avant tout cadeau réel

1. **Admissibilité au programme.** Notre jeu autonome en navigateur peut-il être inscrit ? Il faut le demander par le formulaire cp-game.tiktok.com, avec un compte, par le porteur du projet.
2. **Bonus hors programme.** Les effets de cadeaux sont-ils autorisés via OBS et un connecteur non officiel ? Les connecteurs non officiels lisent le LIVE sans accord de TikTok : risque technique (pannes) et contractuel.
3. **Âge des spectateurs.** Il faut 18 ans pour offrir des cadeaux. Le jeu ne doit pas viser les mineurs.
4. **Qualification juridique.** Dans certains pays, un objet payant qui influence le résultat d'une compétition peut être vu comme un avantage payant. Le jeu n'offre aucun gain, mais l'avis d'un juriste est recommandé avant la commercialisation.
5. **Libellés des cadeaux.** Les noms de la configuration (Rose, Ballon, Flamme, Bouclier, Gants, Couronne) sont génériques. Ils devront correspondre aux vrais cadeaux TikTok, sans utiliser leurs visuels protégés.
6. **Règles locales** : France et UE (DSA, protection des consommateurs), et chaque pays du public.

## 5. Recommandation

- Garder les cadeaux réels limités aux remerciements, comme c'est le cas aujourd'hui.
- Faire déposer la demande sur cp-game.tiktok.com par le porteur du projet.
- N'activer les effets réels qu'après une réponse écrite de TikTok et une revue du code d'activation, avec un commit dédié et la validation du porteur.
