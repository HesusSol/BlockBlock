const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

class DatabaseService {
  constructor() {
    this.mongoServer = null;
    this.isConnected = false;
  }

  async connect() {
    try {
      // Create an in-memory MongoDB instance
      this.mongoServer = await MongoMemoryServer.create({
        instance: {
          dbName: "hoodfight",
          port: 27017,
        },
      });

      const mongoUri = this.mongoServer.getUri();
      console.log("🗄️  Starting in-memory MongoDB...");
      console.log("📍 MongoDB URI:", mongoUri);

      // Connect to the in-memory database
      await mongoose.connect(mongoUri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
      });

      this.isConnected = true;
      console.log("✅ Connected to in-memory MongoDB successfully");

      // Handle connection events
      mongoose.connection.on("error", (error) => {
        console.error("❌ MongoDB connection error:", error);
        this.isConnected = false;
      });

      mongoose.connection.on("disconnected", () => {
        console.log("⚠️  MongoDB disconnected");
        this.isConnected = false;
      });
    } catch (error) {
      console.error("❌ Failed to connect to MongoDB:", error);
      throw error;
    }
  }

  async disconnect() {
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }

      if (this.mongoServer) {
        await this.mongoServer.stop();
      }

      this.isConnected = false;
      console.log("🔌 Disconnected from MongoDB");
    } catch (error) {
      console.error("❌ Error disconnecting from MongoDB:", error);
      throw error;
    }
  }

  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      readyState: mongoose.connection.readyState,
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      name: mongoose.connection.name,
    };
  }
}

module.exports = new DatabaseService();
