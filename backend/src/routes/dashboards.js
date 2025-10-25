const express = require("express");
const { v4: uuidv4 } = require("uuid");
const Joi = require("joi");
const db = require("../config/database");
const { auth } = require("../middleware/auth");

const router = express.Router();

// Validation schemas
const dashboardSchema = Joi.object({
  name: Joi.string().min(1).max(100).required(),
  description: Joi.string().max(500).optional(),
  layout: Joi.object().optional(),
  settings: Joi.object().optional(),
  isPublic: Joi.boolean().optional(),
});

// @route   GET /api/dashboards
// @desc    Get user's dashboards
// @access  Private
router.get("/", auth, async (req, res) => {
  try {
    const dashboards = await db("dashboards")
      .where("user_id", req.user.id)
      .orderBy("updated_at", "desc");

    // Get chart count for each dashboard
    const dashboardsWithChartCount = await Promise.all(
      dashboards.map(async (dashboard) => {
        const chartCount = await db("charts")
          .where("dashboard_id", dashboard.id)
          .count("* as count")
          .first();

        return {
          ...dashboard,
          chart_count: parseInt(chartCount.count),
        };
      })
    );

    res.json({
      success: true,
      data: {
        dashboards: dashboardsWithChartCount,
      },
    });
  } catch (error) {
    console.error("Get dashboards error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching dashboards",
    });
  }
});

// @route   GET /api/dashboards/:id
// @desc    Get specific dashboard with charts
// @access  Private
router.get("/:id", auth, async (req, res) => {
  try {
    const dashboard = await db("dashboards")
      .where("id", req.params.id)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dashboard) {
      return res.status(404).json({
        success: false,
        error: "Dashboard not found",
      });
    }

    // Get charts for this dashboard
    const charts = await db("charts")
      .leftJoin("data_sources", "charts.data_source_id", "data_sources.id")
      .where("charts.dashboard_id", req.params.id)
      .select(
        "charts.*",
        "data_sources.name as data_source_name",
        "data_sources.type as data_source_type"
      )
      .orderBy("charts.order_index", "asc");

    res.json({
      success: true,
      data: {
        dashboard,
        charts,
      },
    });
  } catch (error) {
    console.error("Get dashboard error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching dashboard",
    });
  }
});

// @route   POST /api/dashboards
// @desc    Create new dashboard
// @access  Private
router.post("/", auth, async (req, res) => {
  try {
    const { error, value } = dashboardSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: error.details[0].message,
      });
    }

    const { name, description, layout, settings, isPublic } = value;

    const [dashboard] = await db("dashboards")
      .insert({
        user_id: req.user.id,
        name,
        description,
        layout: layout || {},
        settings: settings || {},
        is_public: isPublic || false,
        share_token: isPublic ? uuidv4() : null,
      })
      .returning("*");

    res.status(201).json({
      success: true,
      data: {
        dashboard,
      },
    });
  } catch (error) {
    console.error("Create dashboard error:", error);
    res.status(500).json({
      success: false,
      error: "Error creating dashboard",
    });
  }
});

// @route   PUT /api/dashboards/:id
// @desc    Update dashboard
// @access  Private
router.put("/:id", auth, async (req, res) => {
  try {
    const { error, value } = dashboardSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: error.details[0].message,
      });
    }

    const dashboard = await db("dashboards")
      .where("id", req.params.id)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dashboard) {
      return res.status(404).json({
        success: false,
        error: "Dashboard not found",
      });
    }

    const { name, description, layout, settings, isPublic } = value;
    const updateData = {};

    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (layout !== undefined) updateData.layout = layout;
    if (settings !== undefined) updateData.settings = settings;
    if (isPublic !== undefined) {
      updateData.is_public = isPublic;
      updateData.share_token = isPublic
        ? dashboard.share_token || uuidv4()
        : null;
    }

    const [updatedDashboard] = await db("dashboards")
      .where("id", req.params.id)
      .update(updateData)
      .returning("*");

    res.json({
      success: true,
      data: {
        dashboard: updatedDashboard,
      },
    });
  } catch (error) {
    console.error("Update dashboard error:", error);
    res.status(500).json({
      success: false,
      error: "Error updating dashboard",
    });
  }
});

// @route   DELETE /api/dashboards/:id
// @desc    Delete dashboard
// @access  Private
router.delete("/:id", auth, async (req, res) => {
  try {
    const dashboard = await db("dashboards")
      .where("id", req.params.id)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dashboard) {
      return res.status(404).json({
        success: false,
        error: "Dashboard not found",
      });
    }

    // Delete dashboard (charts will be deleted due to CASCADE)
    await db("dashboards").where("id", req.params.id).del();

    res.json({
      success: true,
      message: "Dashboard deleted successfully",
    });
  } catch (error) {
    console.error("Delete dashboard error:", error);
    res.status(500).json({
      success: false,
      error: "Error deleting dashboard",
    });
  }
});

// @route   GET /api/dashboards/shared/:token
// @desc    Get public dashboard by share token
// @access  Public
router.get("/shared/:token", async (req, res) => {
  try {
    const dashboard = await db("dashboards")
      .where("share_token", req.params.token)
      .andWhere("is_public", true)
      .first();

    if (!dashboard) {
      return res.status(404).json({
        success: false,
        error: "Dashboard not found or not public",
      });
    }

    // Get charts for this dashboard
    const charts = await db("charts")
      .leftJoin("data_sources", "charts.data_source_id", "data_sources.id")
      .where("charts.dashboard_id", dashboard.id)
      .select(
        "charts.*",
        "data_sources.name as data_source_name",
        "data_sources.type as data_source_type"
      )
      .orderBy("charts.order_index", "asc");

    res.json({
      success: true,
      data: {
        dashboard,
        charts,
      },
    });
  } catch (error) {
    console.error("Get shared dashboard error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching shared dashboard",
    });
  }
});

// @route   POST /api/dashboards/:id/duplicate
// @desc    Duplicate dashboard
// @access  Private
router.post("/:id/duplicate", auth, async (req, res) => {
  try {
    const originalDashboard = await db("dashboards")
      .where("id", req.params.id)
      .andWhere("user_id", req.user.id)
      .first();

    if (!originalDashboard) {
      return res.status(404).json({
        success: false,
        error: "Dashboard not found",
      });
    }

    // Create new dashboard
    const [newDashboard] = await db("dashboards")
      .insert({
        user_id: req.user.id,
        name: `${originalDashboard.name} (Copy)`,
        description: originalDashboard.description,
        layout: originalDashboard.layout,
        settings: originalDashboard.settings,
        is_public: false,
        share_token: null,
      })
      .returning("*");

    // Duplicate charts
    const originalCharts = await db("charts").where(
      "dashboard_id",
      req.params.id
    );

    if (originalCharts.length > 0) {
      const newCharts = originalCharts.map((chart) => ({
        dashboard_id: newDashboard.id,
        data_source_id: chart.data_source_id,
        name: chart.name,
        type: chart.type,
        config: chart.config,
        query: chart.query,
        filters: chart.filters,
        position: chart.position,
        order_index: chart.order_index,
      }));

      await db("charts").insert(newCharts);
    }

    res.status(201).json({
      success: true,
      data: {
        dashboard: newDashboard,
      },
    });
  } catch (error) {
    console.error("Duplicate dashboard error:", error);
    res.status(500).json({
      success: false,
      error: "Error duplicating dashboard",
    });
  }
});

module.exports = router;


