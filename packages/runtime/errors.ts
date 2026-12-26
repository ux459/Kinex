export type KinexErrorCode =
	| "duplicate-plugin"
	| "missing-dependency"
	| "version-mismatch"
	| "capability-conflict"
	| "dependency-cycle"
	| "manifest-invalid"
	| "boot-manifest-invalid"
	| "site-unknown-plugin"
	| "site-unknown-page"
	| "site-unknown-slot"
	| "site-prefix-conflict"
	| "setup-failed"
	| "scope-violation"
	| "capability-unavailable";

export interface KinexErrorOptions {
	code: KinexErrorCode;
	pluginId?: string;
	tenantId?: string;
	cause?: unknown;
}

export class KinexPluginError extends Error {
	readonly code: KinexErrorCode;
	readonly pluginId: string | undefined;
	readonly tenantId: string | undefined;

	constructor(message: string, options: KinexErrorOptions) {
		super(message, { cause: options.cause });
		this.name = "KinexPluginError";
		this.code = options.code;
		this.pluginId = options.pluginId;
		this.tenantId = options.tenantId;
	}
}
