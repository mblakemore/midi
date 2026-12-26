import type { ProjectArt as Art } from '../../persist/projects';

const arc = (r: number, from: number, to: number) => {
  const p = (a: number) => { const t = a * Math.PI * 2 - Math.PI / 2; return (100 + r * Math.cos(t)).toFixed(2) + ' ' + (62 + r * Math.sin(t)).toFixed(2); };
  return 'M' + p(from) + 'A' + r + ' ' + r + ' 0 0 1 ' + p(to);
};

/** A record sleeve drawn from the music: each ring is a track, each mark a step it plays on. Empty projects show their pads instead. */
export function ProjectArt({ art, emoji, color }: { art: Art; emoji: string; color: string }) {
  const lanes = art.lanes, gap = Math.min(11, 37 / lanes.length);
  return (
    <svg className="prj-art" viewBox="0 0 200 124" aria-hidden="true" style={{ ['--c' as string]: color }}>
      {lanes.length ? <>
        <circle cx="100" cy="62" r={20 + lanes.length * gap} className="disc" />
        {lanes.map((l, i) => {
          const r = 20 + (i + 0.5) * gap;
          return <g key={i} fill="none" strokeWidth={gap * 0.6} strokeLinecap="round">
            <circle cx="100" cy="62" r={r} stroke={l.color} strokeOpacity="0.14" />
            {l.hits.map((h) => <path key={h} d={arc(r, (h + 0.22) / 16, (h + 0.62) / 16)} stroke={l.color} />)}
          </g>;
        })}
        <circle cx="100" cy="62" r="15" className="hub" />
        <text x="100" y="67.5" textAnchor="middle" fontSize="16">{emoji}</text>
      </> : <>
        {art.pads.map((c, i) => <rect key={i} x={57 + (i % 4) * 22} y={85 - Math.floor(i / 4) * 22} width="19" height="19" rx="5" fill={c} fillOpacity="0.28" stroke={c} strokeWidth="1.6" />)}
      </>}
    </svg>
  );
}
