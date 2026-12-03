// Prepares the LOCAL demo after `truffle migrate --reset`:
//   truffle exec scripts/setup-demo.js
// Gives the 2nd and 3rd Ganache accounts exactly 0.05 ETH and fills the reward pool.
const FarmGame = artifacts.require('FarmGame')

module.exports = async function (callback) {
  try {
    const { toBN, toWei, fromWei } = web3.utils
    // chain ID 1337 is the local Ganache chain: never move funds anywhere else
    if (Number(await web3.eth.getChainId()) !== 1337) {
      throw new Error('This script only runs on the local Ganache chain.')
    }

    const accounts = await web3.eth.getAccounts()
    const admin = accounts[0]
    const target = toBN(toWei('0.05', 'ether'))
    const gasPrice = toBN(await web3.eth.getGasPrice())
    const fee = gasPrice.mul(toBN(21000))

    for (const player of accounts.slice(1, 3)) {
      const balance = toBN(await web3.eth.getBalance(player))
      if (balance.lt(target)) {
        await web3.eth.sendTransaction({ from: admin, to: player, value: target.sub(balance).toString() })
      } else if (balance.gt(target.add(fee))) {
        // the player pays the fee, so exactly the target remains
        await web3.eth.sendTransaction({
          from: player,
          to: admin,
          value: balance.sub(target).sub(fee).toString(),
          gas: 21000,
          gasPrice: gasPrice.toString()
        })
      }
      console.log('player', player, fromWei(await web3.eth.getBalance(player)), 'ETH')
    }

    const game = await FarmGame.deployed()
    const pool = toBN(await web3.eth.getBalance(game.address))
    const wanted = toBN(toWei('1', 'ether'))
    if (pool.lt(wanted)) {
      await game.fund({ from: admin, value: wanted.sub(pool).toString() })
    }
    console.log('reward pool', fromWei(await web3.eth.getBalance(game.address)), 'ETH')
    console.log('admin', admin)
    callback()
  } catch (error) {
    callback(error)
  }
}
