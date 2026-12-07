# Feuille de route

Ce qui reste à faire, rangé par version de production. Chaque passage en
`prod` reçoit un tag (`vX.Y.Z`) ; une version est prête quand tout ce qu'elle
annonce est fusionné dans `main` et que la pipeline est verte.

Production actuelle : **v0.4.0**.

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
