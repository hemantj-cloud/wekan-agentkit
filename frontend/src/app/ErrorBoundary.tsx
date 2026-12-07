import { Component, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

type Props = { children: ReactNode; resetKey?: string };

/** Catches render errors in a page so one broken screen doesn't blank the app. Clears itself when `resetKey` (the route) changes. */
export class ErrorBoundary extends Component<Props, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  componentDidUpdate(prev: Props) { if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: undefined }); }
  render() {
    if (!this.state.error) return this.props.children;
    return <main className="page narrow" id="main" tabIndex={-1}><h1>Something went wrong on this page</h1><p className="lede">Your saved work is safe. Reload to try again, or use the links above to go elsewhere.</p><button className="btn-primary" onClick={() => location.reload()}>Reload</button></main>;
  }
}

/** Error boundary keyed to the current path, so navigating away from a broken page recovers. */
export function RouteErrorBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary resetKey={useLocation().pathname}>{children}</ErrorBoundary>;
}
