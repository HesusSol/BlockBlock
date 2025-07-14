const {
  Connection,
  PublicKey,
  Keypair,
  LAMPORTS_PER_SOL,
  Transaction,
  SystemProgram,
  TransactionInstruction,
} = require("@solana/web3.js");
const {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddress,
  createTransferInstruction,
  createAssociatedTokenAccountInstruction,
  getAccount,
} = require("@solana/spl-token");

class SolanaService {
  constructor() {
    this.connection = new Connection(
      process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com",
      "confirmed"
    );

    // Initialize app wallet from environment variable
    const privateKeyArray = process.env.APP_WALLET_PRIVATE_KEY.split(",").map(
      (num) => parseInt(num)
    );
    this.appWalletKeypair = Keypair.fromSecretKey(
      new Uint8Array(privateKeyArray)
    );

    // Token configuration
    this.bettingTokenMint = new PublicKey(process.env.BETTING_TOKEN_MINT);
    this.tokenProgramId = TOKEN_PROGRAM_ID;

    console.log(
      "Solana Service initialized on",
      process.env.SOLANA_NETWORK || "devnet"
    );
    console.log("App Wallet:", this.appWalletKeypair.publicKey.toString());
    console.log("Betting Token Mint:", this.bettingTokenMint.toString());
  }

  // Get SOL balance for a wallet
  async getSolBalance(walletAddress) {
    try {
      const publicKey = new PublicKey(walletAddress);
      const balance = await this.connection.getBalance(publicKey);
      return balance / LAMPORTS_PER_SOL;
    } catch (error) {
      console.error("Error getting SOL balance:", error);
      throw error;
    }
  }

  // Get token account address for a wallet
  async getTokenAccountAddress(walletAddress) {
    try {
      const walletPubkey = new PublicKey(walletAddress);
      const tokenAccount = await getAssociatedTokenAddress(
        this.bettingTokenMint,
        walletPubkey
      );
      return tokenAccount;
    } catch (error) {
      console.error("Error getting token account address:", error);
      throw error;
    }
  }

  // Get token balance for a wallet
  async getTokenBalance(walletAddress) {
    try {
      const tokenAccount = await this.getTokenAccountAddress(walletAddress);
      const accountInfo = await this.connection.getAccountInfo(tokenAccount);

      if (!accountInfo) return 0;

      // Use SPL token library to get account info
      try {
        const account = await getAccount(this.connection, tokenAccount);
        const tokenDecimals = await this.getTokenDecimals();
        return Number(account.amount) / Math.pow(10, tokenDecimals);
      } catch (accountError) {
        console.log("Token account does not exist for wallet:", walletAddress);
        return 0;
      }
    } catch (error) {
      console.error("Error getting token balance:", error);
      return 0;
    }
  }

  // Check if token account exists for a wallet
  async checkTokenAccountExists(walletAddress) {
    try {
      const tokenAccount = await this.getTokenAccountAddress(walletAddress);
      const accountInfo = await this.connection.getAccountInfo(tokenAccount);
      return accountInfo !== null;
    } catch (error) {
      console.error("Error checking token account:", error);
      return false;
    }
  }

  // Get token decimals
  async getTokenDecimals() {
    try {
      const mintInfo = await this.connection.getAccountInfo(
        this.bettingTokenMint
      );
      if (mintInfo && mintInfo.data) {
        // For SPL tokens, decimals are at byte offset 44
        const decimals = mintInfo.data[44];
        console.log("Token decimals from mint account:", decimals);
        return decimals;
      }
      console.log("Could not read decimals from mint account, using default 6");
      return 6; // Default to 6 decimals for most SPL tokens
    } catch (error) {
      console.error("Error getting token decimals:", error);
      return 6;
    }
  }

  // Verify a transaction
  async verifyTransaction(txSignature) {
    try {
      const transaction = await this.connection.getTransaction(txSignature, {
        commitment: "confirmed",
      });

      if (!transaction) {
        return { verified: false, error: "Transaction not found" };
      }

      return {
        verified: true,
        transaction: transaction,
        slot: transaction.slot,
        blockTime: transaction.blockTime,
      };
    } catch (error) {
      console.error("Error verifying transaction:", error);
      return { verified: false, error: error.message };
    }
  }

