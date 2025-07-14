const express = require("express");
const SolanaService = require("../services/solanaService");
const AuthMiddleware = require("../middleware/auth");

const router = express.Router();
const solanaService = new SolanaService();

// Get wallet balances (SOL + Token) - requires authentication
router.get(
  "/:address/balance",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { address } = req.params;
      const user = req.user;

      // Ensure user can only access their own wallet balance
      if (user.walletAddress !== address) {
        return res.status(403).json({
          success: false,
          error: "Access denied. Can only view your own wallet balance.",
          code: "ACCESS_DENIED",
        });
      }

      const [solBalance, tokenBalance] = await Promise.all([
        solanaService.getSolBalance(address),
        solanaService.getTokenBalance(address),
      ]);

      // Update user balances in database
      user.solBalance = solBalance;
      user.tokenBalance = tokenBalance;
      await user.save();

      res.json({
        success: true,
        data: {
          walletAddress: address,
          solBalance: solBalance,
          tokenBalance: tokenBalance,
          tokenMint: process.env.BETTING_TOKEN_MINT,
          username: user.username,
        },
      });
    } catch (error) {
      console.error("Error getting wallet balance:", error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

// Get token metadata - public endpoint
router.get("/token/info", async (req, res) => {
  try {
    const decimals = await solanaService.getTokenDecimals();

    res.json({
      success: true,
      data: {
        mint: process.env.BETTING_TOKEN_MINT,
        decimals: decimals,
        symbol: "HOOD",
        name: "Hood Fight Token",
      },
    });
  } catch (error) {
    console.error("Error getting token info:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Verify transaction - requires authentication
router.post(
  "/transaction/verify",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { txSignature } = req.body;

      if (!txSignature) {
        return res.status(400).json({
          success: false,
          error: "Transaction signature is required",
        });
      }

      const result = await solanaService.verifyTransaction(txSignature);

      res.json({
        success: result.verified,
        data: result,
      });
    } catch (error) {
      console.error("Error verifying transaction:", error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

// Send payout (admin only - should have authentication in production)
router.post("/payout/send", async (req, res) => {
  try {
    const { toWalletAddress, amount, memo } = req.body;

    if (!toWalletAddress || !amount) {
      return res.status(400).json({
        success: false,
        error: "Wallet address and amount are required",
      });
    }

    const result = await solanaService.createPayoutTransaction(
      toWalletAddress,
      amount,
      memo
    );

    if (result.success) {
      // Log the payout for record keeping
      console.log(
        `Payout sent: ${amount} SOL to ${toWalletAddress}, TX: ${result.txSignature}`
      );
      if (memo) {
        console.log(`Memo: ${memo}`);
      }
    }

    res.json(result);
  } catch (error) {
    console.error("Error sending payout:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Simple bet route - simplified transaction handling
router.post(
  "/bet/simple",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { hoodName, groupName, amount } = req.body;
      const user = req.user;

      if (!hoodName || !groupName || !amount) {
        return res.status(400).json({
          success: false,
          error: "All fields are required: hoodName, groupName, amount",
          code: "MISSING_FIELDS",
        });
      }

      if (amount <= 0) {
        return res.status(400).json({
          success: false,
          error: "Bet amount must be greater than 0",
          code: "INVALID_AMOUNT",
        });
      }

      // Check if user has sufficient token balance
      const currentBalance = await solanaService.getTokenBalance(
        user.walletAddress
      );
      if (currentBalance < amount) {
        return res.status(400).json({
          success: false,
          error: `Insufficient balance. You have ${currentBalance} HOOD tokens but tried to bet ${amount}`,
          code: "INSUFFICIENT_FUNDS",
        });
      }

      console.log(
        `Creating bet transaction: ${amount} HOOD from ${user.walletAddress}`
      );
      console.log(`Bet details: ${hoodName} in ${groupName}`);

      // Create transaction for user to sign
      const result = await solanaService.createBetTransaction(
        user.walletAddress,
        amount,
        hoodName,
        groupName
      );

      // Return transaction that frontend can easily handle
      res.json({
        success: true,
        data: {
          transaction: result.transaction, // Serialized transaction bytes
          message: `Sign this transaction to bet ${amount} HOOD tokens on ${hoodName}`,
          amount: amount,
          hoodName: hoodName,
          groupName: groupName,
          appWallet: result.appWallet,
          userBalance: currentBalance,
        },
      });
    } catch (error) {
      console.error("Error creating simple bet transaction:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Failed to create bet transaction",
      });
    }
  }
);

// Submit simple bet transaction
router.post(
  "/bet/simple/submit",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { signedTransactionBytes, betData } = req.body;
      const user = req.user;

      if (!signedTransactionBytes) {
        return res.status(400).json({
          success: false,
          error: "Signed transaction is required",
          code: "MISSING_TRANSACTION",
        });
      }

      console.log(
        `Submitting simple bet transaction for ${user.walletAddress}`
      );

      // Submit the signed transaction
      const result = await solanaService.submitSignedTransaction(
        signedTransactionBytes,
        betData || {
          userId: user.walletAddress,
          hoodName: betData?.hoodName || "Unknown",
          groupName: betData?.groupName || "Unknown",
          amount: betData?.amount || 0,
          timestamp: Date.now(),
        }
      );

      if (!result.success) {
        throw new Error(result.error || "Failed to submit transaction");
      }

      // Update user balance
      const newBalance = await solanaService.getTokenBalance(
        user.walletAddress
      );
      user.tokenBalance = newBalance;
      await user.save();

      res.json({
        success: true,
        data: {
          txSignature: result.txSignature,
          amount: betData?.amount || 0,
          hoodName: betData?.hoodName || "Unknown",
          groupName: betData?.groupName || "Unknown",
          newBalance: newBalance,
          message: `Successfully placed bet!`,
        },
      });
    } catch (error) {
      console.error("Error submitting simple bet:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Failed to submit bet",
      });
    }
  }
);

// Place a bet (create transaction for user to sign) - requires authentication
router.post(
  "/bet/create",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { hoodName, groupName, amount } = req.body;
      const user = req.user;
      const fromWallet = user.walletAddress;

      if (!hoodName || !groupName || !amount) {
        return res.status(400).json({
          success: false,
          error: "All fields are required: hoodName, groupName, amount",
        });
      }

      // Create transaction for the user to sign
      const result = await solanaService.createBetTransaction(
        fromWallet,
        amount,
        hoodName,
        groupName
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error("Error creating bet transaction:", error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

// Submit signed betting transaction - requires authentication
router.post(
  "/bet/submit",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { signedTransaction, betData } = req.body;

      if (!signedTransaction || !betData) {
        return res.status(400).json({
          success: false,
          error: "Signed transaction and bet data are required",
        });
      }

      const result = await solanaService.submitSignedTransaction(
        signedTransaction,
        betData
      );

      if (result.success) {
        res.json({
          success: true,
          data: {
            txSignature: result.txSignature,
            betData: result.betData,
          },
        });
      } else {
        res.json(result);
      }
    } catch (error) {
      console.error("Error submitting bet transaction:", error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

// Get app wallet balance
router.get("/app/balance", async (req, res) => {
  try {
    const tokenBalance = await solanaService.getAppWalletTokenBalance();
    const solBalance = await solanaService.getSolBalance(
      solanaService.appWalletKeypair.publicKey.toString()
    );

    res.json({
      success: true,
      data: {
        appWallet: solanaService.appWalletKeypair.publicKey.toString(),
        tokenBalance: tokenBalance,
        solBalance: solBalance,
      },
    });
  } catch (error) {
    console.error("Error getting app wallet balance:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Test token faucet (devnet only)
router.post(
  "/faucet",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      // Only allow on devnet
      if (process.env.SOLANA_NETWORK !== "devnet") {
        return res.status(403).json({
          success: false,
          error: "Faucet is only available on devnet",
          code: "FAUCET_NOT_AVAILABLE",
        });
      }

      const user = req.user;
      const faucetAmount = 1000; // 1000 tokens

      // Check if user requested tokens recently (simple rate limiting)
      const now = new Date();
      const lastFaucetRequest = user.lastFaucetRequest || new Date(0);
      const timeSinceLastRequest = now - lastFaucetRequest;
      const cooldownMs = 60 * 1000; // 1 minute cooldown

      if (timeSinceLastRequest < cooldownMs) {
        const waitTime = Math.ceil((cooldownMs - timeSinceLastRequest) / 1000);
        return res.status(429).json({
          success: false,
          error: `Please wait ${waitTime} seconds before requesting tokens again`,
          code: "RATE_LIMITED",
          waitTime: waitTime,
        });
      }

      // Send tokens from app wallet to user
      const result = await solanaService.sendTokens(
        user.walletAddress,
        faucetAmount
      );

      if (result.success) {
        // Update user's last faucet request time
        user.lastFaucetRequest = now;
        await user.save();

        // Update user's token balance
        const newBalance = await solanaService.getTokenBalance(
          user.walletAddress
        );
        user.tokenBalance = newBalance;
        await user.save();

        res.json({
          success: true,
          data: {
            amount: faucetAmount,
            txSignature: result.signature,
            newBalance: newBalance,
            message: `Successfully sent ${faucetAmount} HOOD tokens!`,
          },
        });
      } else {
        throw new Error(result.error || "Failed to send tokens");
      }
    } catch (error) {
      console.error("Error processing faucet request:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Failed to process faucet request",
      });
    }
  }
);

// Debug endpoint - check token account status - requires authentication
router.get(
  "/:address/token-account-status",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { address } = req.params;
      const user = req.user;

      // Ensure user can only access their own wallet info
      if (user.walletAddress !== address) {
        return res.status(403).json({
          success: false,
          error: "Access denied. Can only view your own wallet information.",
          code: "ACCESS_DENIED",
        });
      }

      const tokenAccountAddress = await solanaService.getTokenAccountAddress(
        address
      );
      const accountExists = await solanaService.checkTokenAccountExists(
        address
      );
      const tokenBalance = await solanaService.getTokenBalance(address);
      const tokenDecimals = await solanaService.getTokenDecimals();

      res.json({
        success: true,
        data: {
          walletAddress: address,
          tokenAccountAddress: tokenAccountAddress.toString(),
          accountExists: accountExists,
          tokenBalance: tokenBalance,
          tokenDecimals: tokenDecimals,
          tokenMint: process.env.BETTING_TOKEN_MINT,
          username: user.username,
        },
      });
    } catch (error) {
      console.error("Error checking token account status:", error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

// Fight Management Routes

// Complete fight and handle winner selection + payouts
router.post(
  "/fight/complete",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { groupName, hoodSchemas, fightData } = req.body;

      if (!groupName || !hoodSchemas || !fightData) {
        return res.status(400).json({
          success: false,
          error: "Missing required fields: groupName, hoodSchemas, fightData",
          code: "MISSING_FIELDS",
        });
      }

      console.log(`🎯 Processing fight completion for group: ${groupName}`);
      console.log(`💰 Total fight biddings: ${fightData.totalBiddings}`);
      console.log(
        `📊 Number of transactions: ${fightData.transactions?.length || 0}`
      );

      // Find the group schema
      const group = hoodSchemas.find((g) => g.name === groupName);
      if (!group) {
        return res.status(404).json({
          success: false,
          error: "Group not found",
          code: "GROUP_NOT_FOUND",
        });
      }

      // Determine winner based on bet amounts
      const winner = await selectFightWinner(group, fightData);

      if (!winner) {
        return res.status(400).json({
          success: false,
          error: "Could not determine winner",
          code: "NO_WINNER_FOUND",
        });
      }

      console.log(
        `🏆 Winner selected: ${winner.hoodName} with ${winner.totalBets} HOOD tokens`
      );

      // Distribute winnings to all users who bet on the winning hood
      const payoutResults = await processWinnerPayouts(
        groupName,
        winner.hoodName,
        fightData.transactions,
        fightData.totalBiddings
      );

      res.json({
        success: true,
        data: {
          groupName: groupName,
          winner: winner.hoodName,
          totalBets: winner.totalBets,
          totalFightBiddings: fightData.totalBiddings,
          winnersCount: payoutResults.successfulPayouts,
          failedPayouts: payoutResults.failedPayouts,
          totalPayoutAmount: payoutResults.totalPayoutAmount,
          payoutDetails: payoutResults.details,
        },
      });
    } catch (error) {
      console.error("Error completing fight:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Failed to complete fight",
      });
    }
  }
);

// Get fight status and results
router.get(
  "/fight/status/:groupName",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const { groupName } = req.params;

      // This could be extended to track fight status in database
      // For now, return basic info
      res.json({
        success: true,
        data: {
          groupName: groupName,
          message: "Fight status endpoint - can be extended for tracking",
        },
      });
    } catch (error) {
      console.error("Error getting fight status:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Failed to get fight status",
      });
    }
  }
);

// Helper function to select fight winner based on bets
async function selectFightWinner(group, fightData) {
  try {
    const { hoods } = group;
    const { transactions = [] } = fightData;

    console.log(`🎲 Selecting winner from hoods: ${hoods.join(", ")}`);

    // Calculate total bets for each hood
    const hoodBetTotals = {};

    // Initialize all hoods with 0 bets
    hoods.forEach((hoodName) => {
      hoodBetTotals[hoodName] = 0;
    });

    // Sum up bets for each hood
    transactions.forEach((transaction) => {
      if (hoods.includes(transaction.hoodName)) {
        hoodBetTotals[transaction.hoodName] += transaction.amount;
      }
    });

    console.log("📊 Bet totals by hood:", hoodBetTotals);

    // Find hood with highest total bets
    let winnerHood = null;
    let maxBets = -1;

    Object.entries(hoodBetTotals).forEach(([hoodName, totalBets]) => {
      if (totalBets > maxBets) {
        maxBets = totalBets;
        winnerHood = hoodName;
      }
    });

    // If no bets were placed, select random winner
    if (maxBets === 0) {
      const randomIndex = Math.floor(Math.random() * hoods.length);
      winnerHood = hoods[randomIndex];
      console.log(`🎲 No bets placed, random winner selected: ${winnerHood}`);
    } else {
      console.log(
        `🏆 Winner based on highest bets: ${winnerHood} with ${maxBets} HOOD`
      );
    }

    return {
      hoodName: winnerHood,
      totalBets: maxBets,
      allBets: hoodBetTotals,
    };
  } catch (error) {
    console.error("Error selecting winner:", error);
    throw error;
  }
}

// Helper function to process winner payouts
async function processWinnerPayouts(
  groupName,
  winnerHoodName,
  transactions,
  totalFightBiddings
) {
  try {
    // Get all transactions for the winning hood
    const winningTransactions = transactions.filter(
      (tx) => tx.hoodName === winnerHoodName
    );

    if (winningTransactions.length === 0) {
      console.log("ℹ️ No winning transactions found");
      return {
        successfulPayouts: 0,
        failedPayouts: 0,
        totalPayoutAmount: 0,
        details: [],
      };
    }

    // Calculate total bets on winning hood
    const totalWinningHoodBets = winningTransactions.reduce(
      (total, tx) => total + tx.amount,
      0
    );

    console.log(
      `💰 Processing payouts for ${winningTransactions.length} winners`
    );
    console.log(`🎯 Total winning hood bets: ${totalWinningHoodBets} HOOD`);
    console.log(`🏆 Total fight pot: ${totalFightBiddings} HOOD`);

    const payoutResults = {
      successfulPayouts: 0,
      failedPayouts: 0,
      totalPayoutAmount: 0,
      details: [],
    };

    // Process each winner
    for (const transaction of winningTransactions) {
      try {
        // Calculate winner's percentage of winning hood bets
        const winnerPercentage = transaction.amount / totalWinningHoodBets;

        // Calculate winnings as percentage of entire pot
        const winnings = winnerPercentage * totalFightBiddings;

        console.log(
          `💳 Paying ${transaction.walletAddress}: ${winnings.toFixed(
            4
          )} HOOD (${(winnerPercentage * 100).toFixed(2)}%)`
        );

        // Send payout via Solana service
        const payoutResult = await solanaService.sendTokenTransfer(
          transaction.walletAddress,
          winnings
        );

        if (payoutResult.success) {
          payoutResults.successfulPayouts++;
          payoutResults.totalPayoutAmount += winnings;
          payoutResults.details.push({
            walletAddress: transaction.walletAddress,
            amount: winnings,
            percentage: winnerPercentage,
            originalBet: transaction.amount,
            txSignature: payoutResult.txSignature,
            status: "success",
          });

          console.log(`✅ Payout successful: ${payoutResult.txSignature}`);
        } else {
          throw new Error(payoutResult.error || "Payout failed");
        }
      } catch (error) {
        console.error(`❌ Failed to pay ${transaction.walletAddress}:`, error);
        payoutResults.failedPayouts++;
        payoutResults.details.push({
          walletAddress: transaction.walletAddress,
          amount: 0,
          percentage: 0,
          originalBet: transaction.amount,
          txSignature: null,
          status: "failed",
          error: error.message,
        });
      }
    }

    console.log(
      `📈 Payout summary: ${payoutResults.successfulPayouts} successful, ${payoutResults.failedPayouts} failed`
    );
    console.log(
      `💰 Total paid out: ${payoutResults.totalPayoutAmount.toFixed(4)} HOOD`
    );

    return payoutResults;
  } catch (error) {
    console.error("Error processing payouts:", error);
    throw error;
  }
}

module.exports = router;
