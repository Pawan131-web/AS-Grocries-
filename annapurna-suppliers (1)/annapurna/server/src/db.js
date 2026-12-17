import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || 'annapurna_suppliers',
  user: process.env.DB_USER || 'annapurna_app',
  password: process.env.DB_PASSWORD || '',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  timezone: 'Z'
});

let testExecutor = null;

export function __setTestExecutor(fn) {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('__setTestExecutor is only allowed when NODE_ENV=test');
  }
  testExecutor = fn;
}

/**
 * Execute a strictly parameterized prepared statement.
 * Never concatenate user input into `sql`.
 */
export async function query(sql, params = []) {
  if (testExecutor) return testExecutor(sql, params);
  const [rows] = await pool.execute(sql, params);
  return rows;
}

export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

export async function withTransaction(fn) {
  if (testExecutor) {
    return fn({
      execute: async (sql, params = []) => testExecutor(sql, params),
      queryOne: async (sql, params = []) => {
        const rows = await testExecutor(sql, params);
        return rows[0] || null;
      }
    });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn({
      execute: async (sql, params = []) => {
        const [rows] = await conn.execute(sql, params);
        return rows;
      },
      queryOne: async (sql, params = []) => {
        const [rows] = await conn.execute(sql, params);
        return rows[0] || null;
      }
    });
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export default pool;
