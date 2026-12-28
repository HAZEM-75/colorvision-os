/** Around every page: shows loading while its file downloads, and an Arabic message if it cannot load or fails. */
import { Component, Suspense, type ReactNode } from 'react';
import { ErrorState, LoadingState } from '../components/States';

export class PageBoundary extends Component<
  { children: ReactNode; path?: string },
  { failed: boolean; path?: string }
> {
  state: { failed: boolean; path?: string } = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  // Opening another page clears the error. A key would do it too, but it would also reset healthy pages.
  static getDerivedStateFromProps(
    { path }: { path?: string },
    state: { path?: string },
  ) {
    return path === state.path ? null : { failed: false, path };
  }
  render() {
    // A reload also fetches the new file names after an update.
    if (this.state.failed)
      return (
        <ErrorState
          message="الصفحة ما اتفتحتش. اتأكد من الإنترنت وجرّب تاني."
          onRetry={() => location.reload()}
        />
      );
    return (
      <Suspense fallback={<LoadingState />}>{this.props.children}</Suspense>
    );
  }
}
