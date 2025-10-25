const express = require("express");
const OpenAI = require("openai");
const Joi = require("joi");
const db = require("../config/database");
const { auth } = require("../middleware/auth");

const router = express.Router();

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Validation schemas
const querySchema = Joi.object({
  query: Joi.string().min(1).max(500).required(),
  dashboardId: Joi.string().uuid().optional(),
  chartId: Joi.string().uuid().optional(),
  context: Joi.object().optional(),
});

const summarizeSchema = Joi.object({
  chartId: Joi.string().uuid().required(),
  data: Joi.object().required(),
  chartType: Joi.string().required(),
});

// Helper function to generate chart summary
const generateChartSummary = async (chartData, chartType, chartName) => {
  try {
    const prompt = `
You are a data analyst. Analyze the following ${chartType} chart data and provide a concise, insightful summary.

Chart Name: ${chartName}
Chart Type: ${chartType}
Data: ${JSON.stringify(chartData, null, 2)}

Please provide:
1. A brief overview of what the data shows
2. Key trends or patterns
3. Notable insights or anomalies
4. A one-sentence summary

Keep the response under 200 words and make it accessible to non-technical users.
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4",
      messages: [
        {
          role: "system",
          content:
            "You are a professional data analyst who creates clear, insightful summaries of data visualizations for business users.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      max_tokens: 300,
      temperature: 0.7,
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error("OpenAI API error:", error);
    throw new Error("Failed to generate chart summary");
  }
};

// Helper function to process natural language queries
const processNaturalLanguageQuery = async (query, dataContext, schema) => {
  try {
    const prompt = `
You are a data analyst assistant. A user has asked a question about their data.

User Question: "${query}"

Available Data Schema:
${JSON.stringify(schema, null, 2)}

Sample Data Context:
${JSON.stringify(dataContext, null, 2)}

Based on the schema and sample data, provide:
1. A clear answer to the user's question
2. Suggest relevant visualizations that could help answer the question
3. Identify any data limitations or assumptions

If the question cannot be answered with the available data, explain what additional data would be needed.

Keep the response conversational and helpful.
`;

    const response = await openai.chat.completions.create({
      model: "gpt-4",
      messages: [
        {
          role: "system",
          content:
            "You are a helpful data analyst who answers questions about data and suggests relevant visualizations.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      max_tokens: 500,
      temperature: 0.7,
    });

    return response.choices[0].message.content;
  } catch (error) {
    console.error("OpenAI API error:", error);
    throw new Error("Failed to process natural language query");
  }
};

// @route   POST /api/ai/summarize
// @desc    Generate AI summary for a chart
// @access  Private
router.post("/summarize", auth, async (req, res) => {
  try {
    const { error, value } = summarizeSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: error.details[0].message,
      });
    }

    const { chartId, data, chartType } = value;

    // Verify chart ownership
    const chart = await db("charts")
      .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
      .where("charts.id", chartId)
      .andWhere("dashboards.user_id", req.user.id)
      .first();

    if (!chart) {
      return res.status(404).json({
        success: false,
        error: "Chart not found",
      });
    }

    // Generate summary using OpenAI
    const summary = await generateChartSummary(data, chartType, chart.name);

    // Save insight to database
    const [insight] = await db("ai_insights")
      .insert({
        dashboard_id: chart.dashboard_id,
        chart_id: chartId,
        type: "summary",
        content: summary,
        metadata: {
          chart_type: chartType,
          data_points: Array.isArray(data)
            ? data.length
            : Object.keys(data).length,
        },
        confidence_score: 0.85,
        is_auto_generated: true,
      })
      .returning("*");

    res.json({
      success: true,
      data: {
        summary,
        insight,
      },
    });
  } catch (error) {
    console.error("Generate summary error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Error generating chart summary",
    });
  }
});

// @route   POST /api/ai/query
// @desc    Process natural language query
// @access  Private
router.post("/query", auth, async (req, res) => {
  try {
    const { error, value } = querySchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: error.details[0].message,
      });
    }

    const { query, dashboardId, chartId, context } = value;

    let dataContext = context || {};
    let schema = {};

    // Get data context based on dashboard or chart
    if (dashboardId) {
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

      // Get data sources for this dashboard
      const dataSources = await db("data_sources")
        .leftJoin("charts", "data_sources.id", "charts.data_source_id")
        .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
        .where("dashboards.id", dashboardId)
        .select("data_sources.*")
        .distinct();

      if (dataSources.length > 0) {
        schema = dataSources[0].schema || {};
        // In a real implementation, you would fetch actual data here
        dataContext = { message: "Data context available" };
      }
    } else if (chartId) {
      const chart = await db("charts")
        .leftJoin("dashboards", "charts.dashboard_id", "dashboards.id")
        .leftJoin("data_sources", "charts.data_source_id", "data_sources.id")
        .where("charts.id", chartId)
        .andWhere("dashboards.user_id", req.user.id)
        .select("charts.*", "data_sources.schema")
        .first();

      if (!chart) {
        return res.status(404).json({
          success: false,
          error: "Chart not found",
        });
      }

      schema = chart.schema || {};
    }

    // Process query using OpenAI
    const response = await processNaturalLanguageQuery(
      query,
      dataContext,
      schema
    );

    // Save query and response to database
    const [insight] = await db("ai_insights")
      .insert({
        dashboard_id: dashboardId,
        chart_id: chartId,
        type: "query_response",
        content: response,
        metadata: {
          user_query: query,
          context: dataContext,
        },
        confidence_score: 0.8,
        is_auto_generated: false,
      })
      .returning("*");

    res.json({
      success: true,
      data: {
        response,
        insight,
      },
    });
  } catch (error) {
    console.error("Process query error:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Error processing natural language query",
    });
  }
});

// @route   GET /api/ai/insights/:dashboardId
// @desc    Get AI insights for a dashboard
// @access  Private
router.get("/insights/:dashboardId", auth, async (req, res) => {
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

    const insights = await db("ai_insights")
      .leftJoin("charts", "ai_insights.chart_id", "charts.id")
      .where("ai_insights.dashboard_id", req.params.dashboardId)
      .select(
        "ai_insights.*",
        "charts.name as chart_name",
        "charts.type as chart_type"
      )
      .orderBy("ai_insights.created_at", "desc");

    res.json({
      success: true,
      data: {
        insights,
      },
    });
  } catch (error) {
    console.error("Get insights error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching AI insights",
    });
  }
});

// @route   POST /api/ai/generate-insights
// @desc    Auto-generate insights for a dashboard
// @access  Private
router.post("/generate-insights", auth, async (req, res) => {
  try {
    const { dashboardId } = req.body;

    if (!dashboardId) {
      return res.status(400).json({
        success: false,
        error: "Dashboard ID is required",
      });
    }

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

    // Get charts for this dashboard
    const charts = await db("charts")
      .leftJoin("data_sources", "charts.data_source_id", "data_sources.id")
      .where("charts.dashboard_id", dashboardId)
      .select("charts.*", "data_sources.schema");

    const generatedInsights = [];

    // Generate insights for each chart
    for (const chart of charts) {
      try {
        // This is a simplified example - in a real implementation,
        // you would fetch actual chart data and generate meaningful insights
        const mockData = {
          labels: ["Jan", "Feb", "Mar", "Apr", "May"],
          values: [100, 120, 90, 150, 130],
        };

        const summary = await generateChartSummary(
          mockData,
          chart.type,
          chart.name
        );

        const [insight] = await db("ai_insights")
          .insert({
            dashboard_id: dashboardId,
            chart_id: chart.id,
            type: "auto_summary",
            content: summary,
            metadata: {
              chart_type: chart.type,
              auto_generated: true,
            },
            confidence_score: 0.75,
            is_auto_generated: true,
          })
          .returning("*");

        generatedInsights.push(insight);
      } catch (error) {
        console.error(`Error generating insight for chart ${chart.id}:`, error);
      }
    }

    res.json({
      success: true,
      data: {
        insights: generatedInsights,
        message: `Generated ${generatedInsights.length} insights`,
      },
    });
  } catch (error) {
    console.error("Generate insights error:", error);
    res.status(500).json({
      success: false,
      error: "Error generating insights",
    });
  }
});

// @route   DELETE /api/ai/insights/:id
// @desc    Delete AI insight
// @access  Private
router.delete("/insights/:id", auth, async (req, res) => {
  try {
    // Verify insight ownership through dashboard
    const insight = await db("ai_insights")
      .leftJoin("dashboards", "ai_insights.dashboard_id", "dashboards.id")
      .where("ai_insights.id", req.params.id)
      .andWhere("dashboards.user_id", req.user.id)
      .first();

    if (!insight) {
      return res.status(404).json({
        success: false,
        error: "Insight not found",
      });
    }

    await db("ai_insights").where("id", req.params.id).del();

    res.json({
      success: true,
      message: "Insight deleted successfully",
    });
  } catch (error) {
    console.error("Delete insight error:", error);
    res.status(500).json({
      success: false,
      error: "Error deleting insight",
    });
  }
});

module.exports = router;




