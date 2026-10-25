export class AuthzError extends Error {
  readonly status: 401 | 403;

  constructor(message: string, status: 401 | 403 = 403) {
    super(message);
    this.name = "AuthzError";
    this.status = status;
  }
}

export class ValidationError extends Error {
  readonly fieldErrors: Record<string, string>;

  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "ValidationError";
    this.fieldErrors = fieldErrors;
  }
}

export class RateLimitError extends Error {
  constructor(message = "Too many credential requests. Wait a minute and try again.") {
    super(message);
    this.name = "RateLimitError";
  }
}
