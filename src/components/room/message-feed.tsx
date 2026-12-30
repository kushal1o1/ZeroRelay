"use client";

import { useRoomContext } from "@/components/room-provider";
import { FileCard } from "@/components/room/file-card";
import { FileGroupCard } from "@/components/room/file-group-card";
import { Avatar } from "@/components/ui/avatar";
import { CheckIcon, CopyIcon, TrashIcon } from "@/components/ui/icons";
import { useCopy } from "@/hooks/use-copy";
import { useStorage } from "@/hooks/use-storage";
import { groupItems } from "@/lib/file-groups";
import { formatSize } from "@/lib/format";
import { hashString } from "@/lib/hash";
import { isMarkdownFileName } from "@/lib/markdown";
import { useMarkdownPreviewStore } from "@/stores/markdown-preview-store";
import { useMessageStore } from "@/stores/message-store";
import { useRoomStore } from "@/stores/room-store";
import { useUIStore } from "@/stores/ui-store";
import { useViewerStore } from "@/stores/viewer-store";
import { RETENTION_LABELS, type Retention, type SharedItem } from "@/types/message";
import { useEffect, useRef } from "react";

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function RetentionBadge({ retention }: { retention: Retention }) {
  return (
    <span className={`zr-ret ${retention === "forever" ? "zr-ret-forever" : ""}`}>
      {retention === "forever" ? "∞ forever" : RETENTION_LABELS[retention]}
    </span>
  );
}

const NOTE_COLORS = ["", "zr-note-pink", "zr-note-green", "zr-note-blue"];

export function NoteCard({ item }: { item: SharedItem }) {
  const color = NOTE_COLORS[hashString(item.id) % NOTE_COLORS.length];
  const open = useViewerStore((s) => s.open);
  return (
    <button
      type="button"
      className={`zr-note ${color} block border-0 text-left`}
      title="Click to open"
      onClick={() => open(item)}
    >
      {item.content}
      <span className="zr-note-by">~ {item.peerName}</span>
    </button>
  );
}

export function CodeCard({ item }: { item: SharedItem }) {
  const [copied, copy] = useCopy();
  const openViewer = useViewerStore((s) => s.open);
  const code = item.content ?? "";
  const long = code.split("\n").length > 6 || code.length > 320;

  // A full-card <button> overlay (z-10) makes the whole snippet clickable; the
  // copy button sits in the bar above it (z-20) so it stays independently usable.
  return (
    <div className="zr-term relative">
      <div className="zr-term-bar relative z-20">
        <span className="zr-term-dot" style={{ background: "#6b6b6b" }} />
        <span className="zr-term-dot" style={{ background: "#8a8a8a" }} />
        <span className="zr-term-dot" style={{ background: "#a5a5a5" }} />
        <span className="zr-term-name">{item.fileName || "snippet"}</span>
        <button type="button" className="zr-term-copy" onClick={() => copy(code)}>
          {copied ? "✓ copied" : "⧉ copy all"}
        </button>
      </div>
      <div className="zr-term-body">
        {code}
        {long && <div className="zr-term-fade" />}
      </div>
      <button
        type="button"
        aria-label="Open snippet"
        title="Click to open"
        onClick={() => openViewer(item)}
        className="absolute inset-0 z-10 cursor-zoom-in"
      />
    </div>
  );
}

export function MarkdownCard({ item }: { item: SharedItem }) {
  const [copied, copy] = useCopy();
  const openText = useMarkdownPreviewStore((s) => s.openText);
  const markdown = item.content ?? "";
  const long = markdown.split("\n").length > 6 || markdown.length > 320;

  return (
    <div className="zr-term relative">
      <div className="zr-term-bar relative z-20">
        <span className="zr-term-dot" style={{ background: "#6b6b6b" }} />
        <span className="zr-term-dot" style={{ background: "#8a8a8a" }} />
        <span className="zr-term-dot" style={{ background: "#a5a5a5" }} />
        <span className="zr-term-name">Markdown</span>
        <button type="button" className="zr-term-copy" onClick={() => copy(markdown)}>
          {copied ? "✓ copied" : "⧉ copy all"}
        </button>
      </div>
      <div className="zr-term-body">
        {markdown}
        {long && <div className="zr-term-fade" />}
      </div>
      <button
        type="button"
        aria-label="Open Markdown preview"
        title="Click to open"
        onClick={() => openText(item)}
        className="absolute inset-0 z-10 cursor-zoom-in"
      />
    </div>
  );
}

