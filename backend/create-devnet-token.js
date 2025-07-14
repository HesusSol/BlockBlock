const { Connection, Keypair, clusterApiUrl } = require("@solana/web3.js");
const {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} = require("@solana/spl-token");

async function createDevnetToken() {
  try {
    // Connect to devnet
    const connection = new Connection(clusterApiUrl("devnet"), "confirmed");

    // Load our app wallet
    const privateKeyArray = [
      204, 115, 221, 45, 159, 177, 232, 7, 233, 0, 204, 117, 225, 134, 0, 159,
      181, 1, 236, 160, 121, 203, 163, 152, 164, 147, 78, 129, 74, 154, 96, 161,
      19, 194, 140, 59, 59, 138, 8, 224, 4, 204, 190, 63, 102, 31, 42, 93, 92,
      165, 2, 238, 106, 32, 224, 107, 59, 160, 214, 128, 105, 187, 245, 228,
    ];
    const payer = Keypair.fromSecretKey(new Uint8Array(privateKeyArray));

    console.log("App wallet public key:", payer.publicKey.toString());

    // Check wallet balance
    const balance = await connection.getBalance(payer.publicKey);
    console.log("Wallet balance:", balance / 1e9, "SOL");

    if (balance === 0) {
      console.log(
        "\n⚠️  Wallet has no SOL! Please airdrop some devnet SOL first:"
      );
      console.log(
        `   Run: curl -X POST -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1, "method":"requestAirdrop", "params":["${payer.publicKey.toString()}", 2000000000]}' https://api.devnet.solana.com`
      );
      console.log(
        `   Or visit: https://faucet.solana.com/ and request airdrop for: ${payer.publicKey.toString()}`
      );
      return;
    }

    console.log("\nCreating test token mint...");

    // Create mint
    const mint = await createMint(
      connection,
      payer, // Fee payer
      payer.publicKey, // Mint authority
      payer.publicKey, // Freeze authority
      6 // Decimals
    );

    console.log("✅ Token mint created:", mint.toString());

    // Create token account for our app wallet
    const tokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      payer,
      mint,
      payer.publicKey
    );

    console.log("✅ Token account created:", tokenAccount.address.toString());

    // Mint some tokens to our app wallet (1 million tokens)
    await mintTo(
      connection,
      payer,
      mint,
      tokenAccount.address,
      payer.publicKey,
      1000000 * 10 ** 6 // 1 million tokens with 6 decimals
    );

    console.log("✅ Minted 1,000,000 test tokens to app wallet");

    console.log("\n📝 Update your config.env file with:");
    console.log(`BETTING_TOKEN_MINT=${mint.toString()}`);

    return mint.toString();
  } catch (error) {
    console.error("Error creating token:", error);

    if (error.message.includes("blockhash")) {
      console.log(
        "\n💡 This might be a network connectivity issue. Please try again."
      );
    } else if (error.message.includes("insufficient funds")) {
      console.log(
        "\n💡 The wallet needs more SOL for transaction fees. Please airdrop more SOL."
      );
    }
  }
}

createDevnetToken();