  // Send token transfer (for payouts)
  async sendTokenTransfer(toWalletAddress, amount) {
    try {
      const toWalletPubkey = new PublicKey(toWalletAddress);
      const tokenDecimals = await this.getTokenDecimals();
      const tokenAmount = Math.floor(amount * Math.pow(10, tokenDecimals));

      console.log(
        `Sending ${amount} tokens (${tokenAmount} smallest units) to ${toWalletAddress}`
      );

      // Get token accounts
      const fromTokenAccount = await this.getTokenAccountAddress(
        this.appWalletKeypair.publicKey.toString()
      );
      const toTokenAccount = await this.getTokenAccountAddress(toWalletAddress);

      console.log(`From token account: ${fromTokenAccount.toString()}`);
      console.log(`To token account: ${toTokenAccount.toString()}`);

      // Create transaction
      const transaction = new Transaction();

      // Check if destination token account exists
      try {
        await getAccount(this.connection, toTokenAccount);
        console.log("Destination token account exists");
      } catch (error) {
        console.log("Destination token account does not exist, creating it...");
        // Create associated token account instruction
        const createAccountInstruction =
          createAssociatedTokenAccountInstruction(
            this.appWalletKeypair.publicKey, // payer
            toTokenAccount, // associated token account
            toWalletPubkey, // owner
            this.bettingTokenMint // mint
          );
        transaction.add(createAccountInstruction);
      }

      // Create transfer instruction
      const transferInstruction = createTransferInstruction(
        fromTokenAccount,
        toTokenAccount,
        this.appWalletKeypair.publicKey,
        tokenAmount
      );

      transaction.add(transferInstruction);

      // Get recent blockhash
      const { blockhash } = await this.connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = this.appWalletKeypair.publicKey;

      // Sign and send transaction
      transaction.sign(this.appWalletKeypair);
      console.log("Sending transaction...");
      const txSignature = await this.connection.sendRawTransaction(
        transaction.serialize()
      );
      console.log(`Transaction signature: ${txSignature}`);

      // Wait for confirmation
      await this.connection.confirmTransaction(txSignature, "confirmed");
      console.log("Transaction confirmed");

      return {
        success: true,
        txSignature: txSignature,
        amount: amount,
        to: toWalletAddress,
      };
    } catch (error) {
      console.error("Error sending token transfer:", error);
      return {
        success: false,
        error: error.message,
      };
    }
  } // Send tokens (alias for sendTokenTransfer, used by faucet)
  async sendTokens(toWalletAddress, amount) {
    return await this.sendTokenTransfer(toWalletAddress, amount);
  }

