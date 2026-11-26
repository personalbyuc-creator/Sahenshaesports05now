import React from 'react';

/** Shows the real error on screen instead of a black page. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App crashed:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', background: '#050807', color: '#e2e8f0', padding: 16, fontFamily: 'system-ui, sans-serif' }}>
        <h2 style={{ color: '#10e5a5', margin: '0 0 8px' }}>Sahensha – something went wrong</h2>
        <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, background: '#0c1613', padding: 12, borderRadius: 8, border: '1px solid #14b8a6' }}>
          {String(error.message || error)}
          {'\n\n'}
          {String(error.stack || '').split('\n').slice(0, 8).join('\n')}
        </pre>
        <button
          onClick={() => location.reload()}
          style={{ marginTop: 12, padding: '10px 16px', borderRadius: 10, background: '#10e5a5', color: '#022', fontWeight: 700, border: 0 }}
        >
          Reload
        </button>
      </div>
    );
  }
}
