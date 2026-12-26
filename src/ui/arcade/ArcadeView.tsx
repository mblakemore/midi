/** The arcade: hall of cabinets, one game's lobby, and the stage a game runs on. */
import { useEffect } from 'react';
import { getGame } from '../../arcade/registry';
import Hub from './Hub';
import Lobby from './Lobby';
import { followHash, useArcadeNav } from './nav';
import Stage from './Stage';
import './arcade.css';
import './hub.css';

export default function ArcadeView() {
  const id = useArcadeNav((s) => s.game), run = useArcadeNav((s) => s.run), runId = useArcadeNav((s) => s.runId);
  useEffect(() => {
    // Take the address once, then clear it so that reloading does not throw anyone back into a game.
    const read = () => { if (followHash(location.hash)) history.replaceState(null, '', location.pathname + location.search); };
    read();
    addEventListener('hashchange', read);
    return () => { removeEventListener('hashchange', read); useArcadeNav.getState().leaveRun(); };
  }, []);
  const game = getGame(id);
  if (game && run) return <Stage key={runId} game={game} run={run} />;
  return game ? <Lobby key={game.id} game={game} /> : <Hub />;
}
