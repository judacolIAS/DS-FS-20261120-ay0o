import type { LoggerService } from '@nestjs/common';
import type { LogLevel } from '../../config/env.validation';

type EmittedLevel = Exclude<LogLevel, 'silent'>;

const SEVERITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Minimal structured logger: one JSON object per line on stdout/stderr.
 * Pass an object as the message to attach fields (e.g. `{ msg, requestId }`).
 * Nest passes the logger context as the last string parameter and, for
 * `error`, an optional stack before it.
 */
export class JsonLogger implements LoggerService {
  constructor(private readonly threshold: LogLevel) {}

  log(message: unknown, ...params: unknown[]): void {
    this.write('info', message, params);
  }

  error(message: unknown, ...params: unknown[]): void {
    this.write('error', message, params);
  }

  warn(message: unknown, ...params: unknown[]): void {
    this.write('warn', message, params);
  }

  debug(message: unknown, ...params: unknown[]): void {
    this.write('debug', message, params);
  }

  verbose(message: unknown, ...params: unknown[]): void {
    this.write('debug', message, params);
  }

  fatal(message: unknown, ...params: unknown[]): void {
    this.write('error', message, params);
  }

  private write(level: EmittedLevel, message: unknown, params: unknown[]): void {
    if (SEVERITY[level] < SEVERITY[this.threshold]) {
      return;
    }
    const strings = params.filter((param): param is string => typeof param === 'string');
    const context = strings.length > 0 ? strings[strings.length - 1] : undefined;
    const stack = level === 'error' && strings.length > 1 ? strings[0] : undefined;
    const fields = isRecord(message) ? message : { msg: String(message) };

    const line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      context,
      ...fields,
      stack,
    });
    (level === 'error' ? process.stderr : process.stdout).write(`${line}\n`);
  }
}
