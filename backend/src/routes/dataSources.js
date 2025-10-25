const express = require("express");
const multer = require("multer");
const csv = require("csv-parser");
const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const Joi = require("joi");
const db = require("../config/database");
const { auth } = require("../middleware/auth");

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = process.env.UPLOAD_PATH || "./uploads";
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "text/csv" || file.originalname.endsWith(".csv")) {
      cb(null, true);
    } else {
      cb(new Error("Only CSV files are allowed"), false);
    }
  },
});

// Validation schemas
const dataSourceSchema = Joi.object({
  name: Joi.string().min(1).max(100).required(),
  type: Joi.string().valid("csv", "database", "api").required(),
  config: Joi.object().optional(),
});

// Helper function to parse CSV and extract schema
const parseCSVSchema = (filePath) => {
  return new Promise((resolve, reject) => {
    const results = [];
    const schema = {
      columns: [],
      sampleData: [],
      rowCount: 0,
    };

    fs.createReadStream(filePath)
      .pipe(csv())
      .on("data", (data) => {
        if (schema.columns.length === 0) {
          schema.columns = Object.keys(data).map((key) => ({
            name: key,
            type: inferDataType(data[key]),
          }));
        }

        if (schema.sampleData.length < 5) {
          schema.sampleData.push(data);
        }

        schema.rowCount++;
        results.push(data);
      })
      .on("end", () => {
        resolve(schema);
      })
      .on("error", (error) => {
        reject(error);
      });
  });
};

// Helper function to infer data type
const inferDataType = (value) => {
  if (value === null || value === undefined || value === "") {
    return "string";
  }

  // Check if it's a number
  if (!isNaN(value) && !isNaN(parseFloat(value))) {
    return "number";
  }

  // Check if it's a date
  const date = new Date(value);
  if (!isNaN(date.getTime())) {
    return "date";
  }

  return "string";
};

// @route   POST /api/data-sources/upload
// @desc    Upload CSV file and create data source
// @access  Private
router.post("/upload", auth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "No file uploaded",
      });
    }

    const { name } = req.body;
    if (!name) {
      return res.status(400).json({
        success: false,
        error: "Data source name is required",
      });
    }

    // Parse CSV to extract schema
    const schema = await parseCSVSchema(req.file.path);

    // Create data source record
    const [dataSource] = await db("data_sources")
      .insert({
        user_id: req.user.id,
        name,
        type: "csv",
        config: {
          file_path: req.file.path,
          original_name: req.file.originalname,
          file_size: req.file.size,
        },
        schema,
        row_count: schema.rowCount,
        status: "active",
      })
      .returning("*");

    res.status(201).json({
      success: true,
      data: {
        dataSource,
        schema,
      },
    });
  } catch (error) {
    console.error("Upload error:", error);

    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({
      success: false,
      error: "Error processing CSV file",
    });
  }
});

// @route   GET /api/data-sources
// @desc    Get user's data sources
// @access  Private
router.get("/", auth, async (req, res) => {
  try {
    const dataSources = await db("data_sources")
      .where("user_id", req.user.id)
      .orderBy("created_at", "desc");

    res.json({
      success: true,
      data: {
        dataSources,
      },
    });
  } catch (error) {
    console.error("Get data sources error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching data sources",
    });
  }
});

// @route   GET /api/data-sources/:id
// @desc    Get specific data source
// @access  Private
router.get("/:id", auth, async (req, res) => {
  try {
    const dataSource = await db("data_sources")
      .where("id", req.params.id)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dataSource) {
      return res.status(404).json({
        success: false,
        error: "Data source not found",
      });
    }

    res.json({
      success: true,
      data: {
        dataSource,
      },
    });
  } catch (error) {
    console.error("Get data source error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching data source",
    });
  }
});

// @route   GET /api/data-sources/:id/data
// @desc    Get data from data source with pagination and filtering
// @access  Private
router.get("/:id/data", auth, async (req, res) => {
  try {
    const { page = 1, limit = 100, filters = {} } = req.query;
    const offset = (page - 1) * limit;

    const dataSource = await db("data_sources")
      .where("id", req.params.id)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dataSource) {
      return res.status(404).json({
        success: false,
        error: "Data source not found",
      });
    }

    if (dataSource.type === "csv") {
      // For CSV files, we'll read the file and apply filters
      const results = [];
      const filePath = dataSource.config.file_path;

      if (!fs.existsSync(filePath)) {
        return res.status(404).json({
          success: false,
          error: "Data file not found",
        });
      }

      await new Promise((resolve, reject) => {
        let count = 0;
        let skipped = 0;

        fs.createReadStream(filePath)
          .pipe(csv())
          .on("data", (data) => {
            // Apply filters if any
            let includeRow = true;
            for (const [key, value] of Object.entries(filters)) {
              if (
                data[key] &&
                !data[key]
                  .toString()
                  .toLowerCase()
                  .includes(value.toLowerCase())
              ) {
                includeRow = false;
                break;
              }
            }

            if (includeRow) {
              if (skipped < offset) {
                skipped++;
              } else if (count < limit) {
                results.push(data);
                count++;
              }
            }
          })
          .on("end", resolve)
          .on("error", reject);
      });

      res.json({
        success: true,
        data: {
          rows: results,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: dataSource.row_count,
            hasMore: offset + results.length < dataSource.row_count,
          },
        },
      });
    } else {
      res.status(400).json({
        success: false,
        error: "Data source type not supported for data retrieval",
      });
    }
  } catch (error) {
    console.error("Get data error:", error);
    res.status(500).json({
      success: false,
      error: "Error fetching data",
    });
  }
});

// @route   DELETE /api/data-sources/:id
// @desc    Delete data source
// @access  Private
router.delete("/:id", auth, async (req, res) => {
  try {
    const dataSource = await db("data_sources")
      .where("id", req.params.id)
      .andWhere("user_id", req.user.id)
      .first();

    if (!dataSource) {
      return res.status(404).json({
        success: false,
        error: "Data source not found",
      });
    }

    // Delete associated file if it's a CSV
    if (dataSource.type === "csv" && dataSource.config.file_path) {
      if (fs.existsSync(dataSource.config.file_path)) {
        fs.unlinkSync(dataSource.config.file_path);
      }
    }

    // Delete data source
    await db("data_sources").where("id", req.params.id).del();

    res.json({
      success: true,
      message: "Data source deleted successfully",
    });
  } catch (error) {
    console.error("Delete data source error:", error);
    res.status(500).json({
      success: false,
      error: "Error deleting data source",
    });
  }
});

module.exports = router;
