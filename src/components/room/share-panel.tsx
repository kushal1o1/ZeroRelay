"use client";

import { StagedFiles } from "@/components/room/staged-files";
import {
  CodeIcon,
  FileIcon,
  type Icon,
  MarkdownIcon,
  NoteIcon,
  TextIcon,
} from "@/components/ui/icons";
import { formatSize } from "@/lib/format";
import { recipientLabel } from "@/lib/recipients";
import { usePwaStore } from "@/stores/pwa-store";
import { useStagingStore } from "@/stores/staging-store";
import { type ItemType, MAX_TEXT_CHARS, RETENTION_LABELS, type Retention } from "@/types/message";
import { useEffect, useRef, useState } from "react";

interface ComposerProps {
  /** Everyone I'm connected to (room members and lobby links): pickable recipients. */
  peers: { id: string; name: string }[];
  selectedPeerIds: string[];
  onTogglePeer: (id: string) => void;
  onClearTargets: () => void;
  onSend: (text: string, type: ItemType, retention: Retention) => void;
  onSendFile: (files: File[], retention: Retention) => void;
}

const TYPES: { k: ItemType; label: string; Icon: Icon }[] = [
  { k: "text", label: "Text", Icon: TextIcon },
  { k: "note", label: "Note", Icon: NoteIcon },
  { k: "code", label: "Code", Icon: CodeIcon },
  { k: "markdown", label: "Markdown", Icon: MarkdownIcon },
  { k: "file", label: "File / Folder", Icon: FileIcon },
];
const RETENTIONS: Retention[] = ["session", "5min", "1h", "1d", "forever"];

const PLACEHOLDER: Record<ItemType, string> = {
  text: "Message everyone…",
  note: "Write a sticky note…",
  code: "Paste code…",
  markdown: "Write Markdown…",
  file: "",
};

export function Composer({
  peers,
  selectedPeerIds,
  onTogglePeer,
  onClearTargets,
  onSend,
  onSendFile,
}: ComposerProps) {
  const [text, setText] = useState("");
  const [type, setType] = useState<ItemType>("text");
  const [retention, setRetention] = useState<Retention>("session");
  // Staged files open on top of the current type, so sending or cancelling them
  // falls back to it with any unsent text untouched.
  const stagedCount = useStagingStore((s) => s.entries.length);
  const stagingOpen = useStagingStore((s) => s.open);
  const fileMode = type === "file" || stagingOpen;
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  // 0 selected = broadcast to everyone; 1 = that person; many = direct to each.
  const targetLabel = recipientLabel(peers, selectedPeerIds);

  // Something was shared into the app from another app: stage it here so the
  // user picks who gets it, then sends as usual.
  const incoming = usePwaStore((s) => s.incoming);
  useEffect(() => {
    if (!incoming) return;
    if (incoming.files.length > 0) {
      useStagingStore.getState().add({ files: incoming.files, folders: [] });
    } else {
      useStagingStore.getState().setOpen(false);
      setType("text");
      setText(incoming.text);
    }
    usePwaStore.getState().setIncoming(null);
  }, [incoming]);

  // Close the recipient picker on outside click / Escape.
  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) setPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  const tooLong = text.length > MAX_TEXT_CHARS;
  const sendText = () => {
    if (!text.trim() || tooLong) return;
    onSend(text, type, retention);
    setText("");
  };
  /** Text over the message limit is shared as a file instead. */
  const sendTextAsFile = () => {
    const name =
      type === "markdown" ? "message.md" : type === "code" ? "snippet.txt" : "message.txt";
    onSendFile([new File([text], name, { type: "text/plain" })], retention);
    setText("");
  };
  const pickType = (next: ItemType) => {
    setType(next);
    useStagingStore.getState().setOpen(false);
  };

  return (
    <div className="border-t border-border p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span>Sending to</span>
        <div ref={pickerRef} className="relative">
          <button
            type="button"
            onClick={() => setPickerOpen((o) => !o)}
            aria-haspopup="listbox"
            aria-expanded={pickerOpen}
            title="Choose who receives this"
            className="zr-to-chip inline-flex items-center gap-1"
          >
            {targetLabel}
            <span aria-hidden="true">▾</span>
          </button>
          {pickerOpen && (
            <div
              role="menu"
              aria-label="Recipients"
              className="absolute bottom-full left-0 z-40 mb-2 max-h-64 w-56 overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-lg"
            >
              <button
                type="button"
                role="menuitemradio"
                aria-checked={selectedPeerIds.length === 0}
                onClick={onClearTargets}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-foreground hover:bg-muted"
              >
                <span>Everyone</span>
                {selectedPeerIds.length === 0 && <span aria-hidden="true">✓</span>}
              </button>
              {peers.length > 0 && <div className="my-1 h-px bg-border" />}
              {peers.map((p) => {
                const on = selectedPeerIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={on}
                    onClick={() => onTogglePeer(p.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-foreground hover:bg-muted"
                  >
                    <span className="truncate">{p.name}</span>
                    {on && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}
              {peers.length === 0 && (
                <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                  No one else here yet
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {TYPES.map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => pickType(t.k)}
            className={`zr-sa-btn ${(fileMode ? "file" : type) === t.k ? "zr-sa-active" : ""}`}
          >
            <t.Icon /> {t.label}
            {t.k === "file" && stagedCount > 0 && ` · ${stagedCount}`}
          </button>
        ))}
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground">Keep for</span>
        {RETENTIONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRetention(r)}
            className={`zr-rt-btn ${retention === r ? "zr-sa-active" : ""}`}
          >
            {r === "forever" ? "∞" : RETENTION_LABELS[r]}
          </button>
        ))}
      </div>

      {fileMode ? (
        <StagedFiles targetLabel={targetLabel} onSend={(files) => onSendFile(files, retention)} />
      ) : (
        <div
          className={`zr-input-row ${
            type === "code"
              ? "zr-compose-code"
              : type === "note"
                ? "zr-compose-note"
                : type === "markdown"
                  ? "zr-compose-markdown"
                  : ""
          }`}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendText();
              }
            }}
            rows={type === "text" ? 1 : 3}
            placeholder={PLACEHOLDER[type]}
          />
          <button
            type="button"
            onClick={sendText}
            disabled={!text.trim() || tooLong}
            className="size-8 shrink-0 self-end rounded-lg bg-accent text-sm text-accent-foreground disabled:opacity-40"
          >
            ➤
          </button>
        </div>
      )}

      {tooLong && !fileMode && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-[11px] text-foreground">
          <span>
            Too long for a message ({formatSize(text.length)}, max {formatSize(MAX_TEXT_CHARS)}).
          </span>
          <button
            type="button"
            onClick={sendTextAsFile}
            className="shrink-0 rounded-md bg-accent px-2 py-1 font-semibold text-accent-foreground"
          >
            Send as file
          </button>
        </div>
      )}

      {!fileMode && (
        <div className="mt-1.5 text-center text-[10px] text-muted-foreground">
          Enter to send · Shift+Enter for newline
        </div>
      )}
    </div>
  );
}
