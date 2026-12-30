"use client";

import { useRoomContext } from "@/components/room-provider";
import { FileCard } from "@/components/room/file-card";
import { useOwnerOnline } from "@/hooks/use-owner-online";
import { formatSize } from "@/lib/format";
import { useRoomStore } from "@/stores/room-store";
import { useTransferStore } from "@/stores/transfer-store";
import type { SharedItem } from "@/types/message";

/** Files that were sent together: one card, with each file still on its own. */
export function FileGroupCard({ groupKey, items }: { groupKey: string; items: SharedItem[] }) {
  const mine = useRoomStore((s) => s.peerId === items[0].peerId);
  const totalSize = items.reduce((sum, i) => sum + (i.fileSize ?? 0), 0);
  return (
    <div className="zr-filegroup">
      <div className="flex items-center justify-between gap-3 px-3 py-2.5">
        <span className="text-xs text-muted-foreground">
          <b className="text-foreground">{items.length} files</b> · {formatSize(totalSize)}
        </span>
        {!mine && <DownloadAll groupKey={groupKey} items={items} />}
      </div>
      <div className="max-h-96 overflow-y-auto">
        {items.map((item) => (
          <FileCard key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}

function DownloadAll({ groupKey, items }: { groupKey: string; items: SharedItem[] }) {
  const { downloadAll, stopDownloadAll } = useRoomContext();
  const running = useTransferStore((s) => Boolean(s.batches[groupKey]));
  const saved = useTransferStore((s) => items.filter((i) => s.saved[i.id]).length);
  const left = useTransferStore(
    (s) => items.filter((i) => !s.saved[i.id] && !s.unavailable[i.id]).length,
  );
  const ownerOnline = useOwnerOnline(items[0].peerId);

  if (running) {
    return (
      <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
        {saved} of {items.length}
        <button
          type="button"
          className="zr-sa-btn"
          onClick={() => stopDownloadAll(groupKey, items)}
        >
          Stop
        </button>
      </span>
    );
  }
  if (left === 0 || !ownerOnline) return null;
  return (
    <button
      type="button"
      className="shrink-0 rounded-lg bg-accent px-2.5 py-1 font-mono text-[11px] font-semibold text-accent-foreground transition-opacity hover:opacity-90"
      onClick={() => downloadAll(groupKey, items)}
    >
      ↓ {left === items.length ? "download all" : `download other ${left}`}
    </button>
  );
}
