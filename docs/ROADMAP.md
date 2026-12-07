# Feuille de route

Ce qui reste à faire, rangé par version de production. Chaque passage en
`prod` reçoit un tag (`vX.Y.Z`) ; une version est prête quand tout ce qu'elle
annonce est fusionné dans `main` et que la pipeline est verte.

Production actuelle : **v0.6.0**.

## v0.3.0 : livrer ce qui attend sur `main` (livrée)

Déjà fusionné depuis la v0.2.0 :

- [x] Classes, sous-classes, dons et historiques créables dans le workshop D&D
- [x] Équipement de départ, choix des sorts à la montée de niveau, provenance
      des sorts
- [x] Assistants de création pour D&D 5e, Cyberpunk RED et Avatar Legends
- [x] Portrait, possessions en texte libre, détail des objets et des
      cyberimplants
- [x] Interface en français et en anglais
- [x] Détail des capacités importées sans description

Reste à faire :

- [x] Compétences affichées en double (lignée draconique, par exemple)
- [x] Points de vie, points de vie temporaires et Humanité (Cyberpunk RED) :
      un champ modifiable à la place des boutons + et −, en gardant la barre
- [x] PV négatifs possibles en D&D
- [x] Assistant Cyberpunk RED : points de CARAC et de compétences réglables,
      compétences lisibles ; la fiche s'ouvre en mode Partie, l'ancien mode
      Création devient « Édition libre »

## v0.4.0 : refonte visuelle et mobile (livrée)

- [x] Tests de bout en bout des parcours clés (connexion, création, montée de
      niveau, sauvegarde), posés avant la refonte pour la sécuriser
- [x] Refonte visuelle : jetons de design, un thème par jeu en clair et en
      sombre, accueil en cartes (voir [THEMING.md](THEMING.md))
- [x] Mise en page adaptée au téléphone
- [x] Sur téléphone, édition limitée à l'équipement, à l'inventaire, aux notes
      et aux valeurs de partie (PV, PV temporaires, emplacements de sorts) ;
      le reste en consultation. La largeur de l'écran décide, avec la
      possibilité de forcer le mode complet
- [x] Pas de workshop sur téléphone
- [x] Site installable sur l'écran d'accueil (PWA)

## v0.5.0 : comptes et partage

- [x] Réinitialisation du mot de passe par un lien créé par l'admin
- [x] Inscription ouverte à tous, sans invitation : un identifiant et un mot
      de passe, l'e-mail est facultatif
- [x] Gestion des comptes par l'admin : bannir un compte
- [x] Export PDF des fiches, par une mise en page d'impression propre à chaque
      système (« Imprimer → Enregistrer en PDF »)
- [x] Export et import d'un personnage en fichier JSON (copie, partage,
      sauvegarde personnelle)

## v0.6.0 : jouer ensemble

- [x] Campagnes : le MJ voit les fiches de sa table, en lecture seule ; les joueurs rejoignent la table par un lien
- [x] En anglais, distances en pieds et poids en livres (D&D 5e)

## v0.7.0 : les PNJ du MJ

Un PNJ (ou un monstre) est une fiche allégée dont seul le MJ se sert : le bloc
de statistiques de son jeu, plus son état en partie. Le suivi des combats
(initiative, tours) reste au MJ : l'application n'en fait pas.

- [x] Workshop : des modèles de PNJ réutilisables dans chaque système, avec
      une image facultative (monstres compris)
  - D&D 5e : les monstres existants servent de modèles (bloc de statistiques
    du SRD, PNJ de l'annexe compris : garde, bandit, mage…)
  - Cyberpunk RED : nouveau type « PNJ » : CARAC, compétences utiles, PV,
    armure, armes, cybermatériel, notes
  - Avatar Legends : nouveau type « PNJ » : rang (mineur, majeur, maître),
    principe, fatigue, états, équilibre, techniques
  - Aucun PNJ des livres Cyberpunk RED et Avatar dans le dépôt : seulement le
    format et l'éditeur ; les PNJ des livres passent par les packs
- [x] Campagnes : le MJ ajoute des PNJ à sa campagne, depuis un modèle du
      workshop ou créés de zéro, avec une image facultative
  - Un PNJ appartient à une seule campagne et y garde son état de partie (PV,
    fatigue, états, munitions…) et ses notes ; le modèle est cité à sa
    révision, comme dans les fiches
  - Pour retrouver un PNJ dans une autre campagne, le MJ en fait une copie,
    qui a ensuite son propre état
  - Plusieurs exemplaires d'un même modèle, numérotés (Gobelin 1, Gobelin 2…)
  - Les PNJ ne sont visibles que du MJ, jamais des joueurs
- [x] Page de la campagne : les PNJ à côté des personnages des joueurs, avec
      leur image, leur bloc de statistiques et leur état modifiable, lisibles
      sur téléphone ; marquer un PNJ vaincu, le retirer de la campagne

## v1.0.0 : stabilité

- [ ] Déploiement automatique
- [ ] Restauration d'une sauvegarde testée au moins une fois
- [ ] Front découpé par système (le paquet compilé est trop gros)
- [ ] Relecture générale, plus aucun bug connu

## Plus tard

- [ ] Réinitialisation du mot de passe par mail (demande de choisir un service
      d'envoi de mails et ses identifiants)
- [ ] Lancer les dés depuis la fiche, seulement si des joueurs le demandent :
      les dés se lancent à la table
