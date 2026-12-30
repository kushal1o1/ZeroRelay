"use client";

import { RadarCanvas, type RadarHandle } from "@/components/radar/radar-canvas";
import { useRoomContext } from "@/components/room-provider";
import { DropPrompt } from "@/components/room/drop-prompt";
import { ChatFeed } from "@/components/room/message-feed";
import { Composer } from "@/components/room/share-panel";
import { SideBoard } from "@/components/room/side-board";
import { type Icon, PinIcon, RadarIcon, TextIcon } from "@/components/ui/icons";
import { useDropTarget, useIgnoreStrayDrops } from "@/hooks/use-drop-target";
import { useVisiblePeers } from "@/hooks/use-visible-peers";
import type { FileSelection } from "@/lib/folder";
import { recipientLabel } from "@/lib/recipients";
import { useMessageStore } from "@/stores/message-store";
import { useRoomStore } from "@/stores/room-store";
import { useStagingStore } from "@/stores/staging-store";
import { useUIStore } from "@/stores/ui-store";
import type { ItemType, Retention } from "@/types/message";
import { useEffect, useRef, useState } from "react";

type MobileView = "radar" | "board" | "chat";

const MOBILE_TABS: { k: MobileView; label: string; Icon: Icon }[] = [
  { k: "radar", label: "Radar", Icon: RadarIcon },
  { k: "board", label: "Board", Icon: PinIcon },
  { k: "chat", label: "Chat", Icon: TextIcon },
];

/** The room body: solar-system radar · pinned board · chat dock. All three read
 * the same store, so the radar always reflects the current room's members. */
