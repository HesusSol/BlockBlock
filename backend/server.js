const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "config.env") });

const databaseService = require("./services/databaseService");
const Hood = require("./models/Hood");
const app = express();
const PORT = process.env.PORT || 3001;

// Seed initial hood data
async function seedInitialHoods() {
  try {
    const existingHoods = await Hood.countDocuments();
    if (existingHoods === 0) {
      console.log("🌱 Seeding initial hood data...");
      await Hood.seedInitialData();
      console.log("✅ Initial hood data seeded successfully");
    } else {
      console.log("📍 Hood data already exists, skipping seed");
    }
  } catch (error) {
    console.error("❌ Failed to seed hood data:", error);
    // Don't exit on seed failure, just log it
  }
}

// Initialize database connection
async function initializeDatabase() {
  try {
    await databaseService.connect();
    console.log("✅ Database initialized successfully");

    // Seed initial hood data
    await seedInitialHoods();
  } catch (error) {
    console.error("❌ Failed to initialize database:", error);
    process.exit(1);
  }
}

// Middleware
app.use(
  cors({
    origin: [
      "http://localhost:3000",
      "http://127.0.0.1:5500",
      "http://localhost:5500",
      "http://localhost:3210", // Clawdbot/OpenClaw default gateway
      process.env.FRONTEND_URL,
    ].filter(Boolean),
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Wallet-Address"],
  })
);
app.use(express.json());

// Routes
const walletRoutes = require("./routes/wallet");
const userRoutes = require("./routes/user");
const hoodRoutes = require("./routes/hood");
app.use("/api/wallet", walletRoutes);
app.use("/api/user", userRoutes);
app.use("/api/hood", hoodRoutes);

// Health check endpoint
app.get("/health", async (req, res) => {
  const dbStatus = databaseService.getConnectionStatus();
  res.json({
    status: "OK",
    network: process.env.SOLANA_NETWORK,
    database: {
      connected: dbStatus.isConnected,
      readyState: dbStatus.readyState,
    },
    timestamp: new Date().toISOString(),
  });
});

// Root endpoint
app.get("/", (req, res) => {
  res.json({
    message: "Hood Fight Backend API",
    version: "1.0.0",
    network: process.env.SOLANA_NETWORK,
    endpoints: {
      health: "/health",
      // User endpoints
      userCheck: "/api/user/check",
      userRegister: "/api/user/register",
      userSetUsername: "/api/user/set-username",
      userProfile: "/api/user/profile",
      // Hood endpoints
      getHoods: "/api/hood",
      createHood: "/api/hood",
      updateHood: "/api/hood/:id",
      deleteHood: "/api/hood/:id",
      // Wallet endpoints (require authentication)
      walletBalance: "/api/wallet/:address/balance",
      tokenInfo: "/api/wallet/token/info",
      verifyTransaction: "/api/wallet/transaction/verify",
      createBet: "/api/wallet/bet/create",
      submitBet: "/api/wallet/bet/submit",
      sendPayout: "/api/wallet/payout/send",
      appBalance: "/api/wallet/app/balance",
    },
    authentication: {
      required: true,
      headerName: "X-Wallet-Address",
      note: "Most endpoints require wallet authentication. Use /api/user/check to verify wallet status.",
    },
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error("Server Error:", error);
  res.status(500).json({
    success: false,
    error: "Internal server error",
  });
});

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    error: "Endpoint not found",
  });
});

// Start server
async function startServer() {
  try {
    await initializeDatabase();

    app.listen(PORT, () => {
      console.log(`🚀 Hood Fight Backend running on port ${PORT}`);
      console.log(`📡 Network: ${process.env.SOLANA_NETWORK}`);
      console.log(`🔗 RPC URL: ${process.env.SOLANA_RPC_URL}`);
      console.log(`🪙 Token Mint: ${process.env.BETTING_TOKEN_MINT}`);
      console.log(`🔐 Authentication: Required for most endpoints`);
      console.log(`📚 API Documentation: http://localhost:${PORT}/`);
    });
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on("SIGTERM", async () => {
  console.log("🔄 Received SIGTERM, shutting down gracefully...");
  await databaseService.disconnect();
  process.exit(0);
});

process.on("SIGINT", async () => {
  console.log("🔄 Received SIGINT, shutting down gracefully...");
  await databaseService.disconnect();
  process.exit(0);
});

// Start the server
startServer();

module.exports = app;
