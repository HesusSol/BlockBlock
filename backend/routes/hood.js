const express = require("express");
const router = express.Router();
const Hood = require("../models/Hood");
const auth = require("../middleware/auth");

// Get all hoods
router.get("/", async (req, res) => {
  try {
    const hoods = await Hood.getActiveHoods();

    res.json({
      success: true,
      data: hoods.map((hood) => hood.toSimpleObject()),
      count: hoods.length,
    });
  } catch (error) {
    console.error("Error fetching hoods:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch hoods",
    });
  }
});

// Get a specific hood by name
router.get("/name/:name", async (req, res) => {
  try {
    const { name } = req.params;

    const hood = await Hood.findOne({
      name: { $regex: new RegExp(`^${name}$`, "i") }, // Case-insensitive
      isActive: true,
    });

    if (!hood) {
      return res.status(404).json({
        success: false,
        error: "Hood not found",
      });
    }

    res.json({
      success: true,
      data: hood.toSimpleObject(),
    });
  } catch (error) {
    console.error("Error fetching hood:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch hood",
    });
  }
});

// Create a new hood (requires authentication)
router.post("/", auth, async (req, res) => {
  try {
    const { name, points, description } = req.body;
    const walletAddress = req.user.walletAddress;

    // Validate input
    if (!name || !points || !Array.isArray(points)) {
      return res.status(400).json({
        success: false,
        error: "Name and points array are required",
      });
    }

    if (points.length < 3) {
      return res.status(400).json({
        success: false,
        error: "Hood must have at least 3 points to form a polygon",
      });
    }

    // Validate each point has x and y coordinates
    for (const point of points) {
      if (typeof point.x !== "number" || typeof point.y !== "number") {
        return res.status(400).json({
          success: false,
          error: "Each point must have valid x and y coordinates",
        });
      }
    }

    // Check if hood with this name already exists
    const existingHood = await Hood.findOne({
      name: { $regex: new RegExp(`^${name}$`, "i") },
      isActive: true,
    });

    if (existingHood) {
      return res.status(409).json({
        success: false,
        error: "A hood with this name already exists",
      });
    }

    // Create new hood
    const hood = new Hood({
      name: name.trim(),
      points,
      createdBy: walletAddress,
      description: description?.trim(),
    });

    await hood.save();

    console.log(`🏘️ New hood created: ${hood.name} by ${walletAddress}`);

    res.status(201).json({
      success: true,
      data: hood.toSimpleObject(),
      message: "Hood created successfully",
    });
  } catch (error) {
    console.error("Error creating hood:", error);

    if (error.code === 11000) {
      // MongoDB duplicate key error
      return res.status(409).json({
        success: false,
        error: "A hood with this name already exists",
      });
    }

    res.status(500).json({
      success: false,
      error: "Failed to create hood",
    });
  }
});

// Update a hood (requires authentication and ownership)
router.put("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, points, description } = req.body;
    const walletAddress = req.user.walletAddress;

    const hood = await Hood.findById(id);

    if (!hood || !hood.isActive) {
      return res.status(404).json({
        success: false,
        error: "Hood not found",
      });
    }

    // Check ownership (or allow system to edit any)
    if (hood.createdBy !== walletAddress && hood.createdBy !== "system") {
      return res.status(403).json({
        success: false,
        error: "You can only edit hoods you created",
      });
    }

    // Update fields if provided
    if (name) hood.name = name.trim();
    if (points && Array.isArray(points) && points.length >= 3) {
      hood.points = points;
    }
    if (description !== undefined) hood.description = description?.trim();

    await hood.save();

    console.log(`🏘️ Hood updated: ${hood.name} by ${walletAddress}`);

    res.json({
      success: true,
      data: hood.toSimpleObject(),
      message: "Hood updated successfully",
    });
  } catch (error) {
    console.error("Error updating hood:", error);
    res.status(500).json({
      success: false,
      error: "Failed to update hood",
    });
  }
});

// Delete a hood (requires authentication and ownership)
router.delete("/:id", auth, async (req, res) => {
  try {
    const { id } = req.params;
    const walletAddress = req.user.walletAddress;

    const hood = await Hood.findById(id);

    if (!hood || !hood.isActive) {
      return res.status(404).json({
        success: false,
        error: "Hood not found",
      });
    }

    // Check ownership (or allow system to delete any)
    if (hood.createdBy !== walletAddress && hood.createdBy !== "system") {
      return res.status(403).json({
        success: false,
        error: "You can only delete hoods you created",
      });
    }

    // Soft delete by setting isActive to false
    hood.isActive = false;
    await hood.save();

    console.log(`🗑️ Hood deleted: ${hood.name} by ${walletAddress}`);

    res.json({
      success: true,
      message: "Hood deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting hood:", error);
    res.status(500).json({
      success: false,
      error: "Failed to delete hood",
    });
  }
});

// Get hoods created by the authenticated user
router.get("/my-hoods", auth, async (req, res) => {
  try {
    const walletAddress = req.user.walletAddress;

    const hoods = await Hood.find({
      createdBy: walletAddress,
      isActive: true,
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      data: hoods.map((hood) => hood.toSimpleObject()),
      count: hoods.length,
    });
  } catch (error) {
    console.error("Error fetching user hoods:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch your hoods",
    });
  }
});

module.exports = router;
