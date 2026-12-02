import React from 'react';

// Catches a page that fails to load or crashes, and shows a calm message with a way out
// instead of a blank white screen. A common cause: the site was updated while a tab was open,
// so the old page files no longer exist; reloading fetches the new ones.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('Page error:', error?.message || error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          minHeight: '70vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center',
          color: 'var(--text, #0f172a)', fontFamily: 'var(--font-sans, system-ui, sans-serif)',
        }}
      >
        <h1 style={{ fontSize: 22, margin: 0 }}>Something went wrong</h1>
        <p style={{ margin: 0, maxWidth: 420, color: 'var(--text-muted, #64748b)', lineHeight: 1.5 }}>
          The page could not be shown. This can happen right after Midway is updated. Reloading usually fixes it.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
          <button type="button" className="mm-btn mm-btn-primary" onClick={() => window.location.reload()}>Reload</button>
          <a className="mm-btn mm-btn-outline" href="/dashboard" style={{ textDecoration: 'none' }}>Go to the home page</a>
        </div>
      </div>
    );
  }
}
