exports.up = function (knex) {
  return knex.schema.createTable("charts", function (table) {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("dashboard_id")
      .references("id")
      .inTable("dashboards")
      .onDelete("CASCADE");
    table
      .uuid("data_source_id")
      .references("id")
      .inTable("data_sources")
      .onDelete("CASCADE");
    table.string("name").notNullable();
    table.string("type").notNullable(); // 'bar', 'line', 'pie', 'scatter', etc.
    table.jsonb("config"); // Chart configuration (axes, colors, etc.)
    table.jsonb("query"); // Data query configuration
    table.jsonb("filters"); // Applied filters
    table.jsonb("position"); // Position in dashboard layout
    table.integer("order_index").defaultTo(0);
    table.timestamps(true, true);

    table.index(["dashboard_id"]);
    table.index(["data_source_id"]);
    table.index(["type"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("charts");
};
