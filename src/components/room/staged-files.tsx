"use client";

import { DropPrompt } from "@/components/room/drop-prompt";
import { HiddenItemsDialog } from "@/components/room/hidden-items-dialog";
import { CloseIcon, FileIcon, FolderIcon, WarningIcon } from "@/components/ui/icons";
import { isIncluded, readInput } from "@/lib/folder";
import { formatSize } from "@/lib/format";
import { type StagedEntry, type StagedFolder, useStagingStore } from "@/stores/staging-store";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

interface StagedFilesProps {
  /** Who receives this, for the send button. */
  targetLabel: string;
  onSend: (files: File[]) => void;
}

/** The composer's file mode: pick files or folders, review them, send. */
export function StagedFiles({ targetLabel, onSend }: StagedFilesProps) {
  const entries = useStagingStore((s) => s.entries);
  const { add, clear } = useStagingStore.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  // Set after mount: the server can't know what the browser supports.
  const [canPickFolder, setCanPickFolder] = useState(false);
  useEffect(() => {
    if (!folderRef.current || !("webkitdirectory" in folderRef.current)) return;
    folderRef.current.webkitdirectory = true;
    setCanPickFolder(true);
  }, []);

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const selection = readInput(e.target);
    if (selection.files.length || selection.folders.length) add(selection);
    e.target.value = "";
  };

  const ready = entries.flatMap((e) => (e.file ? [e.file] : []));
  const allReady = ready.length === entries.length;
  const failed = entries.some((e) => e.folder?.error);
  const send = () => {
    onSend(ready);
    clear();
  };

  const pickButtons = (
    <>
      <button type="button" className="zr-sa-btn" onClick={() => fileRef.current?.click()}>
        <FileIcon /> Choose files
      </button>
      {canPickFolder && (
        <button type="button" className="zr-sa-btn" onClick={() => folderRef.current?.click()}>
          <FolderIcon /> Choose folder
        </button>
      )}
    </>
  );

  return (
    <div>
      <input ref={fileRef} type="file" multiple className="hidden" onChange={onPick} />
      <input ref={folderRef} type="file" className="hidden" onChange={onPick} />

      {entries.length === 0 ? (
        <DropPrompt title="Drop files or folders here">
          <div className="flex gap-1.5">{pickButtons}</div>
        </DropPrompt>
      ) : (
        <div className="rounded-xl border border-border p-3">
          <ul className="mb-2 max-h-52 space-y-2 overflow-y-auto">
            {entries.map((entry) => (
              <StagedRow key={entry.id} entry={entry} />
            ))}
          </ul>
          <div className="flex gap-1.5">{pickButtons}</div>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={send}
              disabled={!allReady}
              className="min-w-0 flex-1 truncate rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground disabled:opacity-40"
            >
              {failed
                ? "Remove the folder that can't be sent"
                : allReady
                  ? `Send ${ready.length} item${ready.length > 1 ? "s" : ""} to ${targetLabel}`
                  : "Preparing…"}
            </button>
            <button
              type="button"
              onClick={clear}
              className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StagedRow({ entry }: { entry: StagedEntry }) {
  const { remove, setHiddenChoices } = useStagingStore.getState();
  const [choosing, setChoosing] = useState(false);
  const { folder } = entry;
  return (
    <li className="text-sm">
      <div className="flex items-center gap-2">
        {folder ? <FolderIcon /> : <FileIcon />}
        <span className="min-w-0 flex-1 truncate text-accent">{entry.name}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {folder ? folderStatus(entry) : formatSize(entry.size)}
        </span>
        <button
          type="button"
          aria-label={`Remove ${entry.name}`}
          onClick={() => remove(entry.id)}
          className="shrink-0 rounded px-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <CloseIcon className="size-3" />
        </button>
      </div>
      {folder?.error && <p className="mt-1 text-xs text-destructive">{folder.error}</p>}
      {folder && folder.hidden.length > 0 && (
        <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-muted py-1.5 pl-3 pr-1.5 text-xs text-foreground">
          <span className="min-w-0 flex-1 break-words">{hiddenSummary(folder)}</span>
          <button
            type="button"
            onClick={() => setChoosing(true)}
            className="shrink-0 rounded-md border border-border bg-card px-2.5 py-1 font-semibold transition-colors hover:border-accent"
          >
            Choose
          </button>
        </div>
      )}
      {folder && choosing && (
        <HiddenItemsDialog
          folderName={entry.name}
          names={folder.hidden}
          choices={folder.choices}
          onApply={(choices) => setHiddenChoices(entry.id, choices)}
          onClose={() => setChoosing(false)}
        />
      )}
      {folder && folder.keyFiles.length > 0 && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-foreground">
          <WarningIcon /> Looks like a private key: {nameList(folder.keyFiles)}
        </p>
      )}
    </li>
  );
}

function folderStatus({ file, folder, size }: StagedEntry): string {
  if (!folder || folder.error) return "";
  if (folder.count === null) return "Reading…";
  const summary = `${folder.count} file${folder.count === 1 ? "" : "s"} · ${formatSize(size)}`;
  if (file) return `${summary} · ZIP`;
  const pct = size > 0 ? Math.floor((folder.prepared / size) * 100) : 0;
  return `${summary} · ${pct}%`;
}

/** What happens to a folder's hidden items, skipped ones first. */
function hiddenSummary({ hidden, choices }: StagedFolder): string {
  const skipped = hidden.filter((name) => !isIncluded(name, choices));
  return skipped.length ? `Skipped ${nameList(skipped)}` : `Includes ${nameList(hidden)}`;
}

/** "a, b, c and 2 more" */
function nameList(names: string[]): string {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
}
