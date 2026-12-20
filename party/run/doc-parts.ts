// A room's Yjs doc in storage. One stored value holds at most 2 MB, so a big paste would make every save fail; the doc
// is saved in 1 MB parts: "doc", "doc:1", "doc:2", ..., and "docParts" says how many (rooms saved earlier have just "doc").
export const PART_BYTES = 1_000_000;

export const partKey = (i: number) => (i ? `doc:${i}` : "doc");

// Entries for one atomic storage.put. slice, not subarray: storing a view would copy its whole buffer into every part.
export const splitDoc = (update: Uint8Array): Record<string, Uint8Array | number> => {
  const count = Math.max(1, Math.ceil(update.length / PART_BYTES));
  const entries: Record<string, Uint8Array | number> = { docParts: count };
  for (let i = 0; i < count; i++) entries[partKey(i)] = update.slice(i * PART_BYTES, (i + 1) * PART_BYTES);
  return entries;
};

export const joinDoc = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
