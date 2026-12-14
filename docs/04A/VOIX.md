# Mission 04A — Voix du commentateur autorisée pour la diffusion publique

Date : 2026-12-14. Ceci est une lecture des licences publiées, pas un avis juridique.

## 1. Pourquoi changer de voix

La licence de macOS (§2.F) limite les voix système Apple (Thomas, Amélie…) à un usage personnel non commercial et interdit tout « public sharing or commercial context ». Un live TikTok public en fait partie. La voix du navigateur sur Mac utilise ces mêmes voix : elle est donc exclue aussi.

## 2. Solutions étudiées

Toutes sont gratuites et fonctionnent hors ligne. Mesures faites sur ce Mac : MacBook Air 2015, macOS 12.7.6, Intel x86_64.

| Solution | Licence du moteur | Voix françaises | Licence des voix | Sur ce Mac | Qualité, ressources | Verdict |
|---|---|---|---|---|---|---|
| **Piper** (`piper-tts` 1.9.1) | GPL-3.0 (le premier Piper, archivé, était MIT) | 7 modèles, détail §3 | Propre à chaque modèle (fiche MODEL_CARD) | **Oui** : paquet Intel macOS pour le Python 3.9 du système, aucune installation système | Naturelle ; environ 230 Mo de RAM ; 0,4 à 1 s par réplique | **Retenue** |
| **Kokoro** (82M) | Apache-2.0 (poids du modèle) | **1 seule voix, féminine** (`ff_siwis`) | Apache-2.0 ; données SIWIS CC BY 4.0 | **Non sans installation** : `kokoro-onnx` exige Python 3.10 ou plus (le système a 3.9) ; `kokoro` exige PyTorch, qui n'est plus publié pour Mac Intel depuis la version 2.2 | Bonne en anglais, français « mince » selon l'auteur | Écartée : voix féminine seulement, nouveau Python nécessaire |
| **eSpeak NG** | GPL-3.0 | Oui (synthèse par formants) | Données incluses sous GPL-3.0 | Pas de binaire officiel pour macOS ; il faudrait Homebrew ou une compilation | Très robotique, peu adaptée à un commentateur sportif | Écartée (qualité) ; Piper s'en sert déjà en interne pour la phonétique |
| Voix Apple (`say`, navigateur) | Propriétaire | Thomas, Amélie | Licence macOS §2.F : usage public interdit | Oui | Bonne | **Interdite en diffusion** |
| ElevenLabs | Service payant | Oui | Selon l'abonnement | En ligne | Excellente | Hors périmètre (payant) ; l'option existante de la régie n'a pas été modifiée |

**La licence du moteur ne couvre pas le son produit.** La GPL ne s'applique pas à ce que produit un programme (FAQ GPL de la FSF, « Is there some way that I can GPL the output people get from use of my program? »). Les droits sur le son dépendent du **modèle vocal** et des enregistrements qui ont servi à l'entraîner. C'est pourquoi chaque voix a été vérifiée séparément.

La documentation de Piper indique : « Piper is intended for personal use and text to speech research only; we do not impose any additional restrictions on voice models. » C'est une déclaration d'intention, pas une clause de licence : la GPL-3.0 n'interdit aucun usage. Elle renvoie à la fiche MODEL_CARD de chaque voix.

## 3. Voix françaises de Piper : licence exacte de chaque modèle

| Modèle | Locuteurs | Données d'entraînement | Modèle de départ | Usage commercial et public |
|---|---|---|---|---|
| **fr_FR-mls-medium** | 125 (lecteurs LibriVox) | Multilingual LibriSpeech, **CC BY 4.0** | Entraîné de zéro | **Autorisé, en citant la source** |
| **fr_FR-upmc-medium** (Pierre) | 2 | UPMC Pierre et Jessica, **CC BY-SA 4.0** ; corpus enregistré *pour* la synthèse vocale | Hi-Fi TTS 92, CC BY 4.0 | Autorisé, en citant la source ; **partage à l'identique** : les extraits de voix diffusés seraient sous CC BY-SA |
| fr_FR-siwis-medium/low | 1, féminine | SIWIS, CC BY 4.0 | Hi-Fi TTS 92, CC BY 4.0 | Autorisé, mais voix féminine |
| fr_FR-gilles-low | 1 | Kaggle, déclaré CC0 | **Ryan (anglais), données CC BY-NC-SA 4.0** | **Écartée** : modèle de départ non commercial |
| fr_FR-mls_1840-low | 1 | MLS, CC BY 4.0 | **Ryan, CC BY-NC-SA 4.0** | **Écartée**, même raison |
| fr_FR-tom-medium | 1 | Phrases enregistrées par l'auteur ; modèle sous **AGPLv3** | Non précisé | **Écartée** : licence logicielle appliquée à une voix, effet sur le son diffusé incertain, modèle de départ inconnu |

