const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Configure a PostgreSQL database before starting AutoCare.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on('error', error => console.error('Unexpected PostgreSQL pool error:', error));

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      username VARCHAR(24) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS vehicles (
      id BIGINT PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      make TEXT NOT NULL, model TEXT NOT NULL,
      year INTEGER NOT NULL CHECK (year BETWEEN 1886 AND 2100),
      mileage BIGINT NOT NULL CHECK (mileage >= 0),
      UNIQUE (id, user_id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS maintenance_records (
      id BIGINT PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vehicle_id BIGINT NOT NULL,
      vehicle_name TEXT NOT NULL,
      category TEXT NOT NULL, description TEXT NOT NULL,
      service_date DATE NOT NULL,
      mileage BIGINT NOT NULL CHECK (mileage >= 0),
      cost NUMERIC(12,2) NOT NULL CHECK (cost >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      FOREIGN KEY (vehicle_id, user_id) REFERENCES vehicles(id, user_id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS scheduled_maintenance (
      id BIGINT PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vehicle_id BIGINT NOT NULL,
      vehicle_name TEXT NOT NULL,
      category TEXT NOT NULL, description TEXT NOT NULL,
      schedule_type TEXT NOT NULL CHECK (schedule_type IN ('date', 'mileage')),
      due_date DATE, due_mileage BIGINT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK ((schedule_type = 'date' AND due_date IS NOT NULL) OR (schedule_type = 'mileage' AND due_mileage IS NOT NULL AND due_mileage >= 0)),
      FOREIGN KEY (vehicle_id, user_id) REFERENCES vehicles(id, user_id) ON DELETE CASCADE
    );
    
    CREATE INDEX IF NOT EXISTS idx_records_user_vehicle ON maintenance_records(user_id, vehicle_id);
    CREATE INDEX IF NOT EXISTS idx_records_user_date ON maintenance_records(user_id, service_date);
    CREATE INDEX IF NOT EXISTS idx_records_user_category ON maintenance_records(user_id, category);
    CREATE INDEX IF NOT EXISTS idx_scheduled_user_vehicle ON scheduled_maintenance(user_id, vehicle_id);
  `);
}

module.exports = { pool, initializeDatabase };
