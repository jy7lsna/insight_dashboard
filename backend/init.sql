-- Initialize the database with extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create a function to generate random UUIDs
CREATE OR REPLACE FUNCTION gen_random_uuid()
RETURNS uuid AS $$
BEGIN
RETURN uuid_generate_v4();
END;
$$ LANGUAGE plpgsql;

--
-- Create the "users" table

CREATE TABLE IF NOT EXISTS users (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
email TEXT UNIQUE NOT NULL,
username VARCHAR(100),
first_name VARCHAR(100),
last_name VARCHAR(100),
password_hash TEXT NOT NULL,
created_at TIMESTAMPTZ DEFAULT NOW()
);

--
-- Your other tables

CREATE TABLE IF NOT EXISTS projects (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
user_id uuid REFERENCES users(id) ON DELETE CASCADE,
project_name VARCHAR(255) NOT NULL,
created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insights (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
insight_text TEXT NOT NULL,
created_at TIMESTAMPTZ DEFAULT NOW()
);

--
-- ADDED THE MISSING "dashboards" TABLE

CREATE TABLE IF NOT EXISTS dashboards (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
user_id uuid REFERENCES users(id) ON DELETE CASCADE,
dashboard_name VARCHAR(255) NOT NULL,
created_at TIMESTAMPTZ DEFAULT NOW(),
updated_at TIMESTAMPTZ DEFAULT NOW()
);