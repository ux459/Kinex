import {
	boolean,
	char,
	datetime,
	index,
	int,
	json,
	longtext,
	mysqlTable,
	text,
	uniqueIndex,
	varchar,
} from "drizzle-orm/mysql-core";

export const tenant = mysqlTable("tenant", {
	id: char("id", { length: 36 }).primaryKey(),
	slug: varchar("slug", { length: 191 }).notNull(),
	name: varchar("name", { length: 191 }).notNull(),
	createdAt: datetime("created_at").notNull(),
});

export const siteConfig = mysqlTable(
	"site_config",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 })
			.notNull()
			.references(() => tenant.id, { onDelete: "cascade" }),
		configKey: varchar("config_key", { length: 191 }).notNull(),
		value: json("value"),
		version: int("version").default(1).notNull(),
		updatedAt: datetime("updated_at").notNull(),
	},
	(table) => [
		uniqueIndex("site_config_key_unique").on(table.tenantId, table.configKey),
	],
);

export const post = mysqlTable(
	"post",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 })
			.notNull()
			.references(() => tenant.id, { onDelete: "cascade" }),
		slug: varchar("slug", { length: 191 }).notNull(),
		title: varchar("title", { length: 255 }).notNull(),
		status: varchar("status", { length: 191 }).default("draft").notNull(),
		publishedAt: datetime("published_at"),
		payload: json("payload"),
		updatedAt: datetime("updated_at").notNull(),
	},
	(table) => [uniqueIndex("post_slug_unique").on(table.tenantId, table.slug)],
);

export const postRevision = mysqlTable(
	"post_revision",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 }).notNull(),
		postId: char("post_id", { length: 36 })
			.notNull()
			.references(() => post.id, { onDelete: "cascade" }),
		snapshot: json("snapshot"),
		createdAt: datetime("created_at").notNull(),
	},
	(table) => [index("post_revision_post").on(table.tenantId, table.postId)],
);

export const page = mysqlTable(
	"page",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 }).notNull(),
		slug: varchar("slug", { length: 191 }).notNull(),
		title: varchar("title", { length: 255 }).notNull(),
		body: longtext("body"),
		status: varchar("status", { length: 191 }).default("draft").notNull(),
		updatedAt: datetime("updated_at").notNull(),
	},
	(table) => [uniqueIndex("page_slug_unique").on(table.tenantId, table.slug)],
);

export const contentType = mysqlTable(
	"content_type",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 }).notNull(),
		typeId: varchar("type_id", { length: 191 }).notNull(),
		pluginId: varchar("plugin_id", { length: 191 }).notNull(),
		definition: json("definition"),
	},
	(table) => [
		uniqueIndex("content_type_unique").on(table.tenantId, table.typeId),
	],
);

export const pluginInstall = mysqlTable(
	"plugin_install",
	{
		id: char("id", { length: 36 }).primaryKey(),
		pluginId: varchar("plugin_id", { length: 191 }).notNull(),
		version: varchar("version", { length: 191 }).notNull(),
		source: varchar("source", { length: 512 }).notNull(),
		integrity: varchar("integrity", { length: 255 }),
		enabled: boolean("enabled").default(true).notNull(),
		installedAt: datetime("installed_at").notNull(),
	},
	(table) => [uniqueIndex("plugin_install_unique").on(table.pluginId)],
);

export const pluginPermission = mysqlTable(
	"plugin_permission",
	{
		id: char("id", { length: 36 }).primaryKey(),
		pluginId: varchar("plugin_id", { length: 191 }).notNull(),
		permission: varchar("permission", { length: 191 }).notNull(),
	},
	(table) => [
		uniqueIndex("plugin_permission_unique").on(table.pluginId, table.permission),
	],
);

export const buildJob = mysqlTable(
	"build_job",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 }).notNull(),
		mode: varchar("mode", { length: 191 }).notNull(),
		status: varchar("status", { length: 191 }).default("queued").notNull(),
		startedAt: datetime("started_at"),
		finishedAt: datetime("finished_at"),
		error: text("error"),
	},
	(table) => [index("build_job_tenant").on(table.tenantId, table.status)],
);

export const buildArtifact = mysqlTable(
	"build_artifact",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 }).notNull(),
		buildId: char("build_id", { length: 36 })
			.notNull()
			.references(() => buildJob.id, { onDelete: "cascade" }),
		path: varchar("path", { length: 512 }).notNull(),
		manifestHash: varchar("manifest_hash", { length: 255 }).notNull(),
		active: boolean("active").default(false).notNull(),
		createdAt: datetime("created_at").notNull(),
	},
	(table) => [index("build_artifact_active").on(table.tenantId, table.active)],
);

export const user = mysqlTable(
	"user",
	{
		id: char("id", { length: 36 }).primaryKey(),
		email: varchar("email", { length: 191 }).notNull(),
		passwordHash: varchar("password_hash", { length: 255 }).notNull(),
		role: varchar("role", { length: 191 }).default("editor").notNull(),
		createdAt: datetime("created_at").notNull(),
	},
	(table) => [uniqueIndex("user_email_unique").on(table.email)],
);

export const session = mysqlTable(
	"session",
	{
		id: char("id", { length: 36 }).primaryKey(),
		userId: char("user_id", { length: 36 })
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		tokenHash: varchar("token_hash", { length: 255 }).notNull(),
		expiresAt: datetime("expires_at").notNull(),
	},
	(table) => [uniqueIndex("session_token_unique").on(table.tokenHash)],
);

export const auditLog = mysqlTable(
	"audit_log",
	{
		id: char("id", { length: 36 }).primaryKey(),
		tenantId: char("tenant_id", { length: 36 }).notNull(),
		userId: char("user_id", { length: 36 }),
		action: varchar("action", { length: 191 }).notNull(),
		payload: json("payload"),
		createdAt: datetime("created_at").notNull(),
	},
	(table) => [index("audit_log_tenant").on(table.tenantId, table.createdAt)],
);
