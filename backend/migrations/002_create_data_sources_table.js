exports.up = function (knex) {
  return knex.schema.createTable("data_sources", function (table) {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table.uuid("user_id").references("id").inTable("users").onDelete("CASCADE");
    table.string("name").notNullable();
    table.string("type").notNullable(); // 'csv', 'database', 'api'
    table.jsonb("config"); // Connection config, file info, etc.
    table.jsonb("schema"); // Data schema information
    table.integer("row_count").defaultTo(0);
    table.string("status").defaultTo("active"); // 'active', 'inactive', 'error'
    table.text("error_message");
    table.timestamps(true, true);

    table.index(["user_id"]);
    table.index(["type"]);
    table.index(["status"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("data_sources");
};