**Voix de personnes réelles.** Aucune voix n'est clonée à partir d'une personnalité. Chaque voix de synthèse reproduit toutefois le timbre d'un locuteur réel qui l'a enregistrée :
- MLS : des bénévoles anonymes de LibriVox qui lisaient des livres du domaine public ;
- UPMC Pierre : un locuteur qui a enregistré son corpus spécialement pour la synthèse vocale.

## 4. Échantillons (privés, non publiés)

Dossier : `private-assets/captures-04a/voix/`. Ce sont les mêmes 9 phrases, prononcées à vitesse 0,9 (un peu plus rapide que la normale) :
- matchs : coup d'envoi, but avec un pseudo à chiffres, arrêt, tirs au but, qualification ;
- arrivée d'un supporter avec un pseudo à tiret bas, remerciement ;
- « Les Léopards de la République démocratique du Congo » ;
- une liste de pays.

| Fichier | Voix | Licence | Remarque |
|---|---|---|---|
| `voix-A.wav` | MLS, locuteur 36 (masculin) | CC BY 4.0 | La plus rapide et la plus expressive des 49 voix masculines de MLS (mesures de débit et de variation de hauteur) |
| `voix-B.wav` | MLS, locuteur 46 (masculin) | CC BY 4.0 | Deuxième choix MLS |
| `voix-C.wav` | UPMC Pierre (masculin) | CC BY-SA 4.0 | Corpus de studio, souvent le plus net |

Je ne peux pas écouter les échantillons : le choix final se fait à l'oreille. La voix **A** est active par défaut. Pour changer, modifier `"actif"` dans `tools/voice/voix.json`, ou lancer avec `NA_VOIX=B`.

**Prononciation.** Les tirets bas des pseudos sont lus comme des espaces, et « RDC » est épelé. D'autres corrections peuvent être ajoutées dans `LEXIQUE` (`tools/voice/piper_server.py`) sans toucher au jeu.

## 5. Attribution (obligation CC BY 4.0)

La licence CC BY 4.0 (§3.a) impose, sous une forme raisonnable pour le support utilisé :
- de citer la source ;
- de donner un lien vers la licence ;
- d'indiquer si l'œuvre a été modifiée.

Ce que fait NATIONS ARENA :
- **À l'écran, pour les spectateurs :** le panneau des inscriptions, affiché à chaque tournoi, montre le crédit de la voix active. Ce texte vient de `tools/voice/voix.json` (champ `credit`) et change automatiquement avec la voix choisie. Capture : `private-assets/captures-04a/voix/credit-voix-inscriptions.png`.
  > Voix de synthèse Piper · modèle fr_FR-mls-medium · données Multilingual LibriSpeech (Pratap et al., 2020) · CC BY 4.0 creativecommons.org/licenses/by/4.0 · modèle non modifié
- **Modifications :** le modèle est utilisé tel que publié, sans réentraînement. Seuls la vitesse d'élocution (0,9) et l'orthographe envoyée au moteur (sigles, tirets bas) sont réglés. Le son produit est une création nouvelle, pas un extrait des enregistrements d'origine.
- **Dans la description du live ou du compte** (recommandé, voir le guide), le texte ci-dessous.


À mettre dans la description du live ou du compte :

> Voix du commentateur : synthèse Piper (GPL-3.0), modèle fr_FR-mls-medium, données Multilingual LibriSpeech (Pratap et al., 2020), CC BY 4.0, https://www.openslr.org/94/.

