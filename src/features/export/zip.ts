import { Inflate } from "fflate";

/** A file that is read piece by piece, because a backup full of photos can be larger than a phone's memory. */
export type ByteSource = { size: number; read: (start: number, length: number) => Promise<Uint8Array> };
export type ZipFile = { name: string; read: () => Promise<Uint8Array> };
/** The file is a ZIP, but part of it is missing or was changed. */
export class DamagedZipError extends Error {}

const crcTable = Uint32Array.from({ length: 256 }, (_, i) => { let c = i; for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
async function readExactly(source: ByteSource, start: number, length: number): Promise<Uint8Array> {
  if (start < 0 || start + length > source.size) throw new DamagedZipError();
  const bytes = await source.read(start, length);
  if (bytes.length !== length) throw new DamagedZipError();
  return bytes;
}
function inflate(packed: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let at = 0;
  const stream = new Inflate(piece => {
    if (at + piece.length > size) throw new DamagedZipError();
    out.set(piece, at); at += piece.length;
  });
  stream.push(packed, true);
  if (at !== size) throw new DamagedZipError();
  return out;
}

/** Lists what is in a ZIP. Each file is read when asked for, and checked against the checksum stored with it. Returns null when it is not a ZIP. */
export async function openZip(source: ByteSource): Promise<Map<string, ZipFile> | null> {
  if (source.size < 4) return null;
  const start = view(await readExactly(source, 0, 4)).getUint32(0, true);
  if (start !== 0x04034b50 && start !== 0x06054b50) return null;
  // The list of files is at the end, followed by a record that may carry a comment.
  const tailStart = Math.max(0, source.size - 65_557);
  const tail = view(await readExactly(source, tailStart, source.size - tailStart));
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new DamagedZipError();
  const count = tail.getUint16(end + 10, true);
  const list = await readExactly(source, tail.getUint32(end + 16, true), tail.getUint32(end + 12, true));
  const files = new Map<string, ZipFile>();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > list.length) throw new DamagedZipError();
    const item = view(list.subarray(at));
    if (item.getUint32(0, true) !== 0x02014b50) throw new DamagedZipError();
    const [method, crc, packedSize, size] = [item.getUint16(10, true), item.getUint32(16, true), item.getUint32(20, true), item.getUint32(24, true)];
    const [nameLength, offset] = [item.getUint16(28, true), item.getUint32(42, true)];
    const name = new TextDecoder().decode(list.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + item.getUint16(30, true) + item.getUint16(32, true);
    if (files.has(name)) throw new DamagedZipError();
    files.set(name, { name, read: async () => {
      const header = view(await readExactly(source, offset, 30));
      if (header.getUint32(0, true) !== 0x04034b50) throw new DamagedZipError();
      const packed = await readExactly(source, offset + 30 + header.getUint16(26, true) + header.getUint16(28, true), packedSize);
      let bytes: Uint8Array;
      try { bytes = method === 0 ? packed : inflate(packed, size); } catch { throw new DamagedZipError(); }
      if ((method !== 0 && method !== 8) || bytes.length !== size || crc32(bytes) !== crc) throw new DamagedZipError();
      return bytes;
    } });
  }
  return files;
}
