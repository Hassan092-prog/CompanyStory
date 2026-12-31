import { Component, type ReactNode } from 'react'

/**
 * The last line of defence. If a story can't be drawn because of a bug, this shows a message in its
 * place. Without it, React would remove the whole page, including the way back.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="wrap section" role="alert">
        <h2>We couldn’t show this story</h2>
        <p>Something in the file isn’t what we expected. Try another file below.</p>
      </div>
    )
  }
}
