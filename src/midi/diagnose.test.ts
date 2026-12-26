import { describe, expect, it } from 'vitest';
import { diagnose, type Facts, type PortReport } from './diagnose';

const port = (o: Partial<PortReport> = {}): PortReport => ({ id: 'a', name: 'STARRYPAD', maker: '', state: 'connected', connection: 'open', used: true, virtual: false, error: null, notes: 0, controls: 0, clock: 0, other: 0, last: '', ...o });
const facts = (o: Partial<Facts> = {}): Facts => ({ access: 'ready', accessError: null, ports: [port()], handled: 0, channel: 'all', offset: 0, layout: 'x', audio: 'running', windows: true, ...o });

describe('diagnose', () => {
  it.each<[string, Partial<Facts>]>([
    ['D1', { access: 'insecure' }], ['D2', { access: 'unsupported' }], ['D3', { access: 'denied' }], ['D4', { access: 'idle' }],
    ['D5', { ports: [] }], ['D5', { ports: [port({ virtual: true, notes: 4 })] }],
    ['D6', { ports: [port({ error: 'busy' })] }], ['D7', { ports: [port({ clock: 90 })] }], ['D8', {}],
    ['D9', { ports: [port(), port({ id: 'b', name: 'Port 2', used: false, notes: 3 })] }],
    ['D10', { ports: [port({ notes: 3 })], channel: 2 }], ['D11', { ports: [port({ notes: 3 })] }],
    ['D12', { ports: [port({ notes: 3 })], handled: 3, audio: 'none' }], ['OK', { ports: [port({ controls: 3 })], handled: 3 }],
  ])('%s', (code, o) => { expect(diagnose(facts(o)).code).toBe(code); });
  it('mentions exclusive access only on Windows', () => {
    expect(diagnose(facts()).steps.join()).toContain('On Windows');
    expect(diagnose(facts({ windows: false })).steps.join()).not.toContain('On Windows');
  });
});
