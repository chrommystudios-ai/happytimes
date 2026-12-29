import { Component, type ErrorInfo, type ReactNode } from 'react'
import Button from './ui/Button'
import Card from './ui/Card'

interface State {
  hasError: boolean
  message: string
}

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: import.meta.env.DEV ? error.message : '',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('Uncaught app error:', error, info.componentStack)
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-pink p-4">
          <Card className="max-w-md text-center">
            <h1 className="text-2xl font-black text-coral">Something went wrong</h1>
            <p className="mt-2 text-sm text-ink/80">
              {this.state.message || 'An unexpected error occurred while loading this page.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Button type="button" onClick={() => window.location.reload()}>
                Reload page
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  this.setState({ hasError: false, message: '' })
                  window.location.href = '/'
                }}
              >
                Go home
              </Button>
            </div>
          </Card>
        </div>
      )
    }
    return this.props.children
  }
}
