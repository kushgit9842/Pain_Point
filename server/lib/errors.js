// Errors the API can show to people. Every error has an HTTP status and a short
// code the website uses to pick a friendly message.
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message) => new AppError(400, 'BAD_REQUEST', message);

// Turn anything thrown into { status, body } for the response.
export function toResponse(error) {
  if (error instanceof AppError) {
    return { status: error.status, body: { error: error.message, code: error.code } };
  }
  console.error('Unexpected error:', error?.message || error);
  return {
    status: 500,
    body: { error: 'Something went wrong on our side. Please try again.', code: 'SERVER_ERROR' },
  };
}
