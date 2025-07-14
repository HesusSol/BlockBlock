const User = require("../models/User");

class AuthMiddleware {
  // Middleware to check if wallet address is provided
  static requireWalletAddress(req, res, next) {
    const walletAddress =
      req.headers["x-wallet-address"] ||
      req.body.walletAddress ||
      req.params.address;

    if (!walletAddress) {
      return res.status(400).json({
        success: false,
        error: "Wallet address is required",
        code: "WALLET_ADDRESS_MISSING",
      });
    }

    // Validate wallet address format (basic Solana address validation)
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(walletAddress)) {
      return res.status(400).json({
        success: false,
        error: "Invalid wallet address format",
        code: "INVALID_WALLET_ADDRESS",
      });
    }

    req.walletAddress = walletAddress;
    next();
  }

  // Middleware to check if user exists and has username
  static async requireAuthentication(req, res, next) {
    try {
      const walletAddress = req.walletAddress;

      const user = await User.findOne({ walletAddress });

      if (!user) {
        return res.status(401).json({
          success: false,
          error: "User not found. Please register first.",
          code: "USER_NOT_FOUND",
          requiresRegistration: true,
        });
      }

      if (!user.isRegistrationComplete()) {
        return res.status(401).json({
          success: false,
          error: "Username not set. Please complete registration.",
          code: "USERNAME_NOT_SET",
          requiresUsername: true,
        });
      }

      if (!user.isActive) {
        return res.status(401).json({
          success: false,
          error: "User account is deactivated",
          code: "ACCOUNT_DEACTIVATED",
        });
      }

      // Update last login
      user.lastLogin = new Date();
      await user.save();

      req.user = user;
      next();
    } catch (error) {
      console.error("Authentication error:", error);
      res.status(500).json({
        success: false,
        error: "Authentication failed",
        code: "AUTH_ERROR",
      });
    }
  }

  // Optional authentication - returns user if exists, continues if not
  static async optionalAuthentication(req, res, next) {
    try {
      const walletAddress = req.walletAddress;

      if (walletAddress) {
        const user = await User.findOne({ walletAddress });
        if (user && user.username && user.isActive) {
          user.lastLogin = new Date();
          await user.save();
          req.user = user;
        }
      }

      next();
    } catch (error) {
      console.error("Optional authentication error:", error);
      // Continue without authentication if there's an error
      next();
    }
  }
}

module.exports = AuthMiddleware;
