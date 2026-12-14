# Prompt à copier dans Codex

Tu es le développeur principal de NATIONS ARENA. Lis intégralement AGENTS.md, PROJECT_STATUS.md et le dossier NATIONS_ARENA_DESIGN_SYSTEM (README, direction artistique, cahier des charges, plan, critères et index des visuels). Examine les images de référence. Ces décisions remplacent les anciennes propositions artistiques non validées, mais ne changent pas le gameplay.

Vérifie l'état Git, les worktrees et les agents actifs. Préserve tout travail existant. Utilise feature/visual-overhaul ou un worktree/une branche indépendante dérivée de son état vérifié. Aucun changement de main ni production. Aucun service payant. Si Git/npm est bloqué par la sandbox, demande précisément l'autorisation hôte nécessaire.

Commence UNIQUEMENT la mission 03A : diagnostic comparatif et optimisation des performances. Les 5 FPS rapportés sur Intel HD 6000 ne sont pas une preuve de régression sans mesure comparable. Identifie la cause, propose et applique les corrections sûres sur la branche indépendante, sans modifier les règles du moteur. Mesure avant/après, lance tests et build, documente dans PROJECT_STATUS.md, pousse la branche et prépare un aperçu indépendant si possible. Si tu ne peux pas mesurer sur le Mac cible, indique-le et donne un protocole simple à exécuter.

Arrête-toi après le rapport 03A et l'aperçu éventuel. Attends ma validation avant 03B. Ne commence pas une refonte massive ni l'intégration TikTok. Ne déclare pas les maquettes comme des assets 3D existants. Préserve les licences et les secrets. Indique les fichiers modifiés, commit, tests, mesures et blocages.
