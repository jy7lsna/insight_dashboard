exports.up = function (knex) {
  return knex.schema.createTable("ai_insights", function (table) {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("dashboard_id")
      .references("id")
      .inTable("dashboards")
      .onDelete("CASCADE");
    table
      .uuid("chart_id")
      .references("id")
      .inTable("charts")
      .onDelete("CASCADE");
    table.string("type").notNullable(); // 'summary', 'anomaly', 'trend', 'query_response'
    table.text("content").notNullable(); // AI-generated insight text
    table.jsonb("metadata"); // Additional metadata (confidence, data points, etc.)
    table.decimal("confidence_score", 3, 2); // 0.00 to 1.00
    table.boolean("is_auto_generated").defaultTo(true);
    table.timestamps(true, true);

    table.index(["dashboard_id"]);
    table.index(["chart_id"]);
    table.index(["type"]);
    table.index(["created_at"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("ai_insights");
};
