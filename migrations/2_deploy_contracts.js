const FarmGame = artifacts.require("FarmGame");

module.exports = function(deployer) {
  deployer.deploy(FarmGame);
};
