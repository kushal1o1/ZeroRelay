// Turns dropped or picked folders into flat file lists, ready to be zipped.

export interface FolderFile {
  /** Path including the folder's own name, e.g. "Photos/2024/a.jpg". */
  path: string;
  file: File;
}

export interface FolderListing {
  files: FolderFile[];
  /** Names of the hidden items found, included or not. Items inside a skipped
   *  folder aren't listed. */
  hidden: string[];
}

export interface FolderSource {
  name: string;
  /** List the folder's files. Empty subfolders are left out, and so are hidden
   *  items that `choices` (or the default) skips. */
  list: (opts: { choices: HiddenChoices; signal: AbortSignal }) => Promise<FolderListing>;
}

/** Hidden items the user chose to include or skip, by name. */
export type HiddenChoices = Readonly<Record<string, boolean>>;

/** What someone dropped or picked. */
export interface FileSelection {
  files: File[];
  folders: FolderSource[];
}

/** Files operating systems scatter around that nobody means to share. */
const OS_JUNK = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);
/** Tool folders that are huge and can be recreated. Dotfiles are covered below. */
const TOOL_FOLDERS = new Set(["node_modules", "venv", "__pycache__"]);

/** Dotfiles that are a normal part of a project: sent unless unticked. */
const PROJECT_DOTFILES = new Set([
  ".gitignore",
  ".gitattributes",
  ".github",
  ".editorconfig",
  ".env.example",
]);
const SECRETS = /^\.(env(\..+)?|ssh|aws|gnupg|npmrc|netrc|pypirc)$/;

/** "Hidden items" are things people rarely mean to share: dotfiles (.git, .env,
 *  ...) and tool folders. */
const isHidden = (name: string) => name.startsWith(".") || TOOL_FOLDERS.has(name);

/** Is this hidden item sent? The user's choice wins over the default. */
export const isIncluded = (name: string, choices: HiddenChoices) =>
  Object.hasOwn(choices, name) ? choices[name] : PROJECT_DOTFILES.has(name);

/** What to know before including a hidden item, or "" if nothing special. */
export function hiddenItemNote(name: string): string {
  if (PROJECT_DOTFILES.has(name)) return "";
  if (SECRETS.test(name)) return "may contain secrets";
  if (name === ".git") return "full history";
  if (TOOL_FOLDERS.has(name) || name === ".venv") return "can be very large";
  return "";
}

/** Read a drop. Must run inside the drop event: the browser empties the
 *  DataTransfer as soon as the handler returns. */
export function readDrop(data: DataTransfer): FileSelection {
  const selection: FileSelection = { files: [], folders: [] };
  for (const item of Array.from(data.items)) {
    if (item.kind !== "file") continue;
    const entry = item.webkitGetAsEntry?.();
    if (entry?.isDirectory) {
      selection.folders.push(droppedFolder(entry as FileSystemDirectoryEntry));
      continue;
    }
    const file = item.getAsFile();
    if (file) selection.files.push(file);
  }
  return selection;
}

/** Read an `<input type="file">`, with or without `webkitdirectory`. */
export function readInput(input: HTMLInputElement): FileSelection {
  const selection: FileSelection = { files: [], folders: [] };
  const byFolder = new Map<string, FolderFile[]>();
  for (const file of Array.from(input.files ?? [])) {
    // Browsers that can't pick folders fall back to plain files with no path.
    const path = file.webkitRelativePath;
    if (!path) {
      selection.files.push(file);
      continue;
    }
    const root = path.split("/")[0];
    const list = byFolder.get(root);
    if (list) list.push({ path, file });
    else byFolder.set(root, [{ path, file }]);
  }
  for (const [name, files] of byFolder) selection.folders.push(pickedFolder(name, files));
  return selection;
}

function droppedFolder(root: FileSystemDirectoryEntry): FolderSource {
  return {
    name: root.name,
    list: async ({ choices, signal }) => {
      const files: FolderFile[] = [];
      const hidden = new Set<string>();
      const walk = async (dir: FileSystemDirectoryEntry, path: string) => {
        for (const entry of await readEntries(dir)) {
          signal.throwIfAborted();
          if (OS_JUNK.has(entry.name)) continue;
          if (isHidden(entry.name)) {
            hidden.add(entry.name);
            // Not even opened: this is what keeps big project folders quick.
            if (!isIncluded(entry.name, choices)) continue;
          }
          const entryPath = `${path}/${entry.name}`;
          if (entry.isDirectory) await walk(entry as FileSystemDirectoryEntry, entryPath);
          else files.push({ path: entryPath, file: await toFile(entry as FileSystemFileEntry) });
        }
      };
      await walk(root, root.name);
      return { files, hidden: [...hidden].sort() };
    },
  };
}

/** The browser already listed everything in a picked folder; only filter it. */
function pickedFolder(name: string, all: FolderFile[]): FolderSource {
  return {
    name,
    list: async ({ choices }) => {
      const files: FolderFile[] = [];
      const hidden = new Set<string>();
      for (const item of all) {
        const inside = item.path.split("/").slice(1);
        if (OS_JUNK.has(inside[inside.length - 1])) continue;
        const hiddenParts = inside.filter(isHidden);
        const skippedAt = hiddenParts.findIndex((name) => !isIncluded(name, choices));
        const seen = skippedAt < 0 ? hiddenParts : hiddenParts.slice(0, skippedAt + 1);
        for (const name of seen) hidden.add(name);
        if (skippedAt < 0) files.push(item);
      }
      return { files, hidden: [...hidden].sort() };
    },
  };
}

const toFile = (entry: FileSystemFileEntry) =>
  new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** `readEntries` hands out a directory in batches; an empty batch is the end. */
async function readEntries(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    if (batch.length === 0) return all;
    all.push(...batch);
  }
}

const KEY_FILE = /^id_(rsa|dsa|ecdsa|ed25519)$|\.(pem|key|p12|pfx|ppk)$/i;

/** Names of files that look like private keys, to warn before sharing them. */
export function findKeyFiles(files: FolderFile[]): string[] {
  const names = files.map((f) => f.path.slice(f.path.lastIndexOf("/") + 1));
  return [...new Set(names.filter((name) => KEY_FILE.test(name)))];
}
