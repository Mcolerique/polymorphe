#!/usr/bin/env bash
# Détecte si un push touche autre chose que la documentation, pour que la
# pipeline saute ses étapes quand seule la doc a changé.
#
# Utilisé par les deux pipelines (.forgejo/workflows/ci.yml et
# .github/workflows/ci.yml), dans le job `changes`. Écrit `code=true` ou
# `code=false` dans le fichier $GITHUB_OUTPUT (sortie standard à défaut).
#
# Arguments :
#   $1  branche poussée (github.ref_name)
#   $2  commit précédent de la branche avant le push (github.event.before)
#
# Référence de comparaison :
#   - sur `main` et `prod`, le commit précédent : seul ce push compte ;
#   - sur une branche de travail, son point de départ depuis `main` : tous les
#     changements de la branche comptent, pas seulement le dernier push.
#     Sinon un commit de doc poussé après un commit de code cassé rendrait
#     la merge request fusionnable sans que les tests aient réussi.
# En cas de doute (premier push, historique introuvable), tout est lancé.
set -euo pipefail

branch="${1:-}"
before="${2:-}"
output="${GITHUB_OUTPUT:-/dev/stdout}"

# Écrit le résultat et termine.
answer() {
  echo "code=$1" >> "$output"
  echo "Code touché : $1 ($2)"
  exit 0
}

# Choix du commit de référence.
if [[ "$branch" == "main" || "$branch" == "prod" ]]; then
  # Sans commit précédent (création de la branche), tout est lancé.
  if [[ -z "$before" || "$before" =~ ^0+$ ]] || ! git cat-file -e "$before^{commit}" 2>/dev/null; then
    answer true "commit précédent introuvable"
  fi
  base="$before"
else
  base="$(git merge-base origin/main HEAD 2>/dev/null)" || answer true "aucun point commun avec main"
fi

# Fichiers modifiés entre la référence et le commit testé.
files="$(git diff --name-only "$base" HEAD)"
if [[ -z "$files" ]]; then
  answer true "aucun fichier modifié"
fi
echo "Fichiers modifiés depuis ${base:0:7} :"
echo "$files" | sed 's/^/  /'

# Un seul fichier hors documentation suffit à tout lancer. Est de la
# documentation : tout fichier Markdown et la licence.
while IFS= read -r file; do
  case "$file" in
    *.md | LICENSE) ;;
    *) answer true "$file n'est pas de la documentation" ;;
  esac
done <<< "$files"

answer false "seule la documentation a changé"
