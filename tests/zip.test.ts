import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createZip } from "../src/lib/zip.ts";

const entry = (path: string, content: string | Uint8Array<ArrayBuffer>) => ({
  path,
  data: new Blob([content]),
  lastModified: new Date(2026, 0, 2, 3, 4, 6).getTime(),
});

/** Check the archive with a real unzip tool, then hand the folder to `check`. */
async function withUnzipped(zip: Blob, check: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "zr-zip-"));
  try {
    const file = join(dir, "test.zip");
    writeFileSync(file, new Uint8Array(await zip.arrayBuffer()));
    execFileSync("unzip", ["-tq", file]);
    execFileSync("unzip", ["-q", file, "-d", dir]);
    check(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("unzips to the same files, subfolders and names", async () => {
  const binary = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 31) % 256);
  const zip = await createZip([
    entry("Photos/hello.txt", "hello"),
    entry("Photos/empty.txt", ""),
    entry("Photos/deep/er/data.bin", binary),
    entry("Photos/नमस्ते 📷.txt", "unicode"),
  ]);
  await withUnzipped(zip, (dir) => {
    assert.equal(readFileSync(join(dir, "Photos/hello.txt"), "utf8"), "hello");
    assert.equal(readFileSync(join(dir, "Photos/empty.txt"), "utf8"), "");
    assert.deepEqual(new Uint8Array(readFileSync(join(dir, "Photos/deep/er/data.bin"))), binary);
    assert.equal(readFileSync(join(dir, "Photos/नमस्ते 📷.txt"), "utf8"), "unicode");
  });
});

test("switches to ZIP64 for more than 65,535 files", async () => {
  const count = 65_536;
  const empty = new Blob([]);
  const zip = await createZip(
    Array.from({ length: count }, (_, i) => ({ path: `many/${i}`, data: empty, lastModified: 0 })),
  );
  const tail = new DataView(await zip.slice(-98).arrayBuffer());
  assert.equal(tail.getUint32(0, true), 0x06064b50);
  assert.equal(tail.getBigUint64(32, true), BigInt(count));
  assert.equal(tail.getUint16(76 + 10, true), 0xffff);
});

test("reports progress and stops when aborted", async () => {
  const seen: number[] = [];
  await createZip([entry("a", "123"), entry("b", "45")], { onProgress: (n) => seen.push(n) });
  assert.equal(seen.at(-1), 5);

  const abort = new AbortController();
  await assert.rejects(
    createZip([entry("a", "123"), entry("b", "45")], {
      signal: abort.signal,
      onProgress: () => abort.abort(),
    }),
    { name: "AbortError" },
  );
});
