# Jeux IA : la salle de jeux

Le site qui rassemble tous mes jeux : on les lance dans le navigateur ou on les télécharge.
Les jeux en ligne se jouent jusqu'à 4, chacun sur son ordinateur.

**Site :** https://elioklaiber-spec.github.io/jeux-ia/

| Jeu | Catégorie | Navigateur | Téléchargement | En ligne |
|---|---|---|---|---|
| Les Chroniques d'Aubeval | En ligne | oui | zip (un fichier HTML) | coop 2 à 4 (PeerJS) |
| Échecs 1v1v1v1 | En ligne | oui | zip | 2 à 4, IA sur les places libres (PeerJS) |
| Frostline | En ligne | non | Windows (release) | 2 à 4 (Unity Relay) |
| Horror Tower | En ligne | non | Windows ([son dépôt](https://github.com/elioklaiber-spec/horror-tower)) | 2 à 4 (Unity Relay) |
| Cruise Line Manager | Gestion (solo) | oui | zip | non |
| Stellar Lines Tycoon | Gestion (solo) | bientôt | bientôt | non |

## Organisation

- `docs/` : le site publié par GitHub Pages (`index.html` = la salle de jeux, `jeux/` = les jeux navigateur, `telechargements/` = les zips).
- `commun/salon.js` : le petit réseau commun des jeux navigateur. Un joueur héberge, jusqu'à 3 autres le rejoignent avec un code
  (ou en « partie rapide »). Connexion directe entre navigateurs avec [PeerJS](https://peerjs.com) : pas de serveur à louer.
- `construire-site.ps1` : recopie la dernière version de chaque jeu depuis son dossier sur le PC, refait les zips et `Frostline.zip`.
- `publier.ps1` : envoie le site sur GitHub et met `Frostline.zip` dans la release.

## Mettre le site à jour

1. Clic droit sur `construire-site.ps1` → *Exécuter avec PowerShell*.
2. Clic droit sur `publier.ps1` → *Exécuter avec PowerShell*. Le site est à jour une minute plus tard.

## Ajouter un jeu

Dans `docs/index.html`, ajouter un objet dans la liste `JEUX` (titre, catégorie, description, `jouer` pour le lancer dans le
navigateur, `dl` pour le télécharger) et un dessin dans `COVERS`. Copier le jeu dans `docs/jeux/<nom>/`.
