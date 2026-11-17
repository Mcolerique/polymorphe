#!/bin/sh
# Export de la base de Polymorphe, pour la sauvegarde restic du serveur.
#
# Les fichiers bruts de PostgreSQL (./db), copiés pendant que la base tourne,
# peuvent être incohérents : restic doit emporter cet export, pas eux. Le
# script écrit donc un seul fichier, ./backups/polymorphe.sql, remplacé à
# chaque passage. L'historique et la rétention sont l'affaire de restic.
#
# Le fichier n'est pas compressé : restic compresse lui-même, et il
# déduplique bien mieux un texte qui change peu d'un jour à l'autre.
#
# À lancer juste avant restic, idéalement en tête du script de sauvegarde :
#   /opt/stacks/polymorphe/backup.sh
#
# Restaurer (application arrêtée) :
#   docker exec -i polymorphe-db psql -U polymorphe polymorphe < backups/polymorphe.sql
set -eu

cd "$(dirname "$0")"
mkdir -p backups

# On écrit d'abord dans un fichier temporaire : un export interrompu ne
# remplace jamais un export complet.
docker exec polymorphe-db pg_dump -U polymorphe --clean --if-exists polymorphe \
  > backups/polymorphe.sql.tmp
mv backups/polymorphe.sql.tmp backups/polymorphe.sql