Pour la voix C, utiliser à la place : « modèle fr_FR-upmc-medium, données UPMC Pierre (ISIR / UPMC), CC BY-SA 4.0 ».

## 6. Sources officielles

- Licence macOS Monterey, §2.F : https://www.apple.com/legal/sla/docs/macOSMonterey.pdf
- Piper (GPL-3.0) : https://github.com/OHF-Voice/piper1-gpl, liste des voix : https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/VOICES.md ; ancien Piper (MIT, archivé) : https://github.com/rhasspy/piper
- Fiches des voix : https://huggingface.co/rhasspy/piper-voices/tree/main/fr/fr_FR (MODEL_CARD de chaque modèle)
- Multilingual LibriSpeech (CC BY 4.0) : https://www.openslr.org/94/
- Hi-Fi TTS (CC BY 4.0) : https://www.openslr.org/109/
- UPMC Pierre (CC BY-SA 4.0) : https://github.com/marytts/upmc-pierre-data
- SIWIS (CC BY 4.0) : https://datashare.ed.ac.uk/handle/10283/2353
- Ryan Speech (CC BY-NC-SA 4.0), base de gilles et mls_1840 : https://www.kaggle.com/datasets/roholazandie/ryanspeech
- Tom (AGPLv3) : https://git.bksp.space/Tjiho/French-tts-model-piper
- Kokoro (Apache-2.0) : https://huggingface.co/hexgrad/Kokoro-82M
- eSpeak NG (GPL-3.0) : https://github.com/espeak-ng/espeak-ng
- FAQ GPL, son produit par un programme : https://www.gnu.org/licenses/gpl-faq.html#GPLOutput
- Licences Creative Commons : https://creativecommons.org/licenses/by/4.0/ et https://creativecommons.org/licenses/by-sa/4.0/

## 7. Intégration

- `tools/voice/installer-voix.command` crée `.voice/`, ignoré par Git, environ 400 Mo. Il contient un Python isolé avec `piper-tts` 1.9.1 et `onnxruntime` 1.19.2, ainsi que les modèles, dont l'empreinte SHA-256 est vérifiée. Rien n'est installé dans le système. Le lanceur l'exécute à la première utilisation.
- `tools/voice/piper_server.py` est un processus Piper qui reste ouvert : le modèle n'est chargé qu'une fois. Il utilise au plus 2 fils de calcul, pour laisser de la marge au jeu et à OBS.
- `tools/voice/engine.ts`, utilisé par la route `/__voice` du serveur local :
  - une seule réplique calculée à la fois ; celles du direct passent avant le préchargement ;
  - deux demandes identiques ne sont calculées qu'une fois ;
  - cache limité à 200 répliques et 24 Mo ;
  - délai maximal de 10 s ;
  - relance automatique ; après 3 échecs en 1 min, la voix se coupe pendant 1 min.
- Côté page :
  - les répliques passent par la file du commentateur : priorités, phrases périmées abandonnées, **jamais deux voix à la fois** (cas testé) ;
  - chaque réplique est découpée en phrases : la suivante se calcule pendant que la précédente est jouée ;
  - au démarrage, une seule requête précharge les fragments fréquents (« BUUUT ! », scores de 0 à 5, poteau, tirs au but, inscriptions).
- **En diffusion (`?diffusion=1`) : voix Piper, sinon silence.** La voix du navigateur et `say` ne sont plus jamais utilisés, et il n'existe plus de paramètre pour les réactiver. Hors diffusion (tests privés dans un navigateur), la voix du navigateur reste disponible.
- Le son est joué par la page, donc toujours capté par la source navigateur d'OBS.
- Événements futurs : la voix lit n'importe quel texte. Buts, arrêts, tirs au but, qualifications, victoires, arrivées de supporters et remerciements passent déjà par la même file. Bonus sportifs et RDC (« Les Léopards ») : aucun travail sur la voix n'est nécessaire, seules les phrases seront à écrire (mission 04A-BIS, non commencée).

## 8. Performances : endurance de 30 min avec la voix Piper

Conditions : MacBook Air 2015, Intel HD 6000, 8 Go, macOS 12.7.6. OBS 32.1.2 en 720×1280 à 30 i/s, qualité basse, enregistrement actif, voix A. Mesures toutes les 5 s.

