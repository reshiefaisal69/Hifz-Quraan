// Joins MP3 files into one. MP3 is a stream of independent frames, so files of
// the same recording can be joined by removing each file's tags (ID3v2 at the
// start, ID3v1 at the end) and putting the frames one after another.

/** Length of an ID3v2 tag at the start of `bytes`, or 0. */
export function id3v2Length(bytes: Uint8Array): number {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return 0; // "ID3"
  const size = ((bytes[6]! & 0x7f) << 21) | ((bytes[7]! & 0x7f) << 14) | ((bytes[8]! & 0x7f) << 7) | (bytes[9]! & 0x7f);
  const footer = (bytes[5]! & 0x10) !== 0 ? 10 : 0;
  return Math.min(bytes.length, 10 + size + footer);
}

/** Length of an ID3v1 tag at the end of `bytes`, or 0. */
export function id3v1Length(bytes: Uint8Array): number {
  const n = bytes.length;
  if (n < 128) return 0;
  return bytes[n - 128] === 0x54 && bytes[n - 127] === 0x41 && bytes[n - 126] === 0x47 ? 128 : 0; // "TAG"
}

export function stripTags(bytes: Uint8Array): Uint8Array {
  const start = id3v2Length(bytes);
  const end = bytes.length - id3v1Length(bytes);
  return end > start ? bytes.subarray(start, end) : new Uint8Array(0);
}

/** Joins MP3 files (as bytes) into one, keeping the first file's ID3v2 tag. */
export function joinMp3(files: Uint8Array[]): Uint8Array {
  if (files.length === 0) return new Uint8Array(0);
  const head = files[0]!.subarray(0, id3v2Length(files[0]!));
  const bodies = files.map(stripTags);
  const total = head.length + bodies.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(total);
  out.set(head, 0);
  let offset = head.length;
  for (const b of bodies) {
    out.set(b, offset);
    offset += b.length;
  }
  return out;
}

/** A file name that is safe on phones and computers. */
export function safeFileName(name: string): string {
  // eslint-disable-next-line no-control-regex -- control characters are exactly what must go
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "recitation";
}
