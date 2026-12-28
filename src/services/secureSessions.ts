type Secure = { get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<void>; remove: (key: string) => Promise<void> };
type Open = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void>; removeItem: (key: string) => Promise<void> };
/** Some iPhones refuse a secure value over 2048 bytes. A character takes up to three. */
const pieceLength = 600;
type Head = { set: 0 | 1; pieces: number };

/**
 * Keeps sign-ins in secure storage, in pieces because one is longer than a value may be.
 * New pieces are written next to the old ones, and the head, written last, says which count. Stopping half way loses nothing.
 */
export function secureSessions(secure: Secure, open: Open) {
  const pieceKey = (key: string, set: number, i: number) => `${key}.${set}.${i}`;
  /** Not a secret: only says that this installation has a sign-in. iPhones keep secure values after an app is removed. */
  const markKey = (key: string) => `${key}.kept`;
  const readHead = async (key: string): Promise<Head | null> => {
    const [set, pieces] = (await secure.get(key) ?? "").split(".").map(Number);
    return (set === 0 || set === 1) && pieces > 0 ? { set, pieces } : null;
  };
  const removePieces = async (key: string, head: Head | null) => { if (head) for (let i = 0; i < head.pieces; i++) await secure.remove(pieceKey(key, head.set, i)); };

  let queue: Promise<unknown> = Promise.resolve();
  /** One at a time, so two saves never mix their pieces. */
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => { const turn = queue.then(work); queue = turn.catch(() => undefined); return turn; };

  async function save(key: string, value: string) {
    const old = await readHead(key);
    const head: Head = { set: old?.set === 0 ? 1 : 0, pieces: Math.max(1, Math.ceil(value.length / pieceLength)) };
    for (let i = 0; i < head.pieces; i++) await secure.set(pieceKey(key, head.set, i), value.slice(i * pieceLength, (i + 1) * pieceLength));
    await open.setItem(markKey(key), "1");
    await secure.set(key, `${head.set}.${head.pieces}`);
    await removePieces(key, old);
    await open.removeItem(key);
  }
  async function remove(key: string) {
    const head = await readHead(key);
    await secure.remove(key);
    await removePieces(key, head);
    await open.removeItem(key);
    await open.removeItem(markKey(key));
  }
  return {
    getItem: (key: string) => inTurn(async () => {
      // Earlier versions kept it in the app's ordinary storage. It moves the first time it is read.
      const earlier = await open.getItem(key);
      if (earlier !== null) { await save(key, earlier).catch(() => undefined); return earlier; }
      const head = await readHead(key);
      if (!head) return null;
      if (await open.getItem(markKey(key)) === null) { await remove(key); return null; }
      const pieces = await Promise.all(Array.from({ length: head.pieces }, (_, i) => secure.get(pieceKey(key, head.set, i))));
      return pieces.every(piece => piece !== null) ? pieces.join("") : null;
    }),
    setItem: (key: string, value: string) => inTurn(() => save(key, value)),
    removeItem: (key: string) => inTurn(() => remove(key)),
  };
}
