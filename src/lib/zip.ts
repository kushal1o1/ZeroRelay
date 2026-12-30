// Builds a ZIP without compressing or copying file contents. The result is a
// Blob made of small headers plus references to the original files, so zipping
// a folder of videos doesn't load them into memory. Contents are read once up
// front because the format needs each file's checksum.
//
// Format: https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT
// ZIP64 records are added only where a size, offset or count needs them.

export interface ZipEntry {
  /** Path inside the archive, with "/" separators. */
  path: string;
  data: Blob;
  lastModified: number;
}

export interface ZipOptions {
  signal?: AbortSignal;
  /** Bytes read so far, across all entries. */
  onProgress?: (bytes: number) => void;
}

const MAX_U16 = 0xffff;
const MAX_U32 = 0xffffffff;
const VERSION_DEFAULT = 20;
const VERSION_ZIP64 = 45;
const FLAG_UTF8_NAMES = 0x0800;
const METHOD_STORED = 0;
/** Marked as made on Unix: some unzip tools garble UTF-8 names otherwise. */
const MADE_ON_UNIX = 3 << 8;
/** Unix mode of a regular file, rw-r--r--, in the upper 16 bits. */
const FILE_ATTRIBUTES = 0o100644 * 0x10000;

/** Read files in pieces this big: fast, and short enough to keep the UI smooth. */
const READ_CHUNK = 1024 * 1024;

/** Lookup tables for CRC-32, eight bytes at a time ("slicing-by-8"). Table 0 is
 *  the classic one-byte table; table n covers a byte with n more after it. */
const CRC_TABLES = (() => {
  const tables = Array.from({ length: 8 }, () => new Uint32Array(256));
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    tables[0][n] = c;
  }
  for (let t = 1; t < 8; t++) {
    for (let n = 0; n < 256; n++) {
      const prev = tables[t - 1][n];
      tables[t][n] = tables[0][prev & 0xff] ^ (prev >>> 8);
    }
  }
  return tables;
})();

/** Continue a running CRC-32 (start with 0xffffffff, invert at the end). */
function updateCrc(start: number, bytes: Uint8Array): number {
  const [t0, t1, t2, t3, t4, t5, t6, t7] = CRC_TABLES;
  let crc = start;
  let i = 0;
  for (; i + 8 <= bytes.length; i += 8) {
    crc =
      t7[(crc ^ bytes[i]) & 0xff] ^
      t6[((crc >>> 8) ^ bytes[i + 1]) & 0xff] ^
      t5[((crc >>> 16) ^ bytes[i + 2]) & 0xff] ^
      t4[((crc >>> 24) ^ bytes[i + 3]) & 0xff] ^
      t3[bytes[i + 4]] ^
      t2[bytes[i + 5]] ^
      t1[bytes[i + 6]] ^
      t0[bytes[i + 7]];
  }
  for (; i < bytes.length; i++) crc = t0[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return crc;
}

/** Little-endian record from [byte width, value] fields. */
function record(...fields: [width: 2 | 4 | 8, value: number][]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(fields.reduce((sum, [width]) => sum + width, 0));
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const [width, value] of fields) {
    if (width === 2) view.setUint16(at, value, true);
    else if (width === 4) view.setUint32(at, value, true);
    else view.setBigUint64(at, BigInt(value), true);
    at += width;
  }
  return bytes;
}

