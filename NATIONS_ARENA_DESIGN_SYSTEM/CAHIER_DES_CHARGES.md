# Cahier des charges fonctionnel et technique

## Règles à préserver
Match autonome 5v5 (gardiens inclus), 90 secondes, tournoi à 8 nations à élimination directe, tirs au but en cas d'égalité. Inscription par pays ou drapeau dans le chat ; pseudo au-dessus du joueur ; bots pour compléter, rotation si plus de cinq participants selon le fonctionnement existant. Commandes facultatives TIR/PASSE/SPRINT. Classements nations et buteurs. Commentateur vocal. Cadeaux uniquement esthétiques, aucun avantage sportif. Pas de sélectionneur, mercato, progression complexe ni joystick.

## Architecture
Conserver le moteur validé et ses règles, TypeScript / React / Vite / Three.js, diffusion verticale et régie séparée. Découpler présentation et simulation. Ne pas modifier le résultat d'une action pour produire un effet visuel. Les ralentis et animations doivent respecter les événements du moteur et éviter tout blocage. Ne pas connecter TikTok dans la mission 03 ; les interactions restent simulées. Ne pas exposer de clé API ; ElevenLabs désactivé par défaut côté navigateur. Aucun service payant sans accord.

## Ressources
Tester d'abord un seul modèle GLB/glTF animé, puis décliner les quatre apparences sur un squelette compatible. Animations : attente, course, sprint, passe, tir, arrêt, célébration, trophée. Privilégier matériaux partagés, textures compactes, géométrie légère, LOD si utile. Meshy/Tripo/Mixamo/Blender sont des pistes, pas des dépendances imposées ; vérifier licences et coût avant utilisation. Documenter source, auteur, licence, modifications et droits de redistribution pour chaque asset. Ne pas inclure de logo d'équipementier ou de ressource non autorisée.

## UX TikTok
Score, drapeaux, phase et chrono immédiatement lisibles. Invitation à écrire son pays dans le chat. Pseudos lisibles sans chevauchement ; ballon identifiable ; commentaires en dehors de l'action. Aucun compteur fictif. Valoriser le buteur et les champions. Tester les zones recouvertes par l'interface TikTok sur mobile.
