const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    walletAddress: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    username: {
      type: String,
      required: false, // Not required initially, set during username setup
      unique: true,
      sparse: true, // Allow multiple null values for unique constraint
      trim: true,
      minlength: 3,
      maxlength: 20,
    },
    tokenBalance: {
      type: Number,
      default: 0,
    },
    solBalance: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLogin: {
      type: Date,
      default: Date.now,
    },
    lastFaucetRequest: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Index for faster wallet address lookups
userSchema.index({ walletAddress: 1 });
userSchema.index({ username: 1 });

// Instance method to check if user has completed registration
userSchema.methods.isRegistrationComplete = function () {
  return this.username && this.username.trim().length > 0;
};

module.exports = mongoose.model("User", userSchema);
