const { Keypair } = require("@solana/web3.js");

// Generate a new keypair for devnet
const keypair = Keypair.generate();

console.log("New Devnet Wallet Generated:");
console.log("Public Key:", keypair.publicKey.toString());
console.log("Private Key Array:", Array.from(keypair.secretKey).join(","));

// Save to file for reference
const fs = require("fs");
const walletData = {
  publicKey: keypair.publicKey.toString(),
  privateKey: Array.from(keypair.secretKey),
  privateKeyString: Array.from(keypair.secretKey).join(","),
};

fs.writeFileSync("devnet-wallet.json", JSON.stringify(walletData, null, 2));
console.log("\nWallet saved to devnet-wallet.json");
console.log("\nTo use this wallet, update your config.env file with:");
console.log(`APP_WALLET_PRIVATE_KEY=${walletData.privateKeyString}`);
