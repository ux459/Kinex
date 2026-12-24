export type ColumnType =
	| "char(36)"
	| "varchar(191)"
	| "varchar(255)"
	| "varchar(512)"
	| "text"
	| "longtext"
	| "int"
	| "bigint"
	| "boolean"
	| "datetime"
	| "json";

export interface ColumnDefinition {
	name: string;
	type: ColumnType;
	nullable?: boolean;
	primaryKey?: boolean;
	default?: string;
	references?: { table: string; column: string; onDelete?: "cascade" };
}

export interface IndexDefinition {
	name: string;
	columns: string[];
	unique?: boolean;
}

export interface TableDefinition {
	name: string;
	tenantScoped: boolean;
	columns: ColumnDefinition[];
	indexes?: IndexDefinition[];
}

export const tables: TableDefinition[] = [
	{
		name: "tenant",
		tenantScoped: false,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "slug", type: "varchar(191)" },
			{ name: "name", type: "varchar(191)" },
			{ name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "tenant_slug_unique", columns: ["slug"], unique: true }],
	},
	{
		name: "site_config",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{
				name: "tenant_id",
				type: "char(36)",
				references: { table: "tenant", column: "id", onDelete: "cascade" },
			},
			{ name: "config_key", type: "varchar(191)" },
			{ name: "value", type: "json" },
			{ name: "version", type: "int", default: "1" },
			{ name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [
			{ name: "site_config_key_unique", columns: ["tenant_id", "config_key"], unique: true },
		],
	},
	{
		name: "post",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{
				name: "tenant_id",
				type: "char(36)",
				references: { table: "tenant", column: "id", onDelete: "cascade" },
			},
			{ name: "slug", type: "varchar(191)" },
			{ name: "title", type: "varchar(255)" },
			{ name: "status", type: "varchar(191)", default: "'draft'" },
			{ name: "published_at", type: "datetime", nullable: true },
			{ name: "payload", type: "json" },
			{ name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "post_slug_unique", columns: ["tenant_id", "slug"], unique: true }],
	},
	{
		name: "post_revision",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "tenant_id", type: "char(36)" },
			{
				name: "post_id",
				type: "char(36)",
				references: { table: "post", column: "id", onDelete: "cascade" },
			},
			{ name: "snapshot", type: "json" },
			{ name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "post_revision_post", columns: ["tenant_id", "post_id"] }],
	},
	{
		name: "page",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "tenant_id", type: "char(36)" },
			{ name: "slug", type: "varchar(191)" },
			{ name: "title", type: "varchar(255)" },
			{ name: "body", type: "longtext" },
			{ name: "status", type: "varchar(191)", default: "'draft'" },
			{ name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "page_slug_unique", columns: ["tenant_id", "slug"], unique: true }],
	},
	{
		name: "content_type",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "tenant_id", type: "char(36)" },
			{ name: "type_id", type: "varchar(191)" },
			{ name: "plugin_id", type: "varchar(191)" },
			{ name: "definition", type: "json" },
		],
		indexes: [
			{ name: "content_type_unique", columns: ["tenant_id", "type_id"], unique: true },
		],
	},
	{
		name: "plugin_install",
		tenantScoped: false,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "plugin_id", type: "varchar(191)" },
			{ name: "version", type: "varchar(191)" },
			{ name: "source", type: "varchar(512)" },
			{ name: "integrity", type: "varchar(255)", nullable: true },
			{ name: "enabled", type: "boolean", default: "1" },
			{ name: "installed_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "plugin_install_unique", columns: ["plugin_id"], unique: true }],
	},
	{
		name: "plugin_permission",
		tenantScoped: false,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "plugin_id", type: "varchar(191)" },
			{ name: "permission", type: "varchar(191)" },
		],
		indexes: [{ name: "plugin_permission_unique", columns: ["plugin_id", "permission"], unique: true }],
	},
	{
		name: "build_job",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "tenant_id", type: "char(36)" },
			{ name: "mode", type: "varchar(191)" },
			{ name: "status", type: "varchar(191)", default: "'queued'" },
			{ name: "started_at", type: "datetime", nullable: true },
			{ name: "finished_at", type: "datetime", nullable: true },
			{ name: "error", type: "text", nullable: true },
		],
		indexes: [{ name: "build_job_tenant", columns: ["tenant_id", "status"] }],
	},
	{
		name: "build_artifact",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "tenant_id", type: "char(36)" },
			{
				name: "build_id",
				type: "char(36)",
				references: { table: "build_job", column: "id", onDelete: "cascade" },
			},
			{ name: "path", type: "varchar(512)" },
			{ name: "manifest_hash", type: "varchar(255)" },
			{ name: "active", type: "boolean", default: "0" },
			{ name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "build_artifact_active", columns: ["tenant_id", "active"] }],
	},
	{
		name: "user",
		tenantScoped: false,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "email", type: "varchar(191)" },
			{ name: "password_hash", type: "varchar(255)" },
			{ name: "role", type: "varchar(191)", default: "'editor'" },
			{ name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "user_email_unique", columns: ["email"], unique: true }],
	},
	{
		name: "session",
		tenantScoped: false,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{
				name: "user_id",
				type: "char(36)",
				references: { table: "user", column: "id", onDelete: "cascade" },
			},
			{ name: "token_hash", type: "varchar(255)" },
			{ name: "expires_at", type: "datetime" },
		],
		indexes: [{ name: "session_token_unique", columns: ["token_hash"], unique: true }],
	},
	{
		name: "audit_log",
		tenantScoped: true,
		columns: [
			{ name: "id", type: "char(36)", primaryKey: true },
			{ name: "tenant_id", type: "char(36)" },
			{ name: "user_id", type: "char(36)", nullable: true },
			{ name: "action", type: "varchar(191)" },
			{ name: "payload", type: "json" },
			{ name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
		],
		indexes: [{ name: "audit_log_tenant", columns: ["tenant_id", "created_at"] }],
	},
];