/** A chat message. Click it to copy, unless that click ended a text selection. */
function TextBubble({ text, mine }: { text: string; mine: boolean }) {
  const [copied, copy] = useCopy();
  const ref = useRef<HTMLDivElement>(null);

  const onClick = () => {
    const selection = window.getSelection();
    const selecting = selection && !selection.isCollapsed;
    if (selecting && ref.current?.contains(selection.anchorNode)) return;
    void copy(text);
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard users have the button inside, whose click bubbles up here
    <div
      ref={ref}
      onClick={onClick}
      title="Click to copy"
      className={`zr-bubble group relative cursor-pointer ${mine ? "zr-bubble-out" : "zr-bubble-in"}`}
    >
      {text}
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy message"}
        className={`absolute -top-2.5 flex w-max select-none items-center gap-1 rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-foreground transition-opacity focus-visible:opacity-100 ${mine ? "right-1.5" : "left-1.5"} ${
          copied ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
      >
        {copied ? <CheckIcon className="size-3" /> : <CopyIcon className="size-3" />}
        {copied && "Copied"}
      </button>
    </div>
  );
}

function MessageBody({ item, mine }: { item: SharedItem; mine: boolean }) {
  switch (item.type) {
    case "code":
      return <CodeCard item={item} />;
    case "note":
      return <NoteCard item={item} />;
    case "markdown":
      return <MarkdownCard item={item} />;
    case "file":
      return <FileCard item={item} />;
    default:
      return <TextBubble text={item.content ?? ""} mine={mine} />;
  }
}

/** The in-room chat: every shared item for the active room, oldest → newest. */
export function ChatFeed() {
  const { items } = useStorage();
  const myPeerId = useRoomStore((s) => s.peerId);
  const activeRoomId = useUIStore((s) => s.activeRoomId);
  const removeItem = useMessageStore((s) => s.removeItem);
  const roomItems = items
    .filter((i) => i.roomId === activeRoomId)
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp);

  // Auto-scroll to the newest message so it's always in view without scrolling.
  const bottomRef = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run when the message count changes to pin the view to the newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [roomItems.length]);

  if (roomItems.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        No messages yet. Share something below.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      {groupItems(roomItems).map(({ key, items: group }) => {
        const item = group[0];
        const mine = item.peerId === myPeerId;
        return (
          <div key={key} className={`flex gap-2.5 ${mine ? "flex-row-reverse" : ""}`}>
            {!mine && <Avatar name={item.peerName} peerId={item.peerId} size="sm" />}
            <div className={`flex max-w-[82%] flex-col gap-1 ${mine ? "items-end" : ""}`}>
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                {!mine && <b className="text-foreground">{item.peerName}</b>}
                <time>{formatTime(item.timestamp)}</time>
                <RetentionBadge retention={item.retention} />
                {item.retention === "forever" && item.type !== "file" && (
                  <button
                    type="button"
                    title="Delete from this device"
                    aria-label="Delete from this device"
                    onClick={() => removeItem(item.id)}
                    className="rounded px-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  >
                    <TrashIcon />
                  </button>
                )}
              </div>
              {group.length > 1 ? (
                <FileGroupCard groupKey={key} items={group} />
              ) : (
                <MessageBody item={item} mine={mine} />
              )}
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} aria-hidden="true" />
    </div>
  );
}
