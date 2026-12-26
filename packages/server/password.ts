import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;

export function hashPassword(password: string): string {
	const salt = randomBytes(16).toString("hex");
	const key = scryptSync(password, salt, KEY_LENGTH).toString("hex");
	return `scrypt$${salt}$${key}`;
}

export function verifyPassword(password: string, stored: string): boolean {
	const [scheme, salt, key] = stored.split("$");
	if (scheme !== "scrypt" || !salt || !key) return false;
	const expected = Buffer.from(key, "hex");
	const actual = scryptSync(password, salt, KEY_LENGTH);
	return expected.length === actual.length && timingSafeEqual(expected, actual);
}
