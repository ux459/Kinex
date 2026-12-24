/**
 * Tenant isolation is enforced in code because MySQL has no native RLS.
 * Every read goes through a tenant key; cross-tenant rows are impossible to reach.
 */
export class TenantStore<T extends { id: string }> {
	readonly name: string;
	private rows = new Map<string, T[]>();

	constructor(name: string) {
		this.name = name;
	}

	put(tenantId: string, row: T & { tenantId?: string }): void {
		if (row.tenantId !== undefined && row.tenantId !== tenantId) {
			throw new Error(
				`${this.name}: 写入行的 tenantId "${row.tenantId}" 与目标租户 "${tenantId}" 不一致`,
			);
		}
		const list = this.rows.get(tenantId) ?? [];
		const next = list.filter((item) => item.id !== row.id);
		next.push(row);
		this.rows.set(tenantId, next);
	}

	list(tenantId: string): T[] {
		return [...(this.rows.get(tenantId) ?? [])];
	}

	get(tenantId: string, id: string): T | undefined {
		return (this.rows.get(tenantId) ?? []).find((row) => row.id === id);
	}

	remove(tenantId: string, id: string): boolean {
		const list = this.rows.get(tenantId) ?? [];
		const next = list.filter((row) => row.id !== id);
		const removed = next.length !== list.length;
		this.rows.set(tenantId, next);
		return removed;
	}

	count(tenantId: string): number {
		return (this.rows.get(tenantId) ?? []).length;
	}
}
