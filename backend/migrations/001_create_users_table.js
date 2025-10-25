exports.up = function (knex) {
  return knex.schema.createTable("users", function (table) {
    table.uuid("id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table.string("email").unique().notNullable();
    table.string("password_hash").notNullable();
    table.string("first_name").notNullable();
    table.string("last_name").notNullable();
    table.string("avatar_url");
    table.boolean("is_active").defaultTo(true);
    table.timestamp("last_login");
    table.timestamps(true, true);

    table.index(["email"]);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTable("users");
};
