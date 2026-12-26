/** Projects that come from outside: files dropped on the window and share links. Both are untrusted and go through persist's checks. */
import { useEffect, useState } from 'react';
import { toast } from '../../bus';
import { adoptProject, importProjectFile, readShareLink, SHARE_PREFIX } from '../../persist/projects';
import { getState, useStore } from '../../store';
import type { Project } from '../../types';
import { Button, Dialog, Icon } from '../common';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

export async function openProjectFile(file: File): Promise<void> {
  try {
    const project = await importProjectFile(file);
    await adoptProject(project);
    toast('Opened “' + project.name + '”', 'success');
  } catch (e) { toast(message(e), 'error'); }
}

export function FileDrop() {
  const [over, setOver] = useState(false);
  useEffect(() => {
    let depth = 0;
    const blocked = () => !!document.querySelector('dialog[open]');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setOver(!blocked()); } };
    const leave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setOver(false); } };
    // Without this the browser would navigate away from the app to show the dropped file.
    const move = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      depth = 0; setOver(false);
      if (!hasFiles(e)) return;
      const taken = e.defaultPrevented; // a dialog with its own drop area already used it
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (taken || !file) return;
      if (/\.json$/i.test(file.name) || file.type === 'application/json') void openProjectFile(file);
      else if (file.type.startsWith('audio/') || /\.(wav|mp3|ogg|m4a|flac|aiff?)$/i.test(file.name)) toast('That is a sound. Drop it into the sampler to use it.', 'info', { label: 'Open sampler', run: () => getState().set({ dialog: 'sampler' }) });
      else toast('StarJam can open .starjam.json projects and audio files.', 'error');
    };
    addEventListener('dragenter', enter); addEventListener('dragleave', leave); addEventListener('dragover', move); addEventListener('drop', drop);
    return () => { removeEventListener('dragenter', enter); removeEventListener('dragleave', leave); removeEventListener('dragover', move); removeEventListener('drop', drop); };
  }, []);
  return over ? <div className="shell-drop" aria-hidden="true"><div><Icon name="projects" size={54} /><strong>Drop to open this project</strong><span>Your current project is already saved.</span></div></div> : null;
}

export function ShareLink() {
  const [project, setProject] = useState<Project | null>(null);
  const current = useStore((s) => s.project.name);
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith(SHARE_PREFIX)) return;
      try { setProject(readShareLink()); } catch (e) { toast(message(e), 'error'); }
      history.replaceState(null, '', location.pathname + location.search); // so a reload does not ask again
    };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);
  if (!project) return null;
  const close = () => setProject(null);
  const notes = project.patterns.reduce((n, p) => n + Object.values(p.notes).reduce((m, l) => m + l.length, 0), 0);
  return (
    <Dialog title="Someone shared a jam" width={460} onClose={close}>
      <div className="shell-shared">
        <span className="emoji" aria-hidden="true">{project.emoji}</span>
        <div><h3>{project.name}</h3><p className="sj-dim">{Math.round(project.bpm)} BPM, {project.tracks.length} tracks, {project.patterns.length} {project.patterns.length === 1 ? 'pattern' : 'patterns'}, {notes} notes</p></div>
      </div>
      <p>It opens as a new project. “{current}” stays saved in your projects.</p>
      <div className="sj-row shell-end">
        <Button variant="ghost" onClick={close}>Not now</Button>
        <Button variant="primary" onClick={() => { close(); adoptProject(project).then(() => toast('Opened “' + project.name + '”', 'success'), (e: unknown) => toast(message(e), 'error')); }}>Open jam</Button>
      </div>
    </Dialog>
  );
}
