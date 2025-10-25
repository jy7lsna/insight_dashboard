exports.up = function (knex) {
  return knex.schema.createTable("dashboards", function (table) {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table.uuid("user_id").references("id").inTable("users").onDelete("CASCADE");
    table.string("name").notNullable();
    table.text("description");
    table.jsonb("layout"); // Dashboard layout configuration
    table.jsonb("settings"); // Dashboard settings and preferences
    table.boolean("is_public").defaultTo(false);
    table.string("share_token").unique();
    table.timestamps(true, true);

    table.index(["user_id"]);
    table.index(["is_public"]);
    table.index(["share_token"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("dashboards");
};
