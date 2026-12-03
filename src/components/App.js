import React, { Component } from 'react'
import Web3 from 'web3'
import './App.css'
import FarmGame from '../abis/FarmGame.json'

const CROPS = { 1: 'Wheat 🌾', 2: 'Corn 🌽' }
const GROWTH_TIME = 60 // seconds, same value as in the contract
// same values as in the contract, in wei
const SEED_PRICE = '10000000000000000' // 0.01 ETH: price of one crop
const PAYOUT = '30000000000000000' // 0.03 ETH: paid at harvest
// maximum gas per transaction (only the gas used is paid). The default of this
// web3 version (90000) is too low for listings, which need about 165000.
const GAS_LIMIT = 300000

let utils // web3 helpers, set once connected

// the amount typed in ETH, converted to wei
const toWei = (value) => utils.toWei(value.trim() || '0', 'ether')
const toEth = (wei) => utils.fromWei(wei.toString(), 'ether')
const short = (address) => address.slice(0, 6) + '...' + address.slice(-4)

class App extends Component {
  state = {
    account: '',
    admin: '',
    farm: null,
    loaded: false,
    plotPrice: '0',
    plots: [],
    inventory: {},
    listings: [],
    balance: '0',
    reserved: '0',
    wallet: '0',
    message: 'Connecting...',
    busy: false,
    now: Math.floor(Date.now() / 1000)
  }

  async componentDidMount() {
    // updates the growth countdowns every second
    this.timer = setInterval(() => this.setState({ now: Math.floor(Date.now() / 1000) }), 1000)
    try {
      await this.connect()
    } catch (error) {
      this.setState({ message: 'Could not connect: ' + error.message })
    }
  }

  componentWillUnmount() {
    clearInterval(this.timer)
  }

  async connect() {
    if (!window.ethereum) {
      this.setState({ message: 'Install MetaMask to play.' })
      return
    }
    await window.ethereum.enable()
    // by default this web3 version waits for 24 blocks, which never happens on Ganache
    this.web3 = new Web3(window.ethereum, null, { transactionConfirmationBlocks: 1 })
    utils = this.web3.utils
    if (window.ethereum.on) {
      window.ethereum.on('accountsChanged', () => window.location.reload())
      window.ethereum.on('chainChanged', () => window.location.reload())
    }

    const accounts = await this.web3.eth.getAccounts()
    const networkId = await this.web3.eth.net.getId()
    const network = FarmGame.networks[networkId]
    if (!network) {
      this.setState({
        message: `FarmGame is not deployed on network ${networkId}. In MetaMask, select your local network (RPC http://127.0.0.1:7545, chain ID 1337).`
      })
      return
    }
    const farm = new this.web3.eth.Contract(FarmGame.abi, network.address, {
      transactionConfirmationBlocks: 1
    })
    this.setState({ account: accounts[0], farm, message: '' })
    await this.load()
  }

  // reads everything from the contract (free, no transaction)
  async load() {
    const { farm, account } = this.state
    const admin = await farm.methods.admin().call()
    const plotPrice = await farm.methods.plotPrice().call()
    const balance = await this.web3.eth.getBalance(farm.options.address)
    const reserved = await farm.methods.reserved().call()
    const wallet = await this.web3.eth.getBalance(account)

    const plots = []
    const plotCount = Number(await farm.methods.plotCount().call())
    for (let id = 0; id < plotCount; id++) {
      const plot = await farm.methods.plots(id).call()
      plots.push({
        id,
        owner: plot.owner,
        crop: Number(plot.crop),
        plantedAt: Number(plot.plantedAt),
        listed: plot.listed
      })
    }

    const inventory = {}
    for (const crop of Object.keys(CROPS)) {
      inventory[crop] = Number(await farm.methods.inventory(account, crop).call())
    }

    const listings = []
    const listingCount = Number(await farm.methods.listingCount().call())
    for (let id = 0; id < listingCount; id++) {
      const listing = await farm.methods.listings(id).call()
      if (listing.active) {
        listings.push({
          id,
          seller: listing.seller,
          isPlot: listing.isPlot,
          plotId: Number(listing.plotId),
          crop: Number(listing.crop),
          amount: Number(listing.amount),
          price: listing.price.toString()
        })
      }
    }

    this.setState({ admin, plotPrice: plotPrice.toString(), balance, plots, inventory, listings, loaded: true,
      reserved: reserved.toString(), wallet })
  }

  // sends one transaction, then reloads the page data
  async send(buildMethod, value) {
    this.setState({ busy: true, message: 'Confirm the transaction in MetaMask...' })
    try {
      const options = { from: this.state.account, gas: GAS_LIMIT }
      if (value) options.value = value
      await buildMethod(this.state.farm.methods).send(options)
      await this.load()
      this.setState({ message: 'Done.' })
    } catch (error) {
      this.setState({ message: 'Transaction failed: ' + error.message.split('\n')[0] })
    }
    this.setState({ busy: false })
  }

  // reads the form fields and runs the action with them
  submit = (action) => (event) => {
    event.preventDefault()
    const form = event.target
    try {
      action(name => form.elements[name].value)
    } catch (error) {
      this.setState({ message: 'Invalid value: ' + error.message })
    }
  }

  // ETH in the contract that is not already promised to a growing crop
  freePool() {
    return utils.toBN(this.state.balance).sub(utils.toBN(this.state.reserved))
  }