  // Transfer tokens from user to app wallet (for betting)
  async transferTokensFromUser(fromWalletAddress, amount, hoodName, groupName) {
    try {
      console.log(
        `Creating transfer from user ${fromWalletAddress} to app wallet`
      );

      const fromWalletPubkey = new PublicKey(fromWalletAddress);
      const tokenDecimals = await this.getTokenDecimals();
      const tokenAmount = Math.floor(amount * Math.pow(10, tokenDecimals));

      // Get token accounts
      const fromTokenAccount = await this.getTokenAccountAddress(
        fromWalletAddress
      );
      const toTokenAccount = await this.getTokenAccountAddress(
        this.appWalletKeypair.publicKey.toString()
      );

      console.log(`From token account: ${fromTokenAccount.toString()}`);
      console.log(`To token account: ${toTokenAccount.toString()}`);

      // Create transaction
      const transaction = new Transaction();

      // Check if app wallet token account exists
      try {
        await getAccount(this.connection, toTokenAccount);
        console.log("App token account exists");
      } catch (error) {
        console.log("App token account does not exist, creating it...");
        // Create associated token account instruction for app wallet
        const createAccountInstruction =
          createAssociatedTokenAccountInstruction(
            this.appWalletKeypair.publicKey, // payer (app wallet pays for account creation)
            toTokenAccount, // associated token account
            this.appWalletKeypair.publicKey, // owner (app wallet)
            this.bettingTokenMint // mint
          );
        transaction.add(createAccountInstruction);
      }

      // Create transfer instruction (from user to app)
      const transferInstruction = createTransferInstruction(
        fromTokenAccount,
        toTokenAccount,
        fromWalletPubkey, // user's wallet is the authority
        tokenAmount
      );

      transaction.add(transferInstruction);

      // Get recent blockhash
      const { blockhash } = await this.connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = fromWalletPubkey; // User pays the transaction fee

      // Note: This transaction needs to be signed by the user
      // For now, we'll return an error indicating that backend-only transfers aren't possible
      // without user signature due to Solana's security model

      return {
        success: false,
        error:
          "Backend-only transfers require user signature. Use the existing bet/create and bet/submit flow.",
        requiresUserSignature: true,
      };
    } catch (error) {
      console.error("Error creating transfer from user:", error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // Get app wallet token balance
  async getAppWalletTokenBalance() {
    try {
      return await this.getTokenBalance(
        this.appWalletKeypair.publicKey.toString()
      );
    } catch (error) {
      console.error("Error getting app wallet token balance:", error);
      return 0;
    }
  }

  // Create betting transaction for user to sign (using tokens)
  async createBetTransaction(fromWalletAddress, amount, hoodName, groupName) {
    try {
      console.log(
        `Creating bet transaction for ${fromWalletAddress}, amount: ${amount}`
      );

      const fromPubkey = new PublicKey(fromWalletAddress);
      const tokenDecimals = await this.getTokenDecimals();
      const tokenAmount = Math.floor(amount * Math.pow(10, tokenDecimals));

      console.log(
        `Token decimals: ${tokenDecimals}, Token amount: ${tokenAmount}`
      );

      // Get token accounts
      const fromTokenAccount = await this.getTokenAccountAddress(
        fromWalletAddress
      );
      const toTokenAccount = await this.getTokenAccountAddress(
        this.appWalletKeypair.publicKey.toString()
      );

      console.log(`From token account: ${fromTokenAccount.toString()}`);
      console.log(`To token account: ${toTokenAccount.toString()}`);

      // Check if token accounts exist
      const fromAccountExists = await this.checkTokenAccountExists(
        fromWalletAddress
      );
      const toAccountExists = await this.checkTokenAccountExists(
        this.appWalletKeypair.publicKey.toString()
      );

      console.log(
        `From account exists: ${fromAccountExists}, To account exists: ${toAccountExists}`
      );

      // Check if user has sufficient token balance
      const userTokenBalance = await this.getTokenBalance(fromWalletAddress);
      console.log(`User token balance: ${userTokenBalance}`);

      if (userTokenBalance < amount) {
        throw new Error(
          `Insufficient token balance. Required: ${amount}, Available: ${userTokenBalance}`
        );
      }

      // Create transaction
      const transaction = new Transaction();

      // Create user's token account if it doesn't exist
      if (!fromAccountExists) {
        console.log("Adding instruction to create user token account");
        const createFromATA = createAssociatedTokenAccountInstruction(
          fromPubkey, // payer
          fromTokenAccount, // associatedToken
          fromPubkey, // owner
          this.bettingTokenMint // mint
        );
        transaction.add(createFromATA);
      }

      // Create app's token account if it doesn't exist
      if (!toAccountExists) {
        console.log("Adding instruction to create app token account");
        const createToATA = createAssociatedTokenAccountInstruction(
          fromPubkey, // payer (user pays for app's ATA creation)
          toTokenAccount, // associatedToken
          this.appWalletKeypair.publicKey, // owner
          this.bettingTokenMint // mint
        );
        transaction.add(createToATA);
      }

      // Add transfer instruction
      console.log("Adding token transfer instruction");
      const transferInstruction = createTransferInstruction(
        fromTokenAccount,
        toTokenAccount,
        fromPubkey,
        tokenAmount
      );
      transaction.add(transferInstruction);

      // Add memo instruction with bet details for tracking
      const memoText = `BET:${hoodName}:${groupName}:${amount}:${Date.now()}`;
      const memoData = new TextEncoder().encode(memoText);
      const memoInstruction = new TransactionInstruction({
        keys: [],
        programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
        data: memoData,
      });
      transaction.add(memoInstruction);

      // Get recent blockhash
      const { blockhash } = await this.connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = fromPubkey;

      console.log(
        `Transaction created with ${transaction.instructions.length} instructions`
      );

      // Serialize transaction for frontend to sign
      const serializedTransaction = transaction.serialize({
        requireAllSignatures: false,
      });

      return {
        transaction: Array.from(serializedTransaction),
        appWallet: this.appWalletKeypair.publicKey.toString(),
        amount: amount,
        tokenAmount: tokenAmount,
        memo: memoText,
        accountsCreated: {
          userAccount: !fromAccountExists,
          appAccount: !toAccountExists,
        },
      };
    } catch (error) {
      console.error("Error creating bet transaction:", error);
      throw error;
    }
  }

  // Submit signed betting transaction
  async submitSignedTransaction(signedTransactionData, betData) {
    try {
      console.log("Submitting signed transaction...");

      // Convert array back to Uint8Array
      const signedTransaction = new Uint8Array(signedTransactionData);

      // Send the transaction
      const txSignature = await this.connection.sendRawTransaction(
        signedTransaction
      );

      console.log(
        "Transaction sent, waiting for confirmation. TX:",
        txSignature
      );

      // Wait for confirmation
      await this.connection.confirmTransaction(txSignature, "confirmed");

      console.log("Bet transaction confirmed:", txSignature);
      console.log("Bet details:", betData);

      return {
        success: true,
        txSignature: txSignature,
        betData: betData,
      };
    } catch (error) {
      console.error("Error submitting signed transaction:", error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // Create payout transaction (using tokens)
  async createPayoutTransaction(toWalletAddress, amount, memo) {
    try {
      const toWalletPubkey = new PublicKey(toWalletAddress);
      const tokenDecimals = await this.getTokenDecimals();
      const tokenAmount = Math.floor(amount * Math.pow(10, tokenDecimals));

      // Get token accounts
      const fromTokenAccount = await this.getTokenAccountAddress(
        this.appWalletKeypair.publicKey.toString()
      );
      const toTokenAccount = await this.getTokenAccountAddress(toWalletAddress);

      // Check if recipient has a token account
      const toAccountExists = await this.checkTokenAccountExists(
        toWalletAddress
      );

      // Create transaction
      const transaction = new Transaction();

      // Create recipient's token account if it doesn't exist
      if (!toAccountExists) {
        const createToATA = createAssociatedTokenAccountInstruction(
          this.appWalletKeypair.publicKey, // payer (app pays for user's ATA creation)
          toTokenAccount, // associatedToken
          toWalletPubkey, // owner
          this.bettingTokenMint // mint
        );
        transaction.add(createToATA);
      }

      // Add transfer instruction
      const transferInstruction = createTransferInstruction(
        fromTokenAccount,
        toTokenAccount,
        this.appWalletKeypair.publicKey,
        tokenAmount
      );
      transaction.add(transferInstruction);

      // Add memo instruction if provided
      if (memo) {
        const memoData = new TextEncoder().encode(memo);
        const memoInstruction = new TransactionInstruction({
          keys: [],
          programId: new PublicKey(
            "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
          ),
          data: memoData,
        });
        transaction.add(memoInstruction);
      }

      // Get recent blockhash
      const { blockhash } = await this.connection.getLatestBlockhash();
      transaction.recentBlockhash = blockhash;
      transaction.feePayer = this.appWalletKeypair.publicKey;

      // Sign transaction with app wallet
      transaction.sign(this.appWalletKeypair);

      // Send the transaction
      const txSignature = await this.connection.sendRawTransaction(
        transaction.serialize()
      );

      // Wait for confirmation
      await this.connection.confirmTransaction(txSignature, "confirmed");

      return {
        success: true,
        txSignature: txSignature,
        amount: amount,
        to: toWalletAddress,
        memo: memo,
        accountCreated: !toAccountExists,
      };
    } catch (error) {
      console.error("Error creating payout transaction:", error);
      return {
        success: false,
        error: error.message,
      };
    }
  }
}

module.exports = SolanaService;
