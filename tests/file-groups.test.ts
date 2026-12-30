import assert from "node:assert/strict";
import { test } from "node:test";
import { groupItems } from "../src/lib/file-groups.ts";
import type { SharedItem } from "../src/types/message.ts";

const item = (id: string, over: Partial<SharedItem> = {}): SharedItem => ({
  id,
  roomId: "global",
  peerId: "alice",
  peerName: "Alice",
  type: "file",
  retention: "session",
  timestamp: 0,
  ...over,
});
const shape = (items: SharedItem[]) => groupItems(items).map((e) => e.items.map((i) => i.id));

test("files sent together become one entry, in the first one's place", () => {
  const items = [
    item("a", { groupId: "g" }),
    item("chat", { type: "text" }),
    item("b", { groupId: "g" }),
    item("alone"),
  ];
  assert.deepEqual(shape(items), [["a", "b"], ["chat"], ["alone"]]);
});

test("a peer can't join someone else's group", () => {
  const items = [item("a", { groupId: "g" }), item("x", { groupId: "g", peerId: "mallory" })];
  assert.deepEqual(shape(items), [["a"], ["x"]]);
});
