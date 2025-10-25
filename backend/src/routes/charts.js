const express = require("express");
const Joi = require("joi");
const db = require("../config/database");
const { auth } = require("../middleware/auth");

const router = express.Router();

// Validation schemas
const chartSchema = Joi.object({
  name: Joi.string().min(1).max(100).required(),
  type: Joi.string()
    .valid("bar", "line", "pie", "scatter", "area", "doughnut", "radar")
    .required(),
  dataSourceId: Joi.string().uuid().required(),
  config: Joi.object().optional(),
  query: Joi.object().optional(),
  filters: Joi.object().optional(),
  position: Joi.object().optional(),
  orderIndex: Joi.number().integer().min(0).optional(),
});

// @route   GET /api/charts/dashboard/:dashboardId
// @desc    Get charts for a dashboard
// @access  Private
router.get("/dashboard/:dashboardId", auth, async (req, res) => {
  try {
    // Verify dashboard ownership
    const dashboard = await db("dashboards")
      .where("id", req.params.dashboardId)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dashboard) {
      return res.status(404).json({
        success: false,
        error: "Dashboard not found",
      });
    }

    const charts = await db("charts")
      .leftJoin("data_sources", "charts.data_source_id", "data_sources.id")
      .where("charts.dashboard_id", req.params.dashboardId)
      .select(
        "charts.*",
        "data_sources.name as data_source_name",
        "data_sources.type as data_source_type",
        "data_sources.schema as data_source_schema"
      )
      .orderBy("charts.order_index", "asc");

    res.json({
      success: true,
      data: {
        charts,
      },
    });
  } catch (error) {
    console.error("Get charts error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching charts",
    });
  }
});

// @route   GET /api/charts/:id
// @desc    Get specific chart
// @access  Private
router.get("/:id", auth, async (req, res) => {
  try {
    const chart = await db("charts")
      .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
      .leftJoin("data_sources", "charts.data_source_id", "data_sources.id")
      .where("charts.id", req.params.id)
      .andWhere("dashboards.user_id", req.user.id)
      .select(
        "charts.*",
        "data_sources.name as data_source_name",
        "data_sources.type as data_source_type",
        "data_sources.schema as data_source_schema"
      )
      .first();

    if (!chart) {
      return res.status(404).json({
        success: false,
        error: "Chart not found",
      });
    }

    res.json({
      success: true,
      data: {
        chart,
      },
    });
  } catch (error) {
    console.error("Get chart error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching chart",
    });
  }
});

// @route   POST /api/charts
// @desc    Create new chart
// @access  Private
router.post("/", auth, async (req, res) => {
  try {
    const { error, value } = chartSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: error.details[0].message,
      });
    }

    const {
      name,
      type,
      dataSourceId,
      config,
      query,
      filters,
      position,
      orderIndex,
      dashboardId,
    } = value;

    // Verify dashboard ownership
    const dashboard = await db("dashboards")
      .where("id", dashboardId)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dashboard) {
      return res.status(404).json({
        success: false,
        error: "Dashboard not found",
      });
    }

    // Verify data source ownership
    const dataSource = await db("data_sources")
      .where("id", dataSourceId)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dataSource) {
      return res.status(404).json({
        success: false,
        error: "Data source not found",
      });
    }

    const [chart] = await db("charts")
      .insert({
        dashboard_id: dashboardId,
        data_source_id: dataSourceId,
        name,
        type,
        config: config || {},
        query: query || {},
        filters: filters || {},
        position: position || { x: 0, y: 0, width: 6, height: 4 },
        order_index: orderIndex || 0,
      })
      .returning("*");

    res.status(201).json({
      success: true,
      data: {
        chart,
      },
    });
  } catch (error) {
    console.error("Create chart error:", error);
    res.status(500).json({
      success: false,
      error: "Error creating chart",
    });
  }
});

