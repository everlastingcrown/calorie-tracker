type DatabaseFailureKind = 'storage' | 'corrupt' | 'constraint' | 'unknown';

export class DatabaseOperationError extends Error {
  readonly kind: DatabaseFailureKind;
  readonly operation: string;
  readonly userMessage: string;
  readonly recoverySuggestion: string | null;
  readonly cause: unknown;

  constructor(operation: string, cause: unknown) {
    const kind = classifyDatabaseError(cause);
    const userMessage = userMessageForOperation(operation, kind);
    const recoverySuggestion = recoverySuggestionForKind(kind);
    super(userMessage);
    this.name = 'DatabaseOperationError';
    this.kind = kind;
    this.operation = operation;
    this.userMessage = userMessage;
    this.recoverySuggestion = recoverySuggestion;
    this.cause = cause;
  }
}

export function withDatabaseErrorHandling<T>(operation: string, action: () => T): T {
  try {
    return action();
  } catch (error) {
    throw error instanceof DatabaseOperationError
      ? error
      : new DatabaseOperationError(operation, error);
  }
}

export async function withDatabaseErrorHandlingAsync<T>(
  operation: string,
  action: () => Promise<T>
): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw error instanceof DatabaseOperationError
      ? error
      : new DatabaseOperationError(operation, error);
  }
}

export function formatDatabaseErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof DatabaseOperationError)) return fallback;
  return error.recoverySuggestion
    ? `${error.userMessage}\n\n${error.recoverySuggestion}`
    : error.userMessage;
}

function classifyDatabaseError(error: unknown): DatabaseFailureKind {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();
  if (
    normalized.includes('database disk image is malformed') ||
    normalized.includes('file is not a database') ||
    normalized.includes('database is corrupted')
  ) {
    return 'corrupt';
  }
  if (
    normalized.includes('database or disk is full') ||
    normalized.includes('sqlite_full') ||
    normalized.includes('disk i/o error') ||
    normalized.includes('no space left')
  ) {
    return 'storage';
  }
  if (normalized.includes('constraint') || normalized.includes('foreign key')) {
    return 'constraint';
  }
  return 'unknown';
}

function userMessageForOperation(operation: string, kind: DatabaseFailureKind): string {
  if (kind === 'storage') {
    return `Could not ${operation}. Please check device storage space and try again.`;
  }
  if (kind === 'corrupt') {
    return `Could not ${operation} because the local database may be damaged.`;
  }
  if (kind === 'constraint') {
    return `Could not ${operation} because related saved data is missing or out of date. Please refresh and try again.`;
  }
  return `Could not ${operation}. Please try again.`;
}

function recoverySuggestionForKind(kind: DatabaseFailureKind): string | null {
  if (kind === 'corrupt') {
    return 'If this keeps happening, export a backup if possible, then restore from a recent backup or reinstall the app.';
  }
  if (kind === 'storage') {
    return 'Free some space on this device before saving more changes.';
  }
  return null;
}
