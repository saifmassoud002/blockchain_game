require('babel-register');
require('babel-polyfill');

let testChain; // one shared instance for the whole test run

module.exports = {
  networks: {
    development: {
      host: "127.0.0.1",
      port: 7545,
      network_id: "*" // Match any network id
    },
    // test chain inside the Truffle process: `truffle test --network test`
    test: {
      provider: () => testChain || (testChain = require('ganache').provider({
        chain: { networkId: 1337 }, logging: { quiet: true }
      })),
      network_id: 1337
    },
  },
  contracts_directory: './src/contracts/',
  contracts_build_directory: './src/abis/',
  compilers: {
    solc: {
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  }
}
