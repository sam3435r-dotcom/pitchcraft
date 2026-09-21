// src/ErrorBoundary.jsx
//
// Class component is required here — React Error Boundaries have no hook
// equivalent. Wraps the whole app in main.jsx so a render error anywhere
// (a bad API response shape, an unexpected null, etc.) shows a recoverable
// screen instead of a blank white page.

import React from "react";

const BG = "#0F1115";
const TEXT = "#EDEDEC";
const SUBTEXT = "#9A9B98";
const BLUE = "#1E9E5A";
const GREEN = "#D4A72C";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // Centralized place to eventually wire up real error reporting
    // (Sentry, LogRocket, etc.) without touching any other component.
    console.error("Unhandled application error:", error, info);
  }

  handleReload = () => {
    window.location.href = "/";
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        style={{
          minHeight: "100vh", width: "100%", display: "flex", alignItems: "center", justifyContent: "center",
          background: BG, color: TEXT, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif", padding: "24px",
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <div
            style={{
              width: 56, height: 56, borderRadius: 16, margin: "0 auto 20px", display: "flex", alignItems: "center",
              justifyContent: "center", fontSize: 24, backgroundImage: `linear-gradient(135deg, ${BLUE}, ${GREEN})`,
            }}
          >
            ⚽
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: SUBTEXT, marginBottom: 24, lineHeight: 1.6 }}>
            An unexpected error stopped the page from loading. Your data is safe — this is just a display issue.
            Try reloading; if it keeps happening, please contact support.
          </p>
          <button
            onClick={this.handleReload}
            style={{
              padding: "12px 24px", borderRadius: 12, fontWeight: 600, fontSize: 14, color: "white", border: "none",
              cursor: "pointer", backgroundImage: `linear-gradient(135deg, ${BLUE}, ${GREEN})`,
            }}
          >
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
