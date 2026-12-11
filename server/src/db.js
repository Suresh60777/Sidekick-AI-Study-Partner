import pg from 'pg';
import dotenv from 'dotenv';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
dotenv.config();
const { Pool } = pg;

const pgliteUrl = process.env.DATABASE_URL?.startsWith('pglite://');
let pglite;

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite numeric database parameter');
    return String(value);
  }
  if (value instanceof Date) return `'${value.toISOString().replaceAll("'", "''")}'`;
  if (typeof value === 'object') return `'${JSON.stringify(value).replaceAll("'", "''")}'`;
  return `'${String(value).replaceAll("'", "''")}'`;
}

function bindParameters(sql, params = []) {
  return sql.replace(/\$(\d+)/g, (_match, position) => {
    const index = Number(position) - 1;
    if (index >= params.length) throw new Error(`Missing database parameter $${position}`);
    return sqlLiteral(params[index]);
  });
}

if (pgliteUrl) {
  const databaseName = process.env.DATABASE_URL.slice('pglite://'.length) || 'sidekick-local';
  const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  pglite = new PGlite(path.join(projectDirectory,'.data',databaseName));
  await pglite.waitReady;
  const schemaPath = path.join(projectDirectory,'db','schema.sql');
  await pglite.exec(await fs.readFile(schemaPath,'utf8'));
}

export const pool = pglite
  ? {
      query: (sql,params) => pglite.query(bindParameters(sql,params)),
      connect: async () => ({
        query: (sql,params) => pglite.query(bindParameters(sql,params)),
        release: () => {}
      }),
      end: () => pglite.close()
    }
  : new Pool({ connectionString: process.env.DATABASE_URL });
