import type { FxId } from '../types';

export const FX_INFO: Record<FxId, { name: string; emoji: string; hint: string; color: string }> = {
  stutter: { name: 'Stutter', emoji: '🐔', hint: 'Repeats a tiny slice', color: '#ff4d6d' },
  tapestop: { name: 'Tape Stop', emoji: '📼', hint: 'Slows to a halt', color: '#ff9f1c' },
  filterdown: { name: 'Muffle', emoji: '🌊', hint: 'Sweeps the brightness away', color: '#4d8dff' },
  filterup: { name: 'Thin Out', emoji: '🎈', hint: 'Sweeps the bass away', color: '#22d3ee' },
  echoout: { name: 'Echo Out', emoji: '🏔️', hint: 'Trails off into echoes', color: '#9b5cff' },
  reverbwash: { name: 'Big Wash', emoji: '🌌', hint: 'Drowns it in space', color: '#ff5cc8' },
  crush: { name: 'Crush', emoji: '👾', hint: 'Old video game grit', color: '#a3e635' },
  gate: { name: 'Chopper', emoji: '✂️', hint: 'Chops in time', color: '#ffe14d' },
  wobble: { name: 'Wobble', emoji: '🌀', hint: 'Wub wub wub', color: '#3ddc97' },
};
export const FX_IDS = Object.keys(FX_INFO) as FxId[];
