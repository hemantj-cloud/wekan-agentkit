import { Component, type ReactNode } from 'react';

/** Catches render errors in a page so one broken screen doesn't blank the app. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <main className="page narrow" id="main"><h1>Something went wrong on this page</h1><p className="lede">Your saved work is safe. Reload to try again.</p><button className="btn-primary" onClick={() => location.reload()}>Reload</button></main>;
  }
}
