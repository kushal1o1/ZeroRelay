import { FileIcon, FolderIcon } from "@/components/ui/icons";
import type { ReactNode } from "react";

interface DropPromptProps {
  title: string;
  /** Shown while files are held over the drop area: bigger, and lifted. */
  active?: boolean;
  /** What goes under the title: who receives it, or buttons. */
  children: ReactNode;
}

/** The dashed "drop here" area, shared by the composer and the drag overlay. */
export function DropPrompt({ title, active = false, children }: DropPromptProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-4 text-center ${
        active ? "h-full border-accent bg-card/90" : "border-border py-5"
      }`}
    >
      <div
        className={`relative text-foreground ${active ? "zr-drop-lift h-14 w-18" : "h-10 w-14"}`}
        aria-hidden="true"
      >
        <DropTile active={active} className="left-0 top-0 -rotate-6">
          <FileIcon className={active ? "size-5" : "size-4"} />
        </DropTile>
        <DropTile active={active} className="bottom-0 right-0 rotate-6">
          <FolderIcon className={active ? "size-5" : "size-4"} />
        </DropTile>
      </div>
      <b className={`text-foreground ${active ? "text-base" : "text-sm"}`}>{title}</b>
      {children}
    </div>
  );
}

function DropTile({
  active,
  className,
  children,
}: {
  active: boolean;
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`absolute grid place-items-center rounded-xl border border-border bg-card shadow-sm ${
        active ? "size-10" : "size-8"
      } ${className}`}
    >
      {children}
    </span>
  );
}
