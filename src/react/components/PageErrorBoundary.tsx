import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode; fallback: ReactNode; pathname: string };

/** Replaces a page that failed to load or render. Navigating away clears the failure. */
export class PageErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate({ pathname }: Props) {
    if (this.state.failed && pathname !== this.props.pathname) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