  renderPlot(plot) {
    const { busy, now, inventory } = this.state
    const poolTooLow = this.freePool().lt(utils.toBN(PAYOUT))
    const remaining = plot.plantedAt + GROWTH_TIME - now

    let content
    if (plot.listed) {
      content = <p>For sale (see marketplace)</p>
    } else if (plot.crop === 0) {
      content = (
        <div>
          <div>
            {Object.keys(CROPS).map(crop =>
              <button key={crop} disabled={busy || poolTooLow || !inventory[crop]}
                onClick={() => this.send(m => m.plant(plot.id, crop))}>
                Plant {CROPS[crop]}
              </button>
            )}
          </div>
          {poolTooLow && <p>The reward pool is too low: ask the admin to fund it.</p>}
          <form onSubmit={this.submit(get => {
            const price = toWei(get('price'))
            this.send(m => m.listPlot(plot.id, price))
          })}>
            <input name="price" placeholder="Price in ETH" required />
            <button disabled={busy}>Sell plot</button>
          </form>
        </div>
      )
    } else {
      content = (
        <div>
          <p>{CROPS[plot.crop]} {remaining > 0 ? `ready in ${remaining}s` : 'is ready'}</p>
          <button disabled={busy || remaining > 0} onClick={() => this.send(m => m.harvest(plot.id))}>
            Harvest (+{toEth(PAYOUT)} ETH)
          </button>
        </div>
      )
    }

    return (
      <div className="card-box" key={plot.id}>
        <h3>Plot #{plot.id}</h3>
        {content}
      </div>
    )
  }

  renderListing(listing) {
    const { account, busy } = this.state
    const mine = listing.seller === account
    const item = listing.isPlot
      ? `Plot #${listing.plotId}`
      : `${listing.amount} x ${CROPS[listing.crop]}`

    return (
      <tr key={listing.id}>
        <td>{item}</td>
        <td>{toEth(listing.price)} ETH</td>
        <td>{mine ? 'You' : short(listing.seller)}</td>
        <td>
          {mine
            ? <button disabled={busy} onClick={() => this.send(m => m.cancelListing(listing.id))}>Cancel</button>
            : <button disabled={busy} onClick={() => this.send(m => m.buyListing(listing.id), listing.price)}>Buy</button>
          }
        </td>
      </tr>
    )
  }

  renderFarm() {
    const { account, admin, plots, inventory, listings, plotPrice, balance, reserved, wallet, busy } = this.state
    const myPlots = plots.filter(plot => plot.owner === account)

    return (
      <div>
        <p>My wallet: <strong>{Number(toEth(wallet)).toFixed(4)} ETH</strong></p>
        <section>
          <h2>My plots</h2>
          <button disabled={busy} onClick={() => this.send(m => m.buyPlot(), plotPrice)}>
            Buy a plot ({toEth(plotPrice)} ETH)
          </button>
          <div className="cards">{myPlots.map(plot => this.renderPlot(plot))}</div>
        </section>

        <section>
          <h2>My crops</h2>
          <p>Buy a crop, then sell it, or plant it and receive {toEth(PAYOUT)} ETH at harvest.</p>
          <div className="cards">
            {Object.keys(CROPS).map(crop =>
              <div className="card-box" key={crop}>
                <h3>{CROPS[crop]}: {inventory[crop] || 0}</h3>
                <button disabled={busy} onClick={() => this.send(m => m.buyCrop(crop), SEED_PRICE)}>
                  Buy one ({toEth(SEED_PRICE)} ETH)
                </button>
                <form onSubmit={this.submit(get => {
                  const amount = get('amount')
                  const price = toWei(get('price'))
                  this.send(m => m.listCrop(crop, amount, price))
                })}>
                  <input name="amount" type="number" min="1" placeholder="Amount" required />
                  <input name="price" placeholder="Total price in ETH" required />
                  <button disabled={busy || !inventory[crop]}>Sell</button>
                </form>
              </div>
            )}
          </div>
        </section>

        <section>
          <h2>Marketplace</h2>
          {listings.length === 0
            ? <p>Nothing for sale.</p>
            : <table>
                <thead><tr><th>Item</th><th>Price</th><th>Seller</th><th></th></tr></thead>
                <tbody>{listings.map(listing => this.renderListing(listing))}</tbody>
              </table>
          }
        </section>

        {account === admin &&
          <section>
            <h2>Admin</h2>
            <p>Contract: {toEth(balance)} ETH, of which {toEth(reserved)} ETH is promised to growing crops.</p>
            <form onSubmit={this.submit(get => {
              const amount = toWei(get('amount'))
              this.send(m => m.fund(), amount)
            })}>
              <input name="amount" placeholder="ETH to add to the pool" required />
              <button disabled={busy}>Fund pool</button>
            </form>
            <button disabled={busy} onClick={() => this.send(m => m.withdraw())}>Withdraw {toEth(this.freePool())} ETH</button>
            <form onSubmit={this.submit(get => {
              const price = toWei(get('price'))
              this.send(m => m.setPlotPrice(price))
            })}>
              <input name="price" placeholder="New plot price in ETH" required />
              <button disabled={busy}>Set price</button>
            </form>
          </section>
        }
      </div>
    )
  }

  render() {
    const { account, loaded, message } = this.state
    return (
      <main>
        <header>
          <h1>BlockFarm</h1>
          <small>{account}</small>
        </header>
        {message && <p className="message">{message}</p>}
        {loaded && this.renderFarm()}
      </main>
    )
  }
}

export default App
