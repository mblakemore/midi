/** Pure MIDI helpers. */
export type MidiMessage = { type: 'on' | 'off' | 'cc'; channel: number; num: number; value: number };

/** Notes and controllers only; everything else (pitch bend, pressure, sysex, clock) and malformed data gives null. Channel is 1..16. */
export function decode(d: ArrayLike<number>): MidiMessage | null {
  if (d.length < 3 || d[0] < 0x80 || d[0] >= 0xf0 || d[1] > 127 || d[2] > 127) return null;
  const channel = (d[0] & 15) + 1, num = d[1], value = d[2];
  switch (d[0] & 0xf0) {
    case 0x90: return { type: value > 0 ? 'on' : 'off', channel, num, value };
    case 0x80: return { type: 'off', channel, num, value };
    case 0xb0: return { type: 'cc', channel, num, value };
    default: return null;
  }
}

/** The shift, preferring whole octaves, that brings all of these stray notes back onto pads. null when that is not a plausible explanation. */
export function suggestOffset(notes: number[], pads: number[]): number | null {
  if (!notes.length || !pads.length) return null;
  const known = new Set(pads);
  const candidates = [12, 24, 36, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].flatMap((n) => [n, -n]);
  return candidates.find((c) => notes.every((n) => known.has(n + c))) ?? null;
}

const hex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
/** One readable line for the monitor. */
export function explain(d: number[]): { text: string; hex: string } {
  const h = d.map(hex).join(' ');
  const m = decode(d);
  if (m) {
    const what = m.type === 'cc' ? 'Control ' + m.num + ' = ' + m.value : m.type === 'on' ? 'Note ' + m.num + ' on, velocity ' + m.value : 'Note ' + m.num + ' off';
    return { text: what + ' (channel ' + m.channel + ')', hex: h };
  }
  const kind: string | undefined = { 0xa0: 'Key pressure', 0xc0: 'Program change', 0xd0: 'Channel pressure', 0xe0: 'Pitch bend' }[d[0] & 0xf0];
  return { text: kind ? kind + ' (channel ' + ((d[0] & 15) + 1) + ')' : 'System message', hex: h };
}
