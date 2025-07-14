const express = require("express");
const User = require("../models/User");
const AuthMiddleware = require("../middleware/auth");
const SolanaService = require("../services/solanaService");

const router = express.Router();
const solanaService = new SolanaService();

// Check if wallet exists and user status
router.post("/check", AuthMiddleware.requireWalletAddress, async (req, res) => {
  try {
    const { walletAddress } = req;

    const user = await User.findOne({ walletAddress });

    if (!user) {
      return res.json({
        success: true,
        data: {
          exists: false,
          walletAddress,
          requiresRegistration: true,
          message: "Wallet not found. Registration required.",
        },
      });
    }

    if (!user.isRegistrationComplete()) {
      return res.json({
        success: true,
        data: {
          exists: true,
          walletAddress,
          requiresUsername: true,
          message: "Username required to complete registration.",
        },
      });
    }

    // Update balances
    const [solBalance, tokenBalance] = await Promise.all([
      solanaService.getSolBalance(walletAddress),
      solanaService.getTokenBalance(walletAddress),
    ]);

    user.solBalance = solBalance;
    user.tokenBalance = tokenBalance;
    user.lastLogin = new Date();
    await user.save();

    res.json({
      success: true,
      data: {
        exists: true,
        walletAddress,
        username: user.username,
        isAuthenticated: true,
        user: {
          id: user._id,
          username: user.username,
          walletAddress: user.walletAddress,
          solBalance: user.solBalance,
          tokenBalance: user.tokenBalance,
          lastLogin: user.lastLogin,
          createdAt: user.createdAt,
        },
        message: "User authenticated successfully.",
      },
    });
  } catch (error) {
    console.error("Error checking user:", error);
    res.status(500).json({
      success: false,
      error: "Failed to check user status",
    });
  }
});

// Register new wallet (creates user without username)
router.post(
  "/register",
  AuthMiddleware.requireWalletAddress,
  async (req, res) => {
    try {
      const { walletAddress } = req;

      // Check if user already exists
      const existingUser = await User.findOne({ walletAddress });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          error: "Wallet already registered",
          code: "WALLET_EXISTS",
        });
      }

      // Get initial balances
      const [solBalance, tokenBalance] = await Promise.all([
        solanaService.getSolBalance(walletAddress),
        solanaService.getTokenBalance(walletAddress),
      ]);

      // Create user without username (will be set later)
      const user = new User({
        walletAddress,
        solBalance,
        tokenBalance,
      });

      await user.save();

      res.status(201).json({
        success: true,
        data: {
          userId: user._id,
          walletAddress: user.walletAddress,
          requiresUsername: true,
          message:
            "Wallet registered. Please set username to complete registration.",
        },
      });
    } catch (error) {
      console.error("Error registering user:", error);
      res.status(500).json({
        success: false,
        error: "Failed to register wallet",
      });
    }
  }
);

// Set username for existing wallet
router.post(
  "/set-username",
  AuthMiddleware.requireWalletAddress,
  async (req, res) => {
    try {
      const { walletAddress } = req;
      const { username } = req.body;

      if (!username) {
        return res.status(400).json({
          success: false,
          error: "Username is required",
          code: "USERNAME_MISSING",
        });
      }

      // Validate username
      if (username.length < 3 || username.length > 20) {
        return res.status(400).json({
          success: false,
          error: "Username must be between 3 and 20 characters",
          code: "INVALID_USERNAME_LENGTH",
        });
      }

      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return res.status(400).json({
          success: false,
          error: "Username can only contain letters, numbers, and underscores",
          code: "INVALID_USERNAME_FORMAT",
        });
      }

      // Check if username is already taken
      const existingUsername = await User.findOne({ username });
      if (existingUsername) {
        return res.status(400).json({
          success: false,
          error: "Username is already taken",
          code: "USERNAME_TAKEN",
        });
      }

      // Find user by wallet address
      const user = await User.findOne({ walletAddress });
      if (!user) {
        return res.status(404).json({
          success: false,
          error: "Wallet not found. Please register first.",
          code: "WALLET_NOT_FOUND",
        });
      }

      if (user.username) {
        return res.status(400).json({
          success: false,
          error: "Username already set for this wallet",
          code: "USERNAME_ALREADY_SET",
        });
      }

      // Set username
      user.username = username;
      user.lastLogin = new Date();
      await user.save();

      res.json({
        success: true,
        data: {
          userId: user._id,
          username: user.username,
          walletAddress: user.walletAddress,
          isAuthenticated: true,
          message: "Username set successfully. Registration complete.",
        },
      });
    } catch (error) {
      console.error("Error setting username:", error);
      res.status(500).json({
        success: false,
        error: "Failed to set username",
      });
    }
  }
);

// Get user profile
router.get(
  "/profile",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const user = req.user;

      // Update balances
      const [solBalance, tokenBalance] = await Promise.all([
        solanaService.getSolBalance(user.walletAddress),
        solanaService.getTokenBalance(user.walletAddress),
      ]);

      user.solBalance = solBalance;
      user.tokenBalance = tokenBalance;
      await user.save();

      res.json({
        success: true,
        data: {
          user: {
            id: user._id,
            username: user.username,
            walletAddress: user.walletAddress,
            solBalance: user.solBalance,
            tokenBalance: user.tokenBalance,
            lastLogin: user.lastLogin,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          },
        },
      });
    } catch (error) {
      console.error("Error getting user profile:", error);
      res.status(500).json({
        success: false,
        error: "Failed to get user profile",
      });
    }
  }
);

// Update username
router.put(
  "/username",
  AuthMiddleware.requireWalletAddress,
  AuthMiddleware.requireAuthentication,
  async (req, res) => {
    try {
      const user = req.user;
      const { username } = req.body;

      if (!username) {
        return res.status(400).json({
          success: false,
          error: "Username is required",
          code: "USERNAME_MISSING",
        });
      }

      // Validate username
      if (username.length < 3 || username.length > 20) {
        return res.status(400).json({
          success: false,
          error: "Username must be between 3 and 20 characters",
          code: "INVALID_USERNAME_LENGTH",
        });
      }

      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return res.status(400).json({
          success: false,
          error: "Username can only contain letters, numbers, and underscores",
          code: "INVALID_USERNAME_FORMAT",
        });
      }

      // Check if username is already taken (excluding current user)
      const existingUsername = await User.findOne({
        username,
        _id: { $ne: user._id },
      });

      if (existingUsername) {
        return res.status(400).json({
          success: false,
          error: "Username is already taken",
          code: "USERNAME_TAKEN",
        });
      }

      user.username = username;
      await user.save();

      res.json({
        success: true,
        data: {
          username: user.username,
          message: "Username updated successfully.",
        },
      });
    } catch (error) {
      console.error("Error updating username:", error);
      res.status(500).json({
        success: false,
        error: "Failed to update username",
      });
    }
  }
);

module.exports = router;
