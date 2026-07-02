const { task } = require("hardhat/config");

task("chain-info", "Prints current network and chain id").setAction(async (_, hre) => {
  const chainId = await hre.ethers.provider.getNetwork().then((network) => network.chainId);
  console.log(`network=${hre.network.name}`);
  console.log(`chainId=${chainId}`);
});
