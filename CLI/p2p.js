import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// 0.1.8 P2P: content-addressed artifact manifest for direct peer exchange.
// No central registry or server is required; peers compare manifests and exchange missing blobs.

export async function createP2pManifest(outDir) {
  const entries = [];
  async function walk(dir, rel = "") {
    for (const item of await fs.readdir(dir, { withFileTypes: true })) {
      if (item.name === ".kinex-p2p.json") continue;
      const full = path.join(dir, item.name);
      const name = rel ? `${rel}/${item.name}` : item.name;
      if (item.isDirectory()) await walk(full, name);
      else if (item.isFile()) {
        const bytes = await fs.readFile(full);
        entries.push({
          path: name,
          size: bytes.length,
          sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
        });
      }
    }
  }
  await walk(outDir);
  entries.sort((a, b) => a.path.localeCompare(b.path));
  const manifest = {
    protocol: "kinex-p2p/1",
    version: "0.1.8",
    algorithm: "sha256",
    files: entries,
    count: entries.length,
    totalBytes: entries.reduce((sum, e) => sum + e.size, 0),
  };
  await fs.writeFile(
    path.join(outDir, ".kinex-p2p.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return manifest;
}

export function diffManifests(local, remote) {
  const remoteMap = new Map((remote.files ?? []).map((f) => [f.path, f]));
  const localMap = new Map((local.files ?? []).map((f) => [f.path, f]));
  const missing = [];
  const changed = [];
  const extra = [];
  for (const [key, file] of localMap) {
    const peer = remoteMap.get(key);
    if (!peer) missing.push(file);
    else if (peer.sha256 !== file.sha256) changed.push({ path: key, local: file.sha256, remote: peer.sha256 });
  }
  for (const key of remoteMap.keys()) if (!localMap.has(key)) extra.push(key);
  return { equal: !missing.length && !changed.length && !extra.length, missing, changed, extra };
}
