/** Drag payloads shared by the library, the controller and the studio. */
const INSTRUMENT = 'application/x-starjam-instrument';
const PAD = 'application/x-starjam-pad';
export const setInstrumentDrag = (dt: DataTransfer, id: string, note?: number) => { dt.setData(INSTRUMENT, JSON.stringify({ id, note })); dt.effectAllowed = 'copy'; };
export const setPadDrag = (dt: DataTransfer, pad: number) => { dt.setData(PAD, String(pad)); dt.effectAllowed = 'copyMove'; };
export const canDrop = (dt: DataTransfer) => dt.types.includes(INSTRUMENT) || dt.types.includes(PAD);
export function readDrop(dt: DataTransfer): { kind: 'instrument'; id: string; note?: number } | { kind: 'pad'; pad: number } | null {
  try {
    const ins = dt.getData(INSTRUMENT);
    if (ins) return { kind: 'instrument', ...(JSON.parse(ins) as { id: string; note?: number }) };
    const pad = dt.getData(PAD);
    return pad ? { kind: 'pad', pad: Number(pad) } : null;
  } catch { return null; }
}
