import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { isApiError } from '@/shared/api/api-error';

/**
 * Maps a backend 400 (`errors[]`) onto form fields. Returns the message for
 * anything that cannot be attached to a known field, to show as a form-level
 * error (e.g. in an `Alert`). Never exposes non-API error internals.
 */
export function applyApiErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string | undefined {
  if (!isApiError(error)) {
    return 'An unexpected error occurred. Please try again.';
  }
  let mapped = 0;
  for (const issue of error.issues) {
    const field = fields.find((candidate) => candidate === issue.field);
    if (field !== undefined) {
      setError(field, { type: 'server', message: issue.messages.join(' ') });
      mapped += 1;
    }
  }
  return mapped > 0 && mapped === error.issues.length ? undefined : error.message;
}
