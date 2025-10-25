require("dotenv").config();
const knex = require("knex");

const config = {
  client: "pg",
  connection: {
    host: "localhost",
    port: 5432,
    database: "insight_dashboard",
    user: "postgres",
    password: "password",
  },
  migrations: {
    directory: "./migrations",
  },
};

async function runMigrations() {
  const db = knex(config);
  
  try {
    console.log("🔄 Running database migrations...");
    await db.migrate.latest();
    console.log("✅ Migrations completed successfully!");
  } catch (error) {
    console.error("❌ Migration failed:", error.message);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

runMigrations();