// @route   PUT /api/charts/:id
// @desc    Update chart
// @access  Private
router.put("/:id", auth, async (req, res) => {
  try {
    const { error, value } = chartSchema.validate(req.body, {
      allowUnknown: true,
    });
    if (error) {
      return res.status(400).json({
        success: false,
        error: error.details[0].message,
      });
    }

    // Verify chart ownership
    const existingChart = await db("charts")
      .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
      .where("charts.id", req.params.id)
      .andWhere("dashboards.user_id", req.user.id)
      .first();

    if (!existingChart) {
      return res.status(404).json({
        success: false,
        error: "Chart not found",
      });
    }

    const {
      name,
      type,
      dataSourceId,
      config,
      query,
      filters,
      position,
      orderIndex,
    } = value;
    const updateData = {};

    if (name !== undefined) updateData.name = name;
    if (type !== undefined) updateData.type = type;
    if (dataSourceId !== undefined) {
      // Verify new data source ownership
      const dataSource = await db("data_sources")
        .where("id", dataSourceId)
        .andWhere("user_id", req.user.id)
        .first();

      if (!dataSource) {
        return res.status(404).json({
          success: false,
          error: "Data source not found",
        });
      }
      updateData.data_source_id = dataSourceId;
    }
    if (config !== undefined) updateData.config = config;
    if (query !== undefined) updateData.query = query;
    if (filters !== undefined) updateData.filters = filters;
    if (position !== undefined) updateData.position = position;
    if (orderIndex !== undefined) updateData.order_index = orderIndex;

    const [updatedChart] = await db("charts")
      .where("id", req.params.id)
      .update(updateData)
      .returning("*");

    res.json({
      success: true,
      data: {
        chart: updatedChart,
      },
    });
  } catch (error) {
    console.error("Update chart error:", error);
    res.status(500).json({
      success: false,
      error: "Error updating chart",
    });
  }
});

// @route   DELETE /api/charts/:id
// @desc    Delete chart
// @access  Private
router.delete("/:id", auth, async (req, res) => {
  try {
    // Verify chart ownership
    const chart = await db("charts")
      .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
      .where("charts.id", req.params.id)
      .andWhere("dashboards.user_id", req.user.id)
      .first();

    if (!chart) {
      return res.status(404).json({
        success: false,
        error: "Chart not found",
      });
    }

    await db("charts").where("id", req.params.id).del();

    res.json({
      success: true,
      message: "Chart deleted successfully",
    });
  } catch (error) {
    console.error("Delete chart error:", error);
    res.status(500).json({
      success: false,
      error: "Error deleting chart",
    });
  }
});

// @route   POST /api/charts/:id/data
// @desc    Get chart data
// @access  Private
router.post("/:id/data", auth, async (req, res) => {
  try {
    const { filters = {}, aggregation = {} } = req.body;

    // Verify chart ownership
    const chart = await db("charts")
      .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
      .leftJoin("data_sources", "charts.data_source_id", "data_sources.id")
      .where("charts.id", req.params.id)
      .andWhere("dashboards.user_id", req.user.id)
      .select("charts.*", "data_sources.*")
      .first();

    if (!chart) {
      return res.status(404).json({
        success: false,
        error: "Chart not found",
      });
    }

    // This is a simplified data retrieval - in a real implementation,
    // you would process the data based on chart type, filters, and aggregations
    let chartData = {
      labels: [],
      datasets: [],
    };

    // For now, return mock data structure
    // In a real implementation, you would:
    // 1. Parse the data source
    // 2. Apply filters
    // 3. Apply aggregations based on chart type
    // 4. Format data for the specific chart library

    res.json({
      success: true,
      data: {
        chartData,
        metadata: {
          totalRows: chart.row_count,
          appliedFilters: filters,
          aggregation: aggregation,
        },
      },
    });
  } catch (error) {
    console.error("Get chart data error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching chart data",
    });
  }
});

// @route   PUT /api/charts/:id/position
// @desc    Update chart position in dashboard
// @access  Private
router.put("/:id/position", auth, async (req, res) => {
  try {
    const { position, orderIndex } = req.body;

    // Verify chart ownership
    const chart = await db("charts")
      .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
      .where("charts.id", req.params.id)
      .andWhere("dashboards.user_id", req.user.id)
      .first();

    if (!chart) {
      return res.status(404).json({
        success: false,
        error: "Chart not found",
      });
    }

    const updateData = {};
    if (position) updateData.position = position;
    if (orderIndex !== undefined) updateData.order_index = orderIndex;

    const [updatedChart] = await db("charts")
      .where("id", req.params.id)
      .update(updateData)
      .returning("*");

    res.json({
      success: true,
      data: {
        chart: updatedChart,
      },
    });
  } catch (error) {
    console.error("Update chart position error:", error);
    res.status(500).json({
      success: false,
      error: "Error updating chart position",
    });
  }
});

module.exports = router;




