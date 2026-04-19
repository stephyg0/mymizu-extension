import React from "react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error("mymizu UI error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            background: "#f5f7fa",
            color: "#2c2f32",
            fontFamily: '"Plus Jakarta Sans", sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: "520px",
              width: "100%",
              padding: "24px",
              borderRadius: "28px",
              background: "rgba(255,255,255,0.92)",
              boxShadow: "0 16px 36px rgba(11, 15, 17, 0.12)",
            }}
          >
            <p style={{ margin: "0 0 8px", color: "#00628c", fontWeight: 800 }}>
              Something went wrong
            </p>
            <p style={{ margin: 0, lineHeight: 1.6 }}>
              The map hit an unexpected data issue. Refresh the page and try again.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
