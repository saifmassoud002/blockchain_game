# BlockFarm : une application décentralisée de jeu agricole sur Ethereum

**Projet DApps**

Réalisé par : ........................................ et ........................................

Enseignante : ........................................

Date : ........................................

\pagebreak

## 1. Introduction

BlockFarm est un jeu agricole sous forme d'application décentralisée (DApp). Les règles du jeu et la propriété des biens sont gérées par un contrat intelligent sur Ethereum. L'interface web permet de jouer avec le portefeuille MetaMask.

BlockFarm est un projet personnalisé, construit avec les mêmes outils que le tutoriel Pet Shop (Truffle, Ganache, MetaMask, web3.js). Le déploiement présenté est réalisé sur une blockchain locale, avec des ethers de test sans valeur réelle.

## 2. Objectif de l'application

Le joueur achète une parcelle et des cultures. Une culture peut être vendue à un autre joueur, ou plantée : après 60 secondes, la récolte rembourse son prix (0,01 ETH) et ajoute 0,02 ETH de bénéfice.

### Avantages de la blockchain

| Avantage | Dans BlockFarm |
|---|---|
| Propriété | Les parcelles et les cultures appartiennent à un portefeuille, et non au serveur d'une entreprise. |
| Transparence | Tout le monde peut lire les règles écrites dans le contrat. |
| Règles fixes | La logique ne peut pas être modifiée après le déploiement. |
| Échange direct | L'objet et l'argent changent de main dans une seule transaction, sans intermédiaire. |
| Traçabilité | Les achats, récoltes et ventes restent enregistrés. |

## 3. Acteurs

| Acteur | Rôle |
|---|---|
| Agriculteur | Achète des parcelles et des cultures, plante, récolte et vend. |
| Acheteur | Achète des cultures ou des parcelles aux autres joueurs. |
| Administrateur | Déploie le contrat, alimente la réserve de récompenses, fixe le prix des parcelles et retire les fonds disponibles. |

## 4. Fonctionnalités clés

- Connexion avec MetaMask
- Achat d'une parcelle
- Achat de blé ou de maïs
- Plantation d'une culture sur une parcelle
- Récolte après 60 secondes avec paiement de 0,03 ETH
- Vente de cultures ou de parcelles, et annulation d'une vente
- Affichage du solde, des parcelles et des cultures
- Panneau d'administration

## 5. Une transaction pour chaque participant

| Participant | Transaction | Effet |
|---|---|---|
| Agriculteur | `buyPlot()` (paie 0,01 ETH) | Devient propriétaire d'une parcelle |
| Agriculteur | `buyCrop(crop)` (paie 0,01 ETH) | Ajoute une culture à son inventaire |
| Agriculteur | `plant(plotId, crop)` | Utilise la culture et démarre la croissance |
| Agriculteur | `harvest(plotId)` | Reçoit 0,03 ETH |
| Agriculteur | `listCrop(...)` ou `listPlot(...)` | Met un bien en vente |
| Acheteur | `buyListing(listingId)` (paie) | Reçoit le bien, le vendeur est payé |
| Administrateur | `fund()`, `setPlotPrice(prix)`, `withdraw()` | Alimente, fixe le prix, retire |

Chaque transaction coûte du gaz. La lecture des données est gratuite.

## 6. Architecture

```
Joueurs et administrateur
          |
          v
Interface web React        (src/components/App.js)
          |  web3.js
          v
MetaMask                   (signature des transactions)
          |
          v
Blockchain Ethereum        (Ganache en local)
          |
          v
FarmGame.sol               (règles et données)
```

## 7. Contrats intelligents

Le contrat principal est `src/contracts/FarmGame.sol`, écrit en Solidity 0.5. Le contrat `Migrations.sol` sert uniquement à Truffle pour suivre les déploiements.

### Données enregistrées

| Élément | Contenu |
|---|---|
| `plots` | Propriétaire, culture, date de plantation, en vente ou non |
| `inventory` | Nombre de cultures de chaque type par portefeuille |
| `listings` | Vendeur, bien, prix, vente active ou non |
| `plotPrice` | Prix d'une parcelle (0,01 ETH au déploiement) |
| `reserved` | Montant promis aux cultures en croissance |

### Flux de l'argent

Un contrat ne peut pas créer d'ethers. Les récoltes sont payées avec les fonds détenus par le contrat : les dépôts de l'administrateur et les achats de parcelles et de cultures.

| Étape pour un nouveau joueur | ETH |
|---|---|
| Solde de départ | 0,05 |
| Achat d'une parcelle | -0,01 |
| Achat d'une culture | -0,01 |
| Récolte | +0,03 |
| Solde final, avant les frais de gaz | 0,06 |

### Sécurité

- Seul le propriétaire peut planter, récolter ou vendre sa parcelle.
- Il est impossible de récolter avant 60 secondes ou de récolter deux fois.
- La plantation est refusée si le contrat ne peut pas payer la récolte.
- L'administrateur ne peut pas retirer le montant promis aux cultures en croissance.
- Une culture mise en vente est retenue par le contrat : elle ne peut pas être vendue deux fois.
- L'excédent payé est remboursé.
- L'état est mis à jour avant tout envoi d'ethers (protection contre la réentrance).

