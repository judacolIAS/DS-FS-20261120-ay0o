const MAX_MESSAGE_LENGTH = 200;
/** Anything that looks like a URL (connection strings carry credentials) is removed. */
const URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi;

export interface SafeErrorFields {
  errorName: string;
  errorCode?: string;
  errorMessage?: string;
}

/** Fields of an unknown error that are safe to write to logs: no URLs, bounded length. */
export function toSafeErrorFields(error: unknown): SafeErrorFields {
  if (!(error instanceof Error)) {
    return { errorName: typeof error };
  }
  const code = 'code' in error && typeof error.code === 'string' ? error.code : undefined;
  return {
    errorName: error.name,
    ...(code !== undefined && { errorCode: code }),
    errorMessage: error.message.replace(URL_PATTERN, '[redacted-url]').slice(0, MAX_MESSAGE_LENGTH),
  };
}
