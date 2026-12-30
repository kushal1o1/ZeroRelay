import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type FolderSource,
  type HiddenChoices,
  findKeyFiles,
  readDrop,
  readInput,
} from "../src/lib/folder.ts";

const PATHS = [
  "app/readme.md",
  "app/src/main.ts",
  "app/src/.env",
  "app/.git/config",
  "app/.gitignore",
  "app/.github/ci.yml",
  "app/.github/.env",
  "app/node_modules/lib/index.js",
  "app/.DS_Store",
];

/** Folder picker input. */
const picked = (paths: string[]) => {
  const files = paths.map((path) => ({ name: path.split("/").at(-1), webkitRelativePath: path }));
  return readInput({ files } as unknown as HTMLInputElement).folders[0];
};

/** The same files as a dropped folder, through a minimal fake of the entries API. */
const dropped = (paths: string[], opened: string[] = []) => {
  const entry = (path: string): unknown => {
    const name = path.split("/").at(-1);
    if (paths.includes(path)) {
      return { name, isDirectory: false, file: (done: (f: unknown) => void) => done({ name }) };
    }
    const inside = paths.filter((p) => p.startsWith(`${path}/`));
    const children = [...new Set(inside.map((p) => p.slice(path.length + 1).split("/")[0]))];
    return {
      name,
      isDirectory: true,
      createReader: () => {
        opened.push(path);
        // One entry per batch, then an empty batch: like a browser, only smaller.
        return {
          readEntries: (done: (e: unknown[]) => void) =>
            done(children.splice(0, 1).map((child) => entry(`${path}/${child}`))),
        };
      },
    };
  };
  const items = [{ kind: "file", webkitGetAsEntry: () => entry("app") }];
  return readDrop({ items } as unknown as DataTransfer).folders[0];
};

const list = async (source: FolderSource, choices: HiddenChoices = {}) => {
  const { signal } = new AbortController();
  const { files, hidden } = await source.list({ choices, signal });
  return { paths: files.map((f) => f.path).sort(), hidden };
};

for (const [kind, make] of [
  ["picked", picked],
  ["dropped", dropped],
] as const) {
  test(`${kind} folder: keeps project dotfiles, skips and reports the rest`, async () => {
    assert.deepEqual(await list(make(PATHS)), {
      paths: ["app/.github/ci.yml", "app/.gitignore", "app/readme.md", "app/src/main.ts"],
      hidden: [".env", ".git", ".github", ".gitignore", "node_modules"],
    });
  });

  test(`${kind} folder: choices win over defaults, item by item`, async () => {
    const { paths } = await list(make(PATHS), { ".git": true, ".gitignore": false });
    assert.deepEqual(paths, [
      "app/.git/config",
      "app/.github/ci.yml",
      "app/readme.md",
      "app/src/main.ts",
    ]);
  });
}

test("skipped folders are never opened", async () => {
  const opened: string[] = [];
  await list(dropped(PATHS, opened));
  assert.deepEqual(opened.sort(), ["app", "app/.github", "app/src"]);
});

test("a folder that is itself a dotfolder is kept when sent on purpose", async () => {
  assert.deepEqual((await list(picked([".config/a.txt"]))).paths, [".config/a.txt"]);
});

test("spots private keys", () => {
  const files = ["a/id_rsa", "a/id_rsa.pub", "a/server.pem", "a/notes.txt"].map((path) => ({
    path,
    file: {} as File,
  }));
  assert.deepEqual(findKeyFiles(files), ["id_rsa", "server.pem"]);
});
