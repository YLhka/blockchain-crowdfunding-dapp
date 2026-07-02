const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const Crowdfunding = await hre.ethers.getContractFactory("Crowdfunding");
  const crowdfunding = await Crowdfunding.deploy();
  await crowdfunding.waitForDeployment();

  const address = await crowdfunding.getAddress();
  const configPath = path.join(__dirname, "..", "src", "js", "contract-address.js");
  fs.writeFileSync(
    configPath,
    `export const CONTRACT_ADDRESS = "${address}";\n`,
    "utf8"
  );

  console.log(`Crowdfunding deployed to ${address}`);
  console.log(`Frontend config written to ${configPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
