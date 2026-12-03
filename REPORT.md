# BlockFarm: a farm game on Ethereum

Custom project, built with the same tools as the Pet Shop tutorial (Truffle, Ganache, MetaMask, web3.js).

## 1. Objective

A simple farming game. Players buy land plots, plant crops, harvest them after 60 seconds, and sell crops or plots to other players for ETH.

**Why use a blockchain?**

| Benefit | In BlockFarm |
|---|---|
| Ownership | Plots and crops belong to a wallet, not to a company's server. |
| Transparency | Anyone can read the rules in the contract. |
| Fixed rules | The game logic cannot be edited after deployment. The admin can only change the price of new plots. |
| Direct trading | The contract moves the item and the ETH in one transaction, with no intermediary. |
| History | Purchases, harvests and sales stay recorded. |

## 2. Actors

| Actor | Role |
|---|---|
| Farmer | Buys plots, plants, harvests, sells. |
| Buyer | Buys crops or plots from other players. |
| Admin | The account that deployed the contract. Sets the plot price and withdraws plot sales. |

## 3. Key features

- Connect with MetaMask
- Buy a plot
- Plant wheat or corn
- Harvest after 60 seconds
- Sell crops or plots, or cancel a listing
- See your plots and inventory
- Admin panel

## 4. One transaction per participant

| Participant | Transaction | Effect |
|---|---|---|
| Farmer | `buyPlot()` (pays ETH) | Becomes owner of a new plot |
| Farmer | `plant(plotId, crop)` | Starts the growth timer |
| Farmer | `harvest(plotId)` | Adds one crop to the inventory |
| Farmer | `listCrop(...)` / `listPlot(...)` | Puts an item on the market |
| Buyer | `buyListing(listingId)` (pays ETH) | Receives the item, seller is paid |
| Admin | `setPlotPrice(price)` / `withdraw()` | Changes the price, collects ETH |

Each transaction costs gas. Reading data is free.

## 5. Architecture

```
Players and admin
       |
       v
React web page   (src/components/App.js)
       |  web3.js
       v
MetaMask         (signs transactions)
       |
       v
Ethereum         (Ganache locally)
       |
       v
FarmGame.sol     (all rules and data)
```

## 6. Smart contract

One contract, `src/contracts/FarmGame.sol`. `Migrations.sol` is only used by Truffle.

**Data**

| Item | Content |
|---|---|
| `plots` | owner, crop (0 empty, 1 wheat, 2 corn), planting time, listed or not |
| `inventory` | number of each crop per wallet |
| `listings` | seller, crop or plot, price, active or not |
| `plotPrice` | 0.01 ETH at deployment |

**Protections**

- Only the owner can plant, harvest or sell a plot.
- No harvest before 60 seconds, and no double harvest.
- No planting over a growing crop or on a listed plot.
- Listed crops are held by the contract, so they cannot be sold twice.
- Extra ETH is sent back.
- The web page sets a gas limit of 300,000, because the default of this web3 version (90,000) is too low for listings.
- `buyListing` updates its data before sending ETH (protection against reentrancy).

## 7. Deployment tutorial (local)

### Tools

Node.js (checked with v22.15.1), Truffle 5.11.5, Ganache 7.9.2, MetaMask. Commands are for PowerShell, from the project folder.

Truffle and Ganache are no longer maintained. They still work here. Hardhat is the usual replacement.

### Step 1: Install

```powershell
npm install
npm install -g truffle@5.11.5 ganache@7.9.2
```

Use `truffle`, not `npx truffle`. The older Truffle inside the project hides contract error messages, and tests fail with it.

### Step 2: Start the local blockchain

In a first terminal, left open:

```powershell
ganache --port 7545 --chain.networkId 5777 --miner.blockTime 5
```

`--miner.blockTime 5` creates a block every 5 seconds, so the blockchain clock keeps moving. Without it, MetaMask may think a crop is not ready when it is. Transactions take up to 5 seconds.

