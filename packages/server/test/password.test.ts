import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { hashPassword, verifyPassword } from "../src/password.ts";
import { verifyWebhookSignature } from "../src/index.ts";

test("scrypt 哈希可验证且不可逆", () => {
	const stored = hashPassword("correct horse");
	assert.match(stored, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
	assert.equal(verifyPassword("correct horse", stored), true);
	assert.equal(verifyPassword("wrong", stored), false);
	assert.equal(verifyPassword("correct horse", "plain"), false);
});

test("同一密码两次哈希不同（随机盐）", () => {
	assert.notEqual(hashPassword("same"), hashPassword("same"));
});

test("webhook HMAC 签名校验", () => {
	const secret = "s3cret";
	const raw = '{"event":"content-updated"}';
	const signature = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
	assert.equal(verifyWebhookSignature(raw, signature, secret), true);
	assert.equal(verifyWebhookSignature(raw, "sha256=deadbeef", secret), false);
	assert.equal(verifyWebhookSignature(`${raw} `, signature, secret), false);
});
