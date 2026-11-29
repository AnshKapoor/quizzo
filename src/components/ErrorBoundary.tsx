import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Called by the "Back to start" button; the boundary then tries to render its children again. */
  onReset: () => void;
}

/** Keeps one broken screen from blanking the whole app: shows what happened and a way back instead. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Screen crashed:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty">
        <h2>Something went wrong</h2>
        <p>This screen hit an error. Your cards and progress are safe.</p>
        <pre className="sub" style={{ whiteSpace: 'pre-wrap' }}>{this.state.error.message}</pre>
        <button
          type="button"
          className="primary"
          onClick={() => {
            this.setState({ error: null });
            this.props.onReset();
          }}
        >
          Back to start
        </button>
      </div>
    );
  }
}