/** ZIP stores local time in two 16-bit fields, from 1980, in 2 s steps. */
function dosDateTime(ms: number): { time: number; date: number } {
  const d = new Date(ms);
  const year = d.getFullYear();
  if (!(year >= 1980 && year <= 2107)) return { time: 0, date: (1 << 5) | 1 };
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

async function crc32(data: Blob, onChunk: (bytes: number) => void): Promise<number> {
  let crc = MAX_U32;
  for (let offset = 0; offset < data.size; offset += READ_CHUNK) {
    const bytes = new Uint8Array(await data.slice(offset, offset + READ_CHUNK).arrayBuffer());
    crc = updateCrc(crc, bytes);
    onChunk(bytes.length);
  }
  return (crc ^ MAX_U32) >>> 0;
}

/** Zip `entries`. Rejects if a file can't be read or `signal` aborts. */
export async function createZip(entries: ZipEntry[], opts: ZipOptions = {}): Promise<Blob> {
  const { signal, onProgress } = opts;
  const body: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  let bytesRead = 0;

  for (const entry of entries) {
    signal?.throwIfAborted();
    const crc = await crc32(entry.data, (bytes) => {
      signal?.throwIfAborted();
      bytesRead += bytes;
      onProgress?.(bytesRead);
    });

    const name = new TextEncoder().encode(entry.path);
    const size = entry.data.size;
    const { time, date } = dosDateTime(entry.lastModified);
    const bigSize = size >= MAX_U32;
    const bigOffset = offset >= MAX_U32;
    const size32 = bigSize ? MAX_U32 : size;

    // Compressed and original size are the same: nothing is compressed.
    const localExtra = bigSize ? record([2, 1], [2, 16], [8, size], [8, size]) : record();
    const local = record(
      [4, 0x04034b50],
      [2, bigSize ? VERSION_ZIP64 : VERSION_DEFAULT],
      [2, FLAG_UTF8_NAMES],
      [2, METHOD_STORED],
      [2, time],
      [2, date],
      [4, crc],
      [4, size32],
      [4, size32],
      [2, name.length],
      [2, localExtra.length],
    );
    body.push(local, name, localExtra, entry.data);

    const wide: [8, number][] = [];
    if (bigSize) wide.push([8, size], [8, size]);
    if (bigOffset) wide.push([8, offset]);
    const centralExtra = wide.length ? record([2, 1], [2, wide.length * 8], ...wide) : record();
    const version = wide.length ? VERSION_ZIP64 : VERSION_DEFAULT;
    const central = record(
      [4, 0x02014b50],
      [2, MADE_ON_UNIX | version],
      [2, version],
      [2, FLAG_UTF8_NAMES],
      [2, METHOD_STORED],
      [2, time],
      [2, date],
      [4, crc],
      [4, size32],
      [4, size32],
      [2, name.length],
      [2, centralExtra.length],
      [2, 0], // comment length
      [2, 0], // disk number
      [2, 0], // internal attributes
      [4, FILE_ATTRIBUTES],
      [4, bigOffset ? MAX_U32 : offset],
    );
    directory.push(central, name, centralExtra);

    offset += local.length + name.length + localExtra.length + size;
    directorySize += central.length + name.length + centralExtra.length;
  }

  const end = endRecords(entries.length, directorySize, offset);
  return new Blob([...body, ...directory, ...end], { type: "application/zip" });
}

function endRecords(count: number, directorySize: number, directoryOffset: number): BlobPart[] {
  const zip64 = count >= MAX_U16 || directorySize >= MAX_U32 || directoryOffset >= MAX_U32;
  const end = record(
    [4, 0x06054b50],
    [2, 0], // this disk
    [2, 0], // disk with the directory
    [2, Math.min(count, MAX_U16)],
    [2, Math.min(count, MAX_U16)],
    [4, Math.min(directorySize, MAX_U32)],
    [4, Math.min(directoryOffset, MAX_U32)],
    [2, 0], // comment length
  );
  if (!zip64) return [end];

  const end64 = record(
    [4, 0x06064b50],
    [8, 44], // size of the rest of this record
    [2, VERSION_ZIP64],
    [2, VERSION_ZIP64],
    [4, 0], // this disk
    [4, 0], // disk with the directory
    [8, count],
    [8, count],
    [8, directorySize],
    [8, directoryOffset],
  );
  const locator = record(
    [4, 0x07064b50],
    [4, 0], // disk with the ZIP64 end record
    [8, directoryOffset + directorySize],
    [4, 1], // total disks
  );
  return [end64, locator, end];
}
