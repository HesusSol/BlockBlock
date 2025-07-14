const {
  Connection,
  Keypair,
  clusterApiUrl,
  LAMPORTS_PER_SOL,
} = require("@solana/web3.js");

async function requestAirdrop() {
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

    // Check current balance
    let balance = await connection.getBalance(payer.publicKey);
    console.log("Current balance:", balance / LAMPORTS_PER_SOL, "SOL");

    // Request airdrop (2 SOL)
    console.log("\nRequesting 2 SOL airdrop...");
    const signature = await connection.requestAirdrop(
      payer.publicKey,
      2 * LAMPORTS_PER_SOL
    );

    console.log("Airdrop signature:", signature);
    console.log("Waiting for confirmation...");

    // Wait for confirmation
    await connection.confirmTransaction(signature);

    // Check new balance
    balance = await connection.getBalance(payer.publicKey);
    console.log("✅ New balance:", balance / LAMPORTS_PER_SOL, "SOL");

    console.log("\n🎉 Airdrop successful! You can now create the token.");
  } catch (error) {
    console.error("Error requesting airdrop:", error);

    if (error.message.includes("429")) {
      console.log(
        "\n💡 Rate limited. Please wait a few minutes and try again, or use the web faucet:"
      );
      console.log("   https://faucet.solana.com/");
    }
  }
}

requestAirdrop();
