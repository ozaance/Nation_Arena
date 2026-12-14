# Critères de validation

- [ ] Référence Git et état de production vérifiés, branche indépendante, aucun travail concurrent écrasé.
- [ ] Diagnostic comparatif FPS documenté, qualité basse cible 30 FPS stables minimum sur Mac de référence, idéalement 60 ; mesurer aussi avec capture OBS si disponible. Si cible non atteinte, expliquer et ne pas déclarer prêt pour live.
- [ ] Mesures : FPS moyen, 1% low ou percentile temps de frame, durée, résolution, DPR, qualité, navigateur, machine, draw calls, mémoire si disponible. Mesurer match, but, penalties, victoire.
- [ ] 9 tests existants au minimum réussis (ou expliquer évolution), build réussi ; tester non-régression TIR/PASSE/SPRINT, tournoi, score, penalties, aucune valeur invalide. Rejouer simulation 5 000 matchs avant validation finale si possible ; comparer au référentiel, signaler écarts.
- [ ] Dix personnages animés lisibles, style cohérent avec les concepts ; ballon visible, pas de pseudo hors champ ou superposé gênant.
- [ ] World Cup Arena lumineuse, drapeaux cohérents, stade unique, effets légers.
- [ ] HUD 9:16 lisible, aucun joystick, commentaire hors terrain, score/chrono exacts, zones TikTok vérifiées.
- [ ] But, penalties et victoire fidèles aux intentions, résultats réels, transitions sans blocage.
- [ ] Licences documentées, pas de service payant, pas de secret côté client.
- [ ] Captures et aperçu Preview indépendants, limites documentées, PROJECT_STATUS.md actualisé.
- [ ] Validation artistique explicite de l'utilisateur avant fusion ou production.
