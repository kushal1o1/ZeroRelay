import {
  type FileSelection,
  type FolderSource,
  type HiddenChoices,
  findKeyFiles,
} from "@/lib/folder";
import { generateId } from "@/lib/id";
import { createZip } from "@/lib/zip";
import { create } from "zustand";

/** Longest file name peers accept (see peer-protocol), minus ".zip". */
const FOLDER_NAME_MAX = 251;
const PROGRESS_EVERY_MS = 100;

export interface StagedFolder {
  /** Files inside, or null while the folder is still being listed. */
  count: number | null;
  /** Bytes prepared so far. */
  prepared: number;
  /** Names of the dotfiles and tool folders found inside. */
  hidden: string[];
  /** Which of those the user chose to include or skip. */
  choices: HiddenChoices;
  /** Files about to be sent that look like private keys. */
  keyFiles: string[];
  error?: string;
  source: FolderSource;
  abort: AbortController;
}

/** Something waiting in the composer to be sent. */
export interface StagedEntry {
  id: string;
  name: string;
  size: number;
  /** What gets sent. Null while a folder is being zipped, or if that failed. */
  file: File | null;
  folder?: StagedFolder;
}

interface StagingState {
  entries: StagedEntry[];
  /** Show the files view on top of whatever the composer was doing. */
  open: boolean;

  /** Stage files and folders next to what's already there, and show them. */
  add: (selection: FileSelection) => void;
  remove: (id: string) => void;
  /** Choose which hidden items a folder includes, and prepare it again. */
  setHiddenChoices: (id: string, choices: HiddenChoices) => void;
  /** Drop everything and go back to what the composer was doing. */
  clear: () => void;
  setOpen: (open: boolean) => void;
}

const newFolder = (source: FolderSource): StagedFolder => ({
  count: null,
  prepared: 0,
  hidden: [],
  choices: {},
  keyFiles: [],
  source,
  abort: new AbortController(),
});

export const useStagingStore = create<StagingState>((set, get) => {
  const patch = (id: string, change: (entry: StagedEntry) => StagedEntry) =>
    set((s) => ({ entries: s.entries.map((e) => (e.id === id ? change(e) : e)) }));
  const patchFolder = (id: string, change: Partial<StagedFolder>) =>
    patch(id, (e) => (e.folder ? { ...e, folder: { ...e.folder, ...change } } : e));

  /** List and zip a folder, reporting into its staged entry. */
  const prepare = async (id: string, { source, choices, abort }: StagedFolder) => {
    const { signal } = abort;
    try {
      const { files, hidden } = await source.list({ choices, signal });
      signal.throwIfAborted();
      patchFolder(id, { count: files.length, hidden, keyFiles: findKeyFiles(files) });
      if (files.length === 0) {
        patchFolder(id, {
          error: hidden.length ? "Everything in this folder is skipped." : "This folder is empty.",
        });
        return;
      }
      const size = files.reduce((sum, f) => sum + f.file.size, 0);
      patch(id, (e) => ({ ...e, size }));

      let last = 0;
      const zip = await createZip(
        files.map(({ path, file }) => ({ path, data: file, lastModified: file.lastModified })),
        {
          signal,
          onProgress: (prepared) => {
            const now = Date.now();
            if (now - last < PROGRESS_EVERY_MS) return;
            last = now;
            patchFolder(id, { prepared });
          },
        },
      );
      signal.throwIfAborted();
      const name = `${source.name.slice(0, FOLDER_NAME_MAX)}.zip`;
      patch(id, (e) => ({ ...e, file: new File([zip], name, { type: zip.type }) }));
    } catch (err) {
      if (signal.aborted) return;
      console.warn("Preparing a folder failed", err);
      patchFolder(id, { error: "Couldn't read everything in this folder." });
    }
  };

  return {
    entries: [],
    open: false,

    add: ({ files, folders }) => {
      const stagedFiles = files.map(
        (file): StagedEntry => ({ id: generateId(), name: file.name, size: file.size, file }),
      );
      const stagedFolders = folders.map((source) => {
        const folder = newFolder(source);
        const entry: StagedEntry = {
          id: generateId(),
          name: source.name,
          size: 0,
          file: null,
          folder,
        };
        return { entry, folder };
      });
      set((s) => ({
        open: true,
        entries: [...s.entries, ...stagedFiles, ...stagedFolders.map((f) => f.entry)],
      }));
      for (const f of stagedFolders) void prepare(f.entry.id, f.folder);
    },

    remove: (id) => {
      get()
        .entries.find((e) => e.id === id)
        ?.folder?.abort.abort();
      const entries = get().entries.filter((e) => e.id !== id);
      set(entries.length ? { entries } : { entries, open: false });
    },

    setHiddenChoices: (id, choices) => {
      const old = get().entries.find((e) => e.id === id)?.folder;
      if (!old) return;
      old.abort.abort();
      const folder = { ...newFolder(old.source), hidden: old.hidden, choices };
      patch(id, (e) => ({ ...e, size: 0, file: null, folder }));
      void prepare(id, folder);
    },

    clear: () => {
      for (const e of get().entries) e.folder?.abort.abort();
      set({ entries: [], open: false });
    },

    setOpen: (open) => set({ open }),
  };
});