| Mesure | Avec Piper (cette mission) | Avant, voix Apple (endurance 04A) |
|---|---|---|
| Sortie OBS | 29,88 i/s en moyenne (minimum 17,8) | 29,97 (minimum 21,3) |
| Jeu dans OBS | 29,7 FPS en moyenne, 10 % des mesures à 30 ou moins | 29,3 |
| Images perdues au rendu | 224 / 54 000 (0,41 %) | 0,1 % |
| Images perdues à l'encodage | 116 / 53 980 (0,21 %) | 0,6 % |
| Processeur d'OBS et du jeu | 105 % d'un cœur en moyenne (max 139 %) ; 41 % du processeur libre en moyenne | 112 % ; 33 % libre |
| Processeur de Piper | 15,5 % d'un cœur en moyenne (pics à 116 % pendant un calcul) | — |
| Mémoire | OBS et jeu 455 Mo (max 565) ; **Piper 272 Mo** (max 304) ; serveur hors Piper environ 130 Mo | OBS et jeu 441 Mo |
| Mémoire graphique | Stable : géométries 79 puis 85, textures plafonnées vers 64 (comme avant) | Stable |
| Fichier | 30 min, vidéo 720×1280 à 30 i/s, environ 3 000 kb/s ; son AAC 127 kb/s ; pistes de même durée (1 799,5 s) | Identique |

**Délai de la voix**, mesuré dans la page entre la demande d'une réplique et le début du son, sur 384 répliques :
- **moyenne 0,54 s**, 95 % sous **1,3 s** ;
- maximum 9 s, uniquement au démarrage, pendant le chargement du modèle et le préchargement.

**Côté serveur :**
- 611 demandes : 386 calculées et 225 servies par le cache (37 %) ;
- calcul moyen 0,75 s, maximum 6,2 s (un seul pic, sous forte charge) ;
- aucune erreur, aucun redémarrage ;
- cache plein en fin de test : 200 répliques, 22,5 Mo, sous la limite de 24 Mo.

**Pertes d'images :** 0,6 % au total. Elles se concentrent sur les 5 dernières minutes, en épisodes de 5 à 15 s. À ces moments :
- la mémoire d'échange était presque pleine (7,4 Go sur 8), avec Claude, Chrome et VS Code ouverts ;
- le processeur libre est tombé à 25 %, une fois pendant un calcul de Piper.

Le total reste du même ordre que l'endurance 04A (0,7 %). Pendant un vrai live, fermer les autres applications, comme l'indique le guide.

**Son :** dans l'extrait de démonstration, le niveau sonore monte environ 1 s après chaque but. Je ne peux pas juger la voix à l'oreille : écoute humaine recommandée.

Livrables privés, dans `private-assets/captures-04a/voix/` :
- `demo-obs-voix-piper-60s.mp4` : extrait de 62 s de l'enregistrement OBS (2 buts) ;
- l'enregistrement complet : `~/Movies/2026-12-14 18-59-41.mp4`.

## 9. Sécurité (corrigée dans cette mission)

- `npm run dev` et `npm run preview` n'utilisent plus `--host`, et `vite.config.ts` fixe `127.0.0.1` pour les deux. Connexion depuis l'adresse Wi-Fi du Mac : refusée (testé).
- `private-assets/` est filtré **en développement comme en live** :
  - seuls les fichiers `senegal-*.glb/png/json` passent, et seulement vers cette machine ;
  - captures, échantillons de voix, `.voice/`, accès par `/@fs/…/private-assets/…`, chemins encodés `..%2f` : 404 (testé).
- `/__voice`, `/__relay` et les fichiers privés refusent les requêtes venant d'un autre site (Origin) ou d'un autre nom d'hôte (anti DNS rebinding).
- Aucun secret dans les fichiers suivis ou nouveaux (recherche de mots-clés). `.voice/` et `private-assets/` sont ignorés par Git.
- Télécommande d'OBS : réactivée pendant la mesure avec un mot de passe aléatoire, puis désactivée ; mot de passe effacé, port 4455 fermé.
