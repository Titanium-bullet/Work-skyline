import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  /** Rendered instead of the children if the subtree throws. */
  fallback: ReactNode;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * Catches errors thrown while the 3D scene renders (a bad geometry, say) so
 * they don't unmount the whole app: without a boundary React drops the entire
 * root, leaving a blank page. A WebGL context that can't be created at all
 * never reaches React — that case is handled by `supportsWebGL()` in App.tsx
 * before the scene is mounted. A context that is lost later does not reach
 * React either; three only logs it and stops drawing.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("3D scene failed to render:", error, info.componentStack);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
