import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { closeSync, mkdirSync, openSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import {
	createDbHandle,
	DEFAULT_TENANT_ID,
	resolveTenant,
	setConfig,
} from "../../db/src/index.ts";
import { KINEX_VERSION } from "../../sdk/src/index.ts";
import { hashPassword, verifyPassword } from "./password.ts";

export interface ServeOptions {
	rootDir: string;
	port?: number;
}

interface SessionUser {
	id: string;
	email: string;
	role: string;
}

function parseStoredValue(raw: string): unknown {
	try {
		return JSON.parse(raw);
	} catch {
		return raw;
	}
}

function escapeHtml(value: unknown): string {
	return String(value)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

function parseCookies(header: string | undefined): Record<string, string> {
	const result: Record<string, string> = {};
	for (const part of (header ?? "").split(";")) {
		const index = part.indexOf("=");
		if (index === -1) continue;
		result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
	}
	return result;
}

async function readBody(request: http.IncomingMessage): Promise<URLSearchParams> {
	const chunks: Buffer[] = [];
	for await (const chunk of request) chunks.push(chunk as Buffer);
	return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}

async function readRawBody(request: http.IncomingMessage): Promise<string> {
	const chunks: Buffer[] = [];
	for await (const chunk of request) chunks.push(chunk as Buffer);
	return Buffer.concat(chunks).toString("utf8");
}

export function verifyWebhookSignature(raw: string, header: string, secret: string): boolean {
	const expected = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
	const a = Buffer.from(expected);
	const b = Buffer.from(header);
	return a.length === b.length && timingSafeEqual(a, b);
}

function page(title: string, body: string): string {
	return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>
body{margin:0;font:14px/1.6 ui-sans-serif,system-ui,sans-serif;background:#0b1220;color:#e2e8f0}
main{max-width:760px;margin:0 auto;padding:40px 20px}
h1{font-size:20px;margin:0 0 16px}
a{color:#5eead4}
input,button{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid #1e293b;background:#111c2e;color:#e2e8f0}
button{cursor:pointer;border-color:#2b3f5c}
.row{display:flex;gap:8px;align-items:center;margin:8px 0}
table{width:100%;border-collapse:collapse;margin-top:16px}
td,th{text-align:left;padding:8px;border-bottom:1px solid #1e293b;vertical-align:top}
code{color:#5eead4}
.error{color:#fca5a5}
</style></head><body><main>${body}</main></body></html>`;
}

export async function createKinexServer(options: ServeOptions): Promise<http.Server> {
	const port = options.port ?? 3100;
	const handle = createDbHandle();
	const tenant = await resolveTenant(handle.pool, "default");
	if (!tenant) throw new Error("默认租户不存在：先运行 kinex db seed");

	async function sessionUser(request: http.IncomingMessage): Promise<SessionUser | null> {
		const token = parseCookies(request.headers.cookie).kinex_session;
		if (!token) return null;
		const hash = createHash("sha256").update(token).digest("hex");
		const [rows] = await handle.pool.query(
			`SELECT u.id, u.email, u.role FROM session s
			 JOIN user u ON u.id = s.user_id
			 WHERE s.token_hash = ? AND s.expires_at > NOW() LIMIT 1`,
			[hash],
		);
		return (rows as SessionUser[])[0] ?? null;
	}

	function send(response: http.ServerResponse, status: number, body: string, headers: Record<string, string> = {}) {
		response.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers });
		response.end(body);
	}

	function sendJson(response: http.ServerResponse, status: number, payload: unknown) {
		response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
		response.end(JSON.stringify(payload));
	}

	function triggerBuild(): { queued: true; log: string } {
		const logs = path.join(options.rootDir, ".kinex", "logs");
		mkdirSync(logs, { recursive: true });
		const logFile = path.join(logs, `build-${Date.now()}.log`);
		const fd = openSync(logFile, "a");
		const child = spawn(
			process.execPath,
			[path.join(options.rootDir, "packages", "cli", "src", "bin.ts"), "build", "--tenant", "default"],
			{ cwd: options.rootDir, env: process.env, detached: true, stdio: ["ignore", fd, fd] },
		);
		closeSync(fd);
		child.unref();
		return { queued: true, log: logFile };
	}

	const server = http.createServer(async (request, response) => {
		const url = new URL(request.url ?? "/", `http://localhost:${port}`);
		const method = request.method ?? "GET";

		try {
			if (url.pathname === "/health") {
				sendJson(response, 200, { ok: true, kinex: KINEX_VERSION, port });
				return;
			}

			if (url.pathname === "/" || url.pathname === "/admin") {
				const user = await sessionUser(request);
				if (!user) {
					send(
						response,
						200,
						page(
							"Kinex 后台",
							`<h1>Kinex 后台</h1>
							 <form method="post" action="/admin/login">
							   <div class="row"><input name="email" type="email" placeholder="邮箱" required></div>
							   <div class="row"><input name="password" type="password" placeholder="密码" required></div>
							   <div class="row"><button type="submit">登录</button></div>
							 </form>`,
						),
					);
					return;
				}
				send(
					response,
					200,
					page(
						"Kinex 后台",
						`<h1>Kinex 后台</h1>
						 <p>已登录：${escapeHtml(user.email)}（${escapeHtml(user.role)}）</p>
						 <p><a href="/admin/config">配置</a> · <a href="/admin/pages">内容页</a> · <a href="/api/motion">动效设置</a></p>
						 <form method="post" action="/admin/build"><button type="submit">触发构建</button></form>
						 <form method="post" action="/admin/logout"><button type="submit">退出</button></form>`,
					),
				);
				return;
			}

			if (url.pathname === "/admin/login" && method === "POST") {
				const body = await readBody(request);
				const email = body.get("email") ?? "";
				const password = body.get("password") ?? "";
				const [rows] = await handle.pool.query("SELECT id, email, password_hash FROM user WHERE email = ? LIMIT 1", [email]);
				const user = (rows as Array<{ id: string; email: string; password_hash: string }>)[0];
				if (!user || !verifyPassword(password, user.password_hash)) {
					send(response, 401, page("登录失败", '<h1>登录失败</h1><p class="error">邮箱或密码不正确。</p><p><a href="/admin">返回</a></p>'));
					return;
				}
				const token = randomBytes(32).toString("base64url");
				const hash = createHash("sha256").update(token).digest("hex");
				await handle.pool.execute(
					"INSERT INTO session (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 DAY))",
					[randomUUID(), user.id, hash],
				);
				response.writeHead(303, {
					location: "/admin",
					"set-cookie": `kinex_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400`,
				});
				response.end();
				return;
			}

			if (url.pathname === "/admin/logout" && method === "POST") {
				const token = parseCookies(request.headers.cookie).kinex_session;
				if (token) {
					const hash = createHash("sha256").update(token).digest("hex");
					await handle.pool.execute("DELETE FROM session WHERE token_hash = ?", [hash]);
				}
				response.writeHead(303, { location: "/admin", "set-cookie": "kinex_session=; Path=/; Max-Age=0" });
				response.end();
				return;
			}

			if (url.pathname === "/webhook/build" && method === "POST") {
				const secret = process.env.KINEX_WEBHOOK_SECRET;
				if (!secret) {
					sendJson(response, 403, { error: "KINEX_WEBHOOK_SECRET 未配置" });
					return;
				}
				const raw = await readRawBody(request);
				const signature = request.headers["x-kinex-signature"];
				if (typeof signature !== "string" || !verifyWebhookSignature(raw, signature, secret)) {
					sendJson(response, 401, { error: "签名不合法" });
					return;
				}
				sendJson(response, 202, triggerBuild());
				return;
			}

			const user = await sessionUser(request);
			if (!user) {
				send(response, 401, page("未登录", '<h1>未登录</h1><p><a href="/admin">去登录</a></p>'));
				return;
			}

			if (url.pathname === "/admin/pages" && method === "GET") {
				const [rows] = await handle.pool.query(
					"SELECT slug, title, status FROM page WHERE tenant_id = ? ORDER BY slug",
					[tenant.id],
				);
				const list = (rows as Array<{ slug: string; title: string; status: string }>)
					.map(
						(row) => `<tr><td><code>${escapeHtml(row.slug)}</code></td><td>${escapeHtml(row.title)}</td><td>${escapeHtml(row.status)}</td><td><a href="/p/${escapeHtml(row.slug)}/">/p/${escapeHtml(row.slug)}/</a></td></tr>`,
					)
					.join("");
				send(
					response,
					200,
					page(
						"内容页",
						`<h1>内容页</h1><p><a href="/admin">返回</a></p>
						 <form method="post" action="/admin/pages">
						   <div class="row"><input name="slug" placeholder="slug（小写字母/数字/短横线）" required></div>
						   <div class="row"><input name="title" placeholder="标题" required></div>
						   <div class="row"><input name="body" placeholder="Markdown 正文" required></div>
						   <div class="row"><button type="submit">创建 / 更新</button></div>
						 </form>
						 <table><tr><th>slug</th><th>标题</th><th>状态</th><th>路径</th></tr>${list}</table>`,
					),
				);
				return;
			}

			if (url.pathname === "/admin/pages" && method === "POST") {
				const body = await readBody(request);
				const slug = body.get("slug") ?? "";
				const title = body.get("title") ?? "";
				const text = body.get("body") ?? "";
				if (!/^[a-z0-9][a-z0-9-]*$/.test(slug) || !title) {
					send(response, 400, page("参数错误", '<h1>slug 或标题不合法</h1>'));
					return;
				}
				await handle.pool.execute(
					`INSERT INTO page (id, tenant_id, slug, title, body, status)
					 VALUES (?, ?, ?, ?, ?, 'published')
					 ON DUPLICATE KEY UPDATE title = VALUES(title), body = VALUES(body), status = 'published', updated_at = CURRENT_TIMESTAMP`,
					[randomUUID(), tenant.id, slug, title, text],
				);
				response.writeHead(303, { location: "/admin/pages" });
				response.end();
				return;
			}

			if (url.pathname === "/admin/config" && method === "GET") {
				const [rows] = await handle.pool.query(
					"SELECT config_key, value, version FROM site_config WHERE tenant_id = ? ORDER BY config_key",
					[tenant.id],
				);
				const list = (rows as Array<{ config_key: string; value: string; version: number }>)
					.map(
						(row) => `<tr><td><code>${escapeHtml(row.config_key)}</code></td><td>${escapeHtml(row.value)}</td><td>v${row.version}</td>
						<td><form method="post" action="/admin/config"><input type="hidden" name="key" value="${escapeHtml(row.config_key)}"><input name="value" value="${escapeHtml(parseStoredValue(row.value))}"><button>保存</button></form></td></tr>`,
					)
					.join("");
				send(
					response,
					200,
					page(
						"配置",
						`<h1>站点配置</h1><p><a href="/admin">返回</a></p><table><tr><th>键</th><th>当前值</th><th>版本</th><th>修改</th></tr>${list}</table>`,
					),
				);
				return;
			}

			if (url.pathname === "/admin/config" && method === "POST") {
				const body = await readBody(request);
				const key = body.get("key") ?? "";
				const raw = body.get("value") ?? "";
				if (!key) {
					send(response, 400, page("参数错误", '<h1>缺少配置键</h1>'));
					return;
				}
				let value: unknown = raw;
				try {
					value = JSON.parse(raw);
				} catch {
					value = raw;
				}
				await setConfig(handle.pool, tenant.id, key, value);
				response.writeHead(303, { location: "/admin/config" });
				response.end();
				return;
			}

			if (url.pathname === "/admin/build" && method === "POST") {
				sendJson(response, 202, triggerBuild());
				return;
			}

			if (url.pathname === "/api/config" && method === "GET") {
				const key = url.searchParams.get("key");
				const [rows] = await handle.pool.query(
					key
						? "SELECT config_key, value, version FROM site_config WHERE tenant_id = ? AND config_key = ?"
						: "SELECT config_key, value, version FROM site_config WHERE tenant_id = ?",
					key ? [tenant.id, key] : [tenant.id],
				);
				sendJson(response, 200, { tenant: tenant.slug, config: rows });
				return;
			}

			if (url.pathname === "/api/motion" && method === "GET") {
				const [rows] = await handle.pool.query(
					"SELECT value FROM site_config WHERE tenant_id = ? AND config_key = 'motion.enabled'",
					[tenant.id],
				);
				const enabled = (rows as Array<{ value: string }>)[0]?.value;
				sendJson(response, 200, { enabled: enabled === undefined ? true : JSON.parse(enabled) });
				return;
			}

			send(response, 404, page("未找到", "<h1>404</h1>"));
		} catch (error) {
			sendJson(response, 500, { error: (error as Error).message });
		}
	});

	server.on("close", () => {
		void handle.close();
	});

	return new Promise((resolve) => {
		server.listen(port, () => resolve(server));
	});
}

export async function createAdminUser(
	email: string,
	password: string,
	role = "owner",
): Promise<string> {
	const handle = createDbHandle();
	try {
		const tenant = await resolveTenant(handle.pool, "default");
		if (!tenant) await handle.pool.execute("INSERT INTO tenant (id, slug, name) VALUES (?, 'default', 'Kinex')", [DEFAULT_TENANT_ID]);
		const id = randomUUID();
		await handle.pool.execute(
			`INSERT INTO user (id, email, password_hash, role) VALUES (?, ?, ?, ?)
			 ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role)`,
			[id, email, hashPassword(password), role],
		);
		return email;
	} finally {
		await handle.close();
	}
}
