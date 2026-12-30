"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { type HiddenChoices, hiddenItemNote, isIncluded } from "@/lib/folder";
import { useState } from "react";

interface HiddenItemsDialogProps {
  folderName: string;
  /** Names found in the folder. One tick covers every item with that name. */
  names: string[];
  choices: HiddenChoices;
  onApply: (choices: HiddenChoices) => void;
  onClose: () => void;
}

/** Pick which dotfiles and tool folders are sent along with a folder. */
export function HiddenItemsDialog({
  folderName,
  names,
  choices,
  onApply,
  onClose,
}: HiddenItemsDialogProps) {
  const [draft, setDraft] = useState(choices);
  const setAll = (include: boolean) =>
    setDraft({ ...draft, ...Object.fromEntries(names.map((name) => [name, include])) });

  const done = () => {
    const changed = names.some((name) => isIncluded(name, draft) !== isIncluded(name, choices));
    if (changed) onApply(draft);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Hidden items">
      <p className="text-sm text-muted-foreground">
        Tick what to send with <b className="break-all text-foreground">{folderName}</b>.
      </p>
      <ul className="mt-3 max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
        {names.map((name) => (
          <li key={name}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-muted">
              <input
                type="checkbox"
                checked={isIncluded(name, draft)}
                onChange={(e) => setDraft({ ...draft, [name]: e.target.checked })}
                className="size-4 shrink-0 accent-accent"
              />
              <span className="min-w-0 flex-1 truncate font-mono text-sm text-foreground">
                {name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{hiddenItemNote(name)}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center gap-1.5">
        <button type="button" className="zr-sa-btn" onClick={() => setAll(true)}>
          Include all
        </button>
        <button type="button" className="zr-sa-btn" onClick={() => setAll(false)}>
          Skip all
        </button>
        <Button type="button" className="ml-auto" onClick={done}>
          Done
        </Button>
      </div>
    </Dialog>
  );
}
