/** Who a share goes to, in words. Nobody picked means everyone. */
export function recipientLabel(
  peers: { id: string; name: string }[],
  selectedIds: string[],
): string {
  const picked = peers.filter((p) => selectedIds.includes(p.id));
  if (picked.length === 0) return peers.length > 0 ? `Everyone · ${peers.length}` : "Everyone";
  return picked.length === 1 ? picked[0].name : `${picked.length} people`;
}
