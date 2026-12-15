export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : 'Unexpected error')