/** RLS is emulated in MySQL: every tenant-scoped table must carry tenant_id. */
export function assertTenantColumns(): string[] {
	const problems: string[] = [];
	for (const table of tables) {
		if (!table.tenantScoped) continue;
		if (!table.columns.some((column) => column.name === "tenant_id")) {
			problems.push(`表 ${table.name} 标记为租户隔离但缺少 tenant_id`);
		}
		const indexed = (table.indexes ?? []).some((index) => index.columns[0] === "tenant_id");
		if (!indexed) {
			problems.push(`表 ${table.name} 的索引未以 tenant_id 开头`);
		}
	}
	return problems;
}

export function toCreateTableSql(table: TableDefinition): string {
	const columns = table.columns.map((column) => {
		const parts = [`\`${column.name}\` ${column.type}`];
		if (!column.nullable && !column.default) parts.push("NOT NULL");
		if (column.primaryKey) parts.push("PRIMARY KEY");
		if (column.default) parts.push(`DEFAULT ${column.default}`);
		if (column.references) {
			parts.push(
				`REFERENCES \`${column.references.table}\`(\`${column.references.column}\`)${column.references.onDelete ? ` ON DELETE ${column.references.onDelete.toUpperCase()}` : ""}`,
			);
		}
		return `  ${parts.join(" ")}`;
	});

	const indexes = (table.indexes ?? []).map((index) => {
		const kind = index.unique ? "UNIQUE KEY" : "KEY";
		return `  ${kind} \`${index.name}\` (${index.columns.map((column) => `\`${column}\``).join(", ")})`;
	});

	return `CREATE TABLE IF NOT EXISTS \`${table.name}\` (\n${[...columns, ...indexes].join(",\n")}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`;
}

export function schemaSql(): string {
	return tables.map(toCreateTableSql).join("\n\n");
}
