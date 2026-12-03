const FarmGame = artifacts.require('FarmGame')

require('chai')
  .use(require('chai-as-promised'))
  .should()

const WHEAT = 1
const CORN = 2

const rpc = (method, params = []) => new Promise((resolve, reject) => {
  web3.currentProvider.send(
    { jsonrpc: '2.0', id: Date.now(), method, params },
    (error, response) => error ? reject(error) : resolve(response)
  )
})

const wait = async (seconds) => {
  await rpc('evm_increaseTime', [seconds])
  await rpc('evm_mine')
}

const toBN = (value) => web3.utils.toBN(value)
const balanceOf = async (address) => toBN(await web3.eth.getBalance(address))

contract('FarmGame', ([admin, farmer, buyer]) => {
  let game, price
  const salePrice = web3.utils.toWei('0.05', 'ether')

  beforeEach(async () => {
    game = await FarmGame.new({ from: admin })
    price = await game.plotPrice()
  })

  const seedPrice = toBN(web3.utils.toWei('0.01', 'ether'))
  const payout = toBN(web3.utils.toWei('0.03', 'ether')) // seed price + 0.02 interest
  const oneEther = web3.utils.toWei('1', 'ether')

  const buyCrop = (crop, from = farmer) => game.buyCrop(crop, { from, value: seedPrice })

  const count = async (owner, crop) => (await game.inventory(owner, crop)).toString()

  describe('buying plots', () => {
    it('gives the plot to the buyer', async () => {
      await game.buyPlot({ from: farmer, value: price })
      assert.equal((await game.plotCount()).toString(), '1')
      assert.equal((await game.plots(0)).owner, farmer)
    })

    it('rejects a payment below the price', async () => {
      await game.buyPlot({ from: farmer, value: price.sub(toBN(1)) })
        .should.be.rejectedWith('Not enough ETH')
    })

    it('refunds the extra ETH', async () => {
      await game.buyPlot({ from: farmer, value: price.mul(toBN(3)) })
      assert.equal((await balanceOf(game.address)).toString(), price.toString())
    })
  })

  describe('buying crops', () => {
    it('adds the crop to the inventory', async () => {
      await buyCrop(CORN)
      assert.equal(await count(farmer, CORN), '1')
    })

    it('rejects a low payment and unknown crops', async () => {
      await game.buyCrop(WHEAT, { from: farmer, value: 1 }).should.be.rejectedWith('Not enough ETH')
      await game.buyCrop(0, { from: farmer, value: seedPrice }).should.be.rejectedWith('Unknown crop')
      await game.buyCrop(3, { from: farmer, value: seedPrice }).should.be.rejectedWith('Unknown crop')
    })

    it('refunds the extra ETH', async () => {
      await game.buyCrop(WHEAT, { from: farmer, value: seedPrice.mul(toBN(3)) })
      assert.equal((await balanceOf(game.address)).toString(), seedPrice.toString())
    })
  })

  describe('planting and harvesting', () => {
    beforeEach(async () => {
      await game.fund({ from: admin, value: oneEther })
      await game.buyPlot({ from: farmer, value: price })
      await buyCrop(WHEAT)
      await buyCrop(CORN)
    })

    it('uses one crop from the inventory and reserves the payout', async () => {
      await game.plant(0, CORN, { from: farmer })
      assert.equal(await count(farmer, CORN), '0')
      assert.equal((await game.reserved()).toString(), payout.toString())
    })

    it('pays 0.03 ETH on harvest after 60 seconds', async () => {
      await game.plant(0, CORN, { from: farmer })
      await wait(61)
      const before = await balanceOf(farmer)
      const result = await game.harvest(0, { from: farmer })
      const tx = await web3.eth.getTransaction(result.tx)
      const gasPaid = toBN(result.receipt.effectiveGasPrice || tx.gasPrice).mul(toBN(result.receipt.gasUsed))

      assert.equal((await balanceOf(farmer)).sub(before).add(gasPaid).toString(), payout.toString())
      assert.equal((await game.reserved()).toString(), '0')
      assert.equal((await game.plots(0)).crop.toString(), '0')
      assert.equal(await count(farmer, CORN), '0')
    })

    it('rejects planting a crop you do not have', async () => {
      await game.plant(0, WHEAT, { from: farmer })
      await wait(61)
      await game.harvest(0, { from: farmer })
      await game.plant(0, WHEAT, { from: farmer }).should.be.rejectedWith('Not enough crops')
    })

    it('rejects an early harvest', async () => {
      await game.plant(0, WHEAT, { from: farmer })
      await game.harvest(0, { from: farmer }).should.be.rejectedWith('Not ready')
    })

    it('rejects harvesting an empty plot', async () => {
      await game.harvest(0, { from: farmer }).should.be.rejectedWith('Nothing planted')
    })

    it('rejects harvesting twice', async () => {
      await game.plant(0, WHEAT, { from: farmer })
      await wait(61)
      await game.harvest(0, { from: farmer })
      await game.harvest(0, { from: farmer }).should.be.rejectedWith('Nothing planted')
    })

    it('rejects planting over a growing crop', async () => {
      await game.plant(0, WHEAT, { from: farmer })
      await game.plant(0, CORN, { from: farmer }).should.be.rejectedWith('Plot is busy')
    })

    it('rejects unknown crop types', async () => {
      await game.plant(0, 0, { from: farmer }).should.be.rejectedWith('Unknown crop')
      await game.plant(0, 3, { from: farmer }).should.be.rejectedWith('Unknown crop')
    })

    it('only lets the owner plant and harvest', async () => {
      await game.plant(0, WHEAT, { from: buyer }).should.be.rejectedWith('Not your plot')
      await game.plant(0, WHEAT, { from: farmer })
      await wait(61)
      await game.harvest(0, { from: buyer }).should.be.rejectedWith('Not your plot')
    })
  })

  describe('reward pool', () => {
    beforeEach(async () => {
      await game.buyPlot({ from: farmer, value: price })
      await buyCrop(WHEAT)
    })

    it('refuses planting when it cannot pay the harvest', async () => {
      // the contract holds 0.02 ETH (plot + crop), less than the 0.03 payout
      await game.plant(0, WHEAT, { from: farmer }).should.be.rejectedWith('Pool too low')
    })

    it('keeps the promised ETH when the admin withdraws', async () => {
      await game.fund({ from: admin, value: oneEther })
      await game.plant(0, WHEAT, { from: farmer })
      await game.withdraw({ from: admin })
      assert.equal((await balanceOf(game.address)).toString(), payout.toString())
      await wait(61)
      await game.harvest(0, { from: farmer })
      assert.equal((await balanceOf(game.address)).toString(), '0')
    })

    it('can only be funded by the admin', async () => {
      await game.fund({ from: farmer, value: 1 }).should.be.rejectedWith('Only admin')
    })
  })

  describe('selling crops', () => {
    beforeEach(async () => {
      await buyCrop(WHEAT)
    })

    it('holds the listed crop so it cannot be sold twice', async () => {
      await game.listCrop(WHEAT, 1, salePrice, { from: farmer })
      assert.equal(await count(farmer, WHEAT), '0')
      await game.listCrop(WHEAT, 1, salePrice, { from: farmer })
        .should.be.rejectedWith('Not enough crops')
    })

    it('moves the crop to the buyer and pays the seller', async () => {
      await game.listCrop(WHEAT, 1, salePrice, { from: farmer })
      const before = await balanceOf(farmer)
      await game.buyListing(0, { from: buyer, value: toBN(salePrice).mul(toBN(2)) })

      assert.equal(await count(buyer, WHEAT), '1')
      assert.equal((await balanceOf(farmer)).sub(before).toString(), salePrice)
      // only the first crop purchase stays in the contract: the extra was refunded
      assert.equal((await balanceOf(game.address)).toString(), seedPrice.toString())
    })

    it('rejects a second purchase', async () => {
      await game.listCrop(WHEAT, 1, salePrice, { from: farmer })
      await game.buyListing(0, { from: buyer, value: salePrice })
      await game.buyListing(0, { from: buyer, value: salePrice })
        .should.be.rejectedWith('Listing closed')
    })

    it('rejects a low payment and buying your own listing', async () => {
      await game.listCrop(WHEAT, 1, salePrice, { from: farmer })
      await game.buyListing(0, { from: buyer, value: 1 }).should.be.rejectedWith('Not enough ETH')
      await game.buyListing(0, { from: farmer, value: salePrice })
        .should.be.rejectedWith('Own listing')
    })

    it('gives the crop back on cancel, to the seller only', async () => {
      await game.listCrop(WHEAT, 1, salePrice, { from: farmer })
      await game.cancelListing(0, { from: buyer }).should.be.rejectedWith('Not your listing')
      await game.cancelListing(0, { from: farmer })
      assert.equal(await count(farmer, WHEAT), '1')
      await game.cancelListing(0, { from: farmer }).should.be.rejectedWith('Listing closed')
    })

    it('rejects an empty amount or a zero price', async () => {
      await game.listCrop(WHEAT, 0, salePrice, { from: farmer }).should.be.rejectedWith('Empty listing')
      await game.listCrop(WHEAT, 1, 0, { from: farmer }).should.be.rejectedWith('Price is zero')
    })
  })

  describe('selling plots', () => {
    beforeEach(async () => {
      await game.fund({ from: admin, value: oneEther })
      await game.buyPlot({ from: farmer, value: price })
      await buyCrop(WHEAT)
    })

    it('transfers the plot to the buyer', async () => {
      await game.listPlot(0, salePrice, { from: farmer })
      await game.buyListing(0, { from: buyer, value: salePrice })
      assert.equal((await game.plots(0)).owner, buyer)
      await buyCrop(WHEAT, buyer)
      await game.plant(0, WHEAT, { from: buyer })
    })

    it('locks a listed plot until it is cancelled', async () => {
      await game.listPlot(0, salePrice, { from: farmer })
      await game.plant(0, WHEAT, { from: farmer }).should.be.rejectedWith('Plot is listed')
      await game.listPlot(0, salePrice, { from: farmer }).should.be.rejectedWith('Plot is listed')
      await game.cancelListing(0, { from: farmer })
      await game.plant(0, WHEAT, { from: farmer })
    })

    it('rejects listing a planted plot or a plot you do not own', async () => {
      await game.listPlot(0, salePrice, { from: buyer }).should.be.rejectedWith('Not your plot')
      await game.plant(0, WHEAT, { from: farmer })
      await game.listPlot(0, salePrice, { from: farmer }).should.be.rejectedWith('Plot is busy')
    })
  })

  describe('admin', () => {
    it('changes the plot price', async () => {
      await game.setPlotPrice(123, { from: admin })
      assert.equal((await game.plotPrice()).toString(), '123')
    })

    it('withdraws the collected ETH', async () => {
      await game.buyPlot({ from: farmer, value: price })
      await game.withdraw({ from: admin })
      assert.equal((await balanceOf(game.address)).toString(), '0')
    })

    it('blocks everyone else', async () => {
      await game.setPlotPrice(1, { from: farmer }).should.be.rejectedWith('Only admin')
      await game.withdraw({ from: farmer }).should.be.rejectedWith('Only admin')
    })
  })
})
