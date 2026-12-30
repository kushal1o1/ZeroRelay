import type { SharedItem } from "@/types/message";

/** One row in the feed: a single item, or files that were sent together. */
export interface FeedEntry {
  key: string;
  items: SharedItem[];
}

/** Collapse files sharing a `groupId` into one entry, placed where the first of
 *  them appears. The sender is part of the key, so a peer can't add files to
 *  someone else's group. */
export function groupItems(items: SharedItem[]): FeedEntry[] {
  const entries: FeedEntry[] = [];
  const groups = new Map<string, FeedEntry>();
  for (const item of items) {
    if (item.type !== "file" || !item.groupId) {
      entries.push({ key: item.id, items: [item] });
      continue;
    }
    const key = `${item.peerId}:${item.groupId}`;
    const group = groups.get(key);
    if (group) {
      group.items.push(item);
      continue;
    }
    const entry: FeedEntry = { key, items: [item] };
    groups.set(key, entry);
    entries.push(entry);
  }
  return entries;
}
