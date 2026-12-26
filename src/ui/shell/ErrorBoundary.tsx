import { Component, type ReactNode } from 'react';
import { Button, Icon } from '../common';

/** Keeps a crash in one screen from taking the music, or the other screens, down with it. */
export class ErrorBoundary extends Component<{ name: string; onClose?: () => void; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: unknown) { return { error: error instanceof Error ? error : new Error(String(error)) }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const box = (
      <div className="shell-crash" role="alert">
        <Icon name="warning" size={34} />
        <h2>{this.props.name} hit a wrong note</h2>
        <p>Your project is safe. Try opening this screen again, or reload the page if it keeps happening.</p>
        <div className="sj-row">
          <Button variant="primary" onClick={() => this.setState({ error: null })}>Try again</Button>
          {this.props.onClose ? <Button onClick={this.props.onClose}>Close</Button> : <Button onClick={() => location.reload()}>Reload page</Button>}
        </div>
        <details><summary>Technical details</summary><code>{error.message}</code></details>
      </div>
    );
    return this.props.onClose ? <div className="shell-crash-veil">{box}</div> : box;
  }
}
