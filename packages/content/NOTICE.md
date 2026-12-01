# Origine et licence du contenu

## SRD 5.1 de D&D 5e (`data/dnd5e-srd/`)

Ce dossier contient des éléments du Systems Reference Document 5.1 (« SRD 5.1 »)
de Wizards of the Coast LLC, disponible à l'adresse
https://dnd.wizards.com/resources/systems-reference-document. Le SRD 5.1 est
placé sous licence Creative Commons Attribution 4.0 International
(https://creativecommons.org/licenses/by/4.0/legalcode).

Les données ont été converties vers le format de Polymorphe par
`scripts/convert-srd.ts`. Les effets mécaniques de `scripts/srd-effects.ts` ont
été ajoutés à la main.

## Source des données

Les fichiers d'origine viennent du projet open source
[5e-bits/5e-database](https://github.com/5e-bits/5e-database) (licence MIT pour
le projet), à la révision figée dans `scripts/fetch-srd.ts`.

## Traduction française

Les textes français viennent du Document de Référence du Système 5.1 en
français (« DRS 5.1 ») de Wizards of the Coast LLC, publié sur la même page
officielle (https://dnd.wizards.com/resources/systems-reference-document) et
placé sous la même licence Creative Commons Attribution 4.0 International
(https://creativecommons.org/licenses/by/4.0/legalcode).

Ils sont récupérés de deux façons :

- par le dossier `fr-FR` de 5e-database (races, classes, sorts, équipement…) ;
- directement depuis le PDF officiel pour ce que 5e-database ne traduit pas :
  monstres et objets magiques. `scripts/extract-srd-fr.ts` les extrait vers
  `sources/srd-5.1-fr.json`, en rattachant chaque texte à son entrée anglaise
  par ses données chiffrées.

Les descriptions des maîtrises, des augmentations de caractéristiques et de
l'équipement ordinaire, absentes des sources, sont rédigées par
`scripts/convert-srd.ts` à partir des données de l'entrée.
