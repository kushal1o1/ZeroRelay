import { useLobbyStore } from "@/stores/lobby-store";
import { useRoomStore } from "@/stores/room-store";

/** Can we currently fetch files from this peer? (room member or lobby link) */
export function useOwnerOnline(peerId: string): boolean {
  const inRoom = useRoomStore((s) => s.peers.some((p) => p.id === peerId));
  const linked = useLobbyStore((s) => s.links[peerId]?.status === "linked");
  return inRoom || linked;
}
