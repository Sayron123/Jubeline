/** Keeps the decoded rows of a mascot's sheet. No browser code, so it can be tested. */

/**
 * Rows of a sheet, decoded when they are first asked for.
 *
 * @param decode - makes the picture of one row
 * @param thrifty - for large rows on phones: decode one at a time and hold two at most, the last one and the next
 */
export function rowStore<T extends { close(): void }>(decode: (row: number) => Promise<T>, thrifty: boolean) {
  const held = new Map<number, T>();
  const loading = new Set<number>();
  const failed = new Set<number>();
  let wanted = -1;
  /** The row that was returned last, so it may still be on screen. */
  let shown = -1;
  let closed = false;

  async function load(row: number) {
    loading.add(row);
    try {
      const img = await decode(row);
      if (closed || (thrifty && row !== wanted)) img.close();
      else held.set(row, img);
    } catch {
      failed.add(row);
    }
    loading.delete(row);
  }

  /** Closes every row but these. */
  function keep(...rows: number[]) {
    for (const [row, img] of held)
      if (!rows.includes(row)) {
        img.close();
        held.delete(row);
      }
  }

  return {
    /**
     * @returns the picture, null while it is on its way, or undefined when it can't be decoded, which is tried
     *   again the next time another row was wanted in between. A thrifty store closes
     *   every other picture as it returns one, so stop drawing the old one then.
     */
    get(row: number): T | null | undefined {
      if (row !== wanted) {
        failed.delete(row); // a lost connection may be back
        if (thrifty) keep(row, shown);
        wanted = row;
      }
      const img = held.get(row);
      if (!img) {
        if (failed.has(row)) return undefined;
        if (!loading.has(row) && !(thrifty && loading.size)) void load(row);
        return null;
      }
      shown = row;
      if (thrifty) keep(row);
      return img;
    },
    close() {
      closed = true;
      keep();
    },
  };
}
