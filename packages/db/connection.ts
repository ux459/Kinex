import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./drizzle-schema.ts";

export const DEFAULT_DATABASE_URL = "mysql://kinex:kinex_dev_pw@127.0.0.1:3306/kinex";

export function databaseUrl(): string {
	return process.env.KINEX_DATABASE_URL ?? DEFAULT_DATABASE_URL;
}

export function createDbHandle(url: string = databaseUrl()) {
	const pool = mysql.createPool({ uri: url, connectionLimit: 5, waitForConnections: true });
	const db = drizzle(pool, { schema, mode: "default" });
	return {
		pool,
		db,
		close: () => pool.end(),
	};
}

export type DbHandle = ReturnType<typeof createDbHandle>;
