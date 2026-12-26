import type { Pool } from "mysql2/promise";
import { schemaSql } from "./schema.ts";

interface Migration {
	id: string;
	sql: () => string;
}

const migrations: Migration[] = [{ id: "0001_init", sql: schemaSql }];

export async function runMigrations(pool: Pool): Promise<string[]> {
	await pool.query(
		"CREATE TABLE IF NOT EXISTS _kinex_migration (id varchar(191) NOT NULL PRIMARY KEY, applied_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
	);

	const [rows] = await pool.query<Array<{ id: string }> & { id: string }[]>(
		"SELECT id FROM _kinex_migration",
	);
	const applied = new Set(rows.map((row) => row.id));
	const newlyApplied: string[] = [];

	for (const migration of migrations) {
		if (applied.has(migration.id)) continue;
		const statements = migration
			.sql()
			.split(/;\s*\n\s*\n/)
			.map((statement) => statement.trim())
			.filter(Boolean);
		for (const statement of statements) {
			await pool.query(statement);
		}
		await pool.query("INSERT INTO _kinex_migration (id) VALUES (?)", [migration.id]);
		newlyApplied.push(migration.id);
	}

	return newlyApplied;
}

export async function migrationStatus(pool: Pool): Promise<{ applied: string[]; pending: string[] }> {
	const [rows] = await pool.query<Array<{ id: string }> & { id: string }[]>(
		"SELECT id FROM _kinex_migration",
	).catch(() => [[]] as unknown as [Array<{ id: string }>]);
	const applied = new Set(rows.map((row) => row.id));
	return {
		applied: [...applied],
		pending: migrations.filter((migration) => !applied.has(migration.id)).map((m) => m.id),
	};
}