export function RoomView({ onEditProfile }: { onEditProfile: () => void }) {
  const others = useVisiblePeers();
  const myPeerId = useRoomStore((s) => s.peerId);
  const connected = useRoomStore((s) => s.connected);
  const activeRoomId = useUIStore((s) => s.activeRoomId);
  const { shareText, shareFiles } = useRoomContext();

  // A message can target several peers at once (empty = broadcast to everyone).
  const [selectedPeerIds, setSelectedPeerIds] = useState<string[]>([]);
  const [radarOff, setRadarOff] = useState(false);
  const [view, setView] = useState<MobileView>("chat");
  const radarRef = useRef<RadarHandle>(null);

  const togglePeer = (id: string) =>
    setSelectedPeerIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  // Drop any selected peers that have since left (or when the room changes).
  useEffect(() => {
    setSelectedPeerIds((ids) => {
      const next = ids.filter((id) => others.some((p) => p.id === id));
      return next.length === ids.length ? ids : next;
    });
  }, [others]);

  // Play the incoming radar animation (packet → sun + ping) when a message
  // arrives from someone else. We track seen ids so existing history on first
  // load (and our own sent messages) don't retrigger it.
  const items = useMessageStore((s) => s.items);
  const seenIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(items.map((i) => i.id));
      return;
    }
    const seen = seenIdsRef.current;
    for (const it of items) {
      if (seen.has(it.id)) continue;
      seen.add(it.id);
      if (it.peerId !== myPeerId && it.roomId === activeRoomId) {
        radarRef.current?.playReceive(it.peerId);
      }
    }
  }, [items, myPeerId, activeRoomId]);

  const handleSend = (text: string, type: ItemType, retention: Retention) => {
    const targets = selectedPeerIds.length ? selectedPeerIds : undefined;
    shareText(text, targets, type, retention);
    radarRef.current?.playSend(targets ?? null);
  };
  const handleSendFile = (files: File[], retention: Retention) => {
    const targets = selectedPeerIds.length ? selectedPeerIds : undefined;
    shareFiles(files, targets, retention);
    radarRef.current?.playSend(targets ?? null);
  };

  useIgnoreStrayDrops();
  const chatDrop = useDropTarget((selection) => useStagingStore.getState().add(selection));

  /** Dropping on a person sends to them, anywhere else to whoever the chat sends
   *  to. Files go out right away. Folders are staged first, so there's a chance
   *  to see what's inside before sharing it. */
  const handleRadarDrop = (selection: FileSelection, targetPeerId: string | null) => {
    if (selection.folders.length > 0) {
      if (targetPeerId) setSelectedPeerIds([targetPeerId]);
      useStagingStore.getState().add(selection);
      return;
    }
    const picked = targetPeerId ? [targetPeerId] : selectedPeerIds;
    const targets = picked.length ? picked : undefined;
    shareFiles(selection.files, targets, "forever");
    radarRef.current?.playSend(targets ?? null);
  };

  const roomLabel = activeRoomId === "global" ? "global" : activeRoomId;
  const glass = { background: "var(--panel)" } as const;

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1">
        {/* Radar collapsed → a slim rail to reopen it (its own column, so it
            never overlaps the board tabs) */}
        {radarOff && (
          <button
            type="button"
            onClick={() => setRadarOff(false)}
            title="Show radar"
            aria-label="Show radar"
            className="hidden shrink-0 items-center justify-center border-r border-border font-mono text-xs text-accent transition-colors hover:bg-muted md:flex md:w-12"
            style={glass}
          >
            <span className="flex rotate-180 items-center gap-1.5 tracking-wide [writing-mode:vertical-rl]">
              <RadarIcon /> show radar
            </span>
          </button>
        )}
        {/* Radar stage */}
        <section
          className={`relative min-h-0 flex-1 ${radarOff ? "md:hidden" : ""} ${
            view === "radar" ? "" : "max-md:hidden"
          }`}
        >
          <RadarCanvas
            ref={radarRef}
            selectedPeerIds={selectedPeerIds}
            onTogglePeer={togglePeer}
            onRename={onEditProfile}
            onDropFiles={handleRadarDrop}
          />
          <button
            type="button"
            onClick={() => setRadarOff(true)}
            title="Hide radar"
            className="zr-tactile absolute left-3 top-3 z-10 hidden items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-xs text-muted-foreground backdrop-blur md:inline-flex"
            style={glass}
          >
            <RadarIcon /> hide radar
          </button>
        </section>

        {/* Pinned board */}
        <aside
          className={`min-h-0 w-full shrink-0 border-l border-border backdrop-blur-md md:w-80 ${
            view === "board" ? "" : "max-md:hidden"
          }`}
          style={glass}
        >
          <SideBoard />
        </aside>

        {/* Chat dock */}
        <aside
          {...chatDrop.handlers}
          className={`relative flex min-h-0 w-full shrink-0 flex-col border-l border-border backdrop-blur-md md:w-[420px] ${
            radarOff ? "md:flex-1" : ""
          } ${view === "chat" ? "" : "max-md:hidden"}`}
          style={glass}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
            <div>
              <b className="text-sm text-foreground">Chat</b>{" "}
              <span className="font-mono text-sm text-accent">#{roomLabel}</span>
            </div>
            <span className="text-xs text-muted-foreground">
              {connected ? `${others.length} online` : "connecting…"}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ChatFeed />
          </div>
          <Composer
            peers={others.map((p) => ({ id: p.id, name: p.name }))}
            selectedPeerIds={selectedPeerIds}
            onTogglePeer={togglePeer}
            onClearTargets={() => setSelectedPeerIds([])}
            onSend={handleSend}
            onSendFile={handleSendFile}
          />
          {chatDrop.isOver && (
            <div className="pointer-events-none absolute inset-0 z-50 p-3 backdrop-blur-sm">
              <DropPrompt active title="Drop to add them here">
                <span className="text-sm text-muted-foreground">
                  Sending to {recipientLabel(others, selectedPeerIds)}
                </span>
              </DropPrompt>
            </div>
          )}
        </aside>
      </div>

      {/* Mobile view switch */}
      <nav
        className="flex h-14 shrink-0 border-t border-border backdrop-blur-md md:hidden"
        style={glass}
      >
        {MOBILE_TABS.map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setView(t.k)}
            className={`flex flex-1 items-center justify-center gap-1.5 font-mono text-sm ${
              view === t.k ? "text-accent" : "text-muted-foreground"
            }`}
          >
            <t.Icon /> {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