## 8. Tutoriel de déploiement

### Outils

Node.js (version vérifiée : 22.15.1), Truffle 5.11.5, Ganache 7.9.2 et l'extension MetaMask. Les commandes sont à lancer dans PowerShell, depuis le dossier du projet.

Truffle et Ganache ne sont plus maintenus. Ils fonctionnent pour ce projet ; Hardhat est le remplaçant habituel.

### Étape 1 : installation

```
npm install
npm install -g truffle@5.11.5 ganache@7.9.2
```

### Étape 2 : démarrer la blockchain locale

Dans un premier terminal, à laisser ouvert :

```
ganache --port 7545 --chain.networkId 5777 --miner.blockTime 5
```

Ganache affiche 10 comptes de test avec leurs clés privées. L'option `--miner.blockTime 5` crée un bloc toutes les 5 secondes, ce qui fait avancer l'horloge de la blockchain.

[Capture d'écran à ajouter : Ganache]

### Étape 3 : tester le contrat

```
truffle test --network test
```

Résultat attendu : **30 passing**. Ces tests utilisent leur propre chaîne temporaire.

[Capture d'écran à ajouter : résultat des tests]

### Étape 4 : déployer

```
truffle migrate --reset
```

Le premier compte devient l'administrateur. L'adresse du contrat est enregistrée dans `src/abis/FarmGame.json`.

[Capture d'écran à ajouter : déploiement]

### Étape 5 : préparer la démonstration

```
truffle exec scripts/setup-demo.js
```

Les deux comptes joueurs reçoivent exactement 0,05 ETH et la réserve est remplie avec 1 ETH. Ce script ne fonctionne que sur la chaîne locale.

[Capture d'écran à ajouter : préparation]

### Étape 6 : configurer MetaMask

1. Ajouter un réseau : URL RPC `http://127.0.0.1:7545`, identifiant de chaîne `1337`, devise `ETH`.
2. Importer les trois premières clés privées affichées par Ganache : administrateur, agriculteur, acheteur.

Ces clés sont publiques et ne doivent servir qu'en local.

[Capture d'écran à ajouter : MetaMask]

### Étape 7 : lancer l'interface

```
npm start
```

Ouvrir `http://localhost:3000` et autoriser la connexion de MetaMask.

[Capture d'écran à ajouter : page d'accueil]

### Problèmes fréquents

| Problème | Solution |
|---|---|
| « FarmGame is not deployed on network ... » | Choisir le réseau local dans MetaMask, ou relancer l'étape 4. |
| Port 7545 déjà utilisé | Un autre Ganache est ouvert : le fermer. |
| Transaction bloquée après un redémarrage de Ganache | Effacer les données d'activité du compte dans les paramètres avancés de MetaMask. |
| « The reward pool is too low » | Relancer l'étape 5 ou alimenter la réserve avec le compte administrateur. |
| « CONNECTION ERROR » avec Truffle | Relancer la commande ; pour les tests, utiliser `--network test`. |

## 9. Démonstration

Les captures suivantes proviennent d'un test automatisé du navigateur, avec un substitut de MetaMask.

**Une parcelle est achetée**

![Parcelle achetée](screenshots/1-plot-bought.png)

**Une culture est en croissance**

![Culture en croissance](screenshots/2-growing.png)

**La récolte est effectuée**

![Récolte](screenshots/3-harvested.png)

**L'agriculteur met en vente**

![Mise en vente](screenshots/4-marketplace-seller.png)

**L'acheteur voit le marché**

![Vue de l'acheteur](screenshots/5-marketplace-buyer.png)

**Après les achats**

![Après les achats](screenshots/6-after-purchase.png)

**Panneau d'administration**

![Administration](screenshots/7-admin.png)

## 10. Tests

Le fichier `test/FarmGame.test.js` contient 30 tests : achat de parcelles et de cultures, plantation et récolte, réserve de récompenses, vente de cultures et de parcelles, droits de l'administrateur.

L'interface web ne possède pas de tests automatisés dans le dépôt. Le scénario de démonstration a été vérifié par un parcours automatisé du navigateur.

## 11. Limites et améliorations

| Limite | Amélioration possible |
|---|---|
| Le bénéfice garanti de 0,02 ETH vide la réserve avec le temps : acceptable pour un jeu de test seulement. | Financer les récompenses avec de vrais revenus du jeu, ou laisser le marché fixer la valeur des récoltes. |
| Les parcelles ne sont pas des NFT. | Utiliser la norme ERC-721. |
| La page lit les parcelles et les ventes une par une. | Utiliser les événements ou un indexeur. |
| Déploiement local uniquement. | Déployer sur le réseau de test Sepolia et vérifier le code sur Etherscan. |
| Ancienne version de Solidity et d'outils. | Migrer vers Solidity 0.8 et Hardhat. |

## 12. Conclusion

BlockFarm montre le cycle complet d'une application décentralisée : un contrat intelligent contient les règles et la propriété, des tests les vérifient, Truffle déploie le contrat et une page web l'utilise à travers MetaMask.
