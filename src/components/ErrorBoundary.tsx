import React from 'react';

/**
 * Shows the real error on screen instead of a blank black page.
 * Tap "Reload" to retry. Safe to keep in production.
 */
interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ minHeight: '100dvh', background: '#050807', color: '#e2e8f0', padding: 20, fontFamily: 'sans-serif' }}>
        <h2 style={{ color: '#f87171', marginBottom: 8 }}>Something went wrong</h2>
        <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, background: '#0b1411', padding: 12, borderRadius: 8 }}>
          {String(this.state.error.message || this.state.error)}
          {'\n\n'}
          {String(this.state.error.stack || '').split('\n').slice(0, 6).join('\n')}
        </pre>
        <button
          onClick={() => window.location.reload()}
          style={{ marginTop: 12, padding: '10px 18px', borderRadius: 10, background: '#10b981', color: '#04120d', fontWeight: 700, border: 0 }}
        >
          Reload
        </button>
      </div>
    );
  }
}