*[Screenshot: Ganache]*

### Step 3: Test

```powershell
truffle test --network test
```

Expected: **22 passing**. These tests use their own temporary chain, so Ganache is not needed for them. A warning about `µWS` is harmless.

*[Screenshot: tests]*

### Step 4: Deploy

```powershell
truffle migrate --reset
```

The first account becomes the admin. The address is saved in `src/abis/FarmGame.json`.

*[Screenshot: migration]*

### Step 5: Set up MetaMask

1. Add a network: RPC `http://127.0.0.1:7545`, chain ID `1337`, currency `ETH`.
2. Import two or three private keys printed by Ganache. The first one is the admin.

Use these keys only locally.

*[Screenshot: MetaMask]*

### Step 6: Start the web page

```powershell
npm start
```

The `start` script already includes `--openssl-legacy-provider`, which this old React setup needs on recent Node.js versions.

Open `http://localhost:3000`.

*[Screenshot: BlockFarm]*

### Step 7: Demo scenario

1. Farmer: buy a plot, plant wheat, wait 60 seconds, harvest.
2. Farmer: sell the wheat.
3. Buyer: switch account in MetaMask and buy it.
4. Admin: switch to the first account and withdraw.

The screenshots below come from an automated test run that used a stand-in for MetaMask.

**A plot is bought**

![Plot bought](docs/screenshots/1-plot-bought.png)

**Wheat is growing**

![Wheat growing](docs/screenshots/2-growing.png)

**The wheat is harvested**

![Wheat harvested](docs/screenshots/3-harvested.png)

**The farmer lists wheat and a plot**

![Seller view](docs/screenshots/4-marketplace-seller.png)

**The buyer sees the market**

![Buyer view](docs/screenshots/5-marketplace-buyer.png)

**After the purchases**

![After purchase](docs/screenshots/6-after-purchase.png)

**Admin panel**

![Admin panel](docs/screenshots/7-admin.png)

### Common problems

| Problem | Fix |
|---|---|
| `ERR_OSSL_EVP_UNSUPPORTED` | Use `npm start`, not `react-scripts start`. Check the `start` script in `package.json` has `--openssl-legacy-provider`. |
| "FarmGame is not deployed on this network" | Run step 4, check the MetaMask network. Needed after each Ganache restart. |
| Port already in use | Close the other Ganache or web app. |
| Transactions stuck after restarting Ganache | Clear the account's activity data in MetaMask. |
| "Harvest" fails or MetaMask warns just after the timer ends | Wait 5 seconds and retry. Check Ganache was started with `--miner.blockTime 5`. |
| `truffle test` shows "CONNECTION ERROR" | Use `truffle test --network test`. |

Sepolia (public test network) was left out of this version.

## 8. Testing

`test/FarmGame.test.js` has 22 tests: buying plots, planting and harvesting, selling crops, selling plots, and admin rights.

The web page was checked once with an automated browser walkthrough of the demo scenario (buy, plant, harvest, list, cancel, buy, set price, withdraw). That script is not part of the repository.

## 9. Limitations and improvements

| Limitation | Possible improvement |
|---|---|
| Crops are free to grow and have no use except being sold. | Add seed prices or crafting. |
| Plots are not NFTs, so wallets do not display them. | Use ERC-721. |
| The page reads every plot and listing one by one. | Use events or an indexer. |
| Not deployed on a public network. | Deploy to Sepolia and verify on Etherscan. |

## 10. Conclusion

BlockFarm shows a complete DApp: one contract holds the rules and ownership, tests check them, and a web page uses them through MetaMask.

---

## Presentation (10 slides)

The slides are in [docs/BlockFarm.pptx](docs/BlockFarm.pptx). Outline:

1. Title
2. Objective
3. Why blockchain
4. Actors
5. Features
6. Transactions
7. Architecture
8. Smart contract and protections
9. Demo or screenshots
10. Limitations and conclusion
