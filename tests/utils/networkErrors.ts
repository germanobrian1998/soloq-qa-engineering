import type { APIRequestContext } from '@playwright/test';

export interface ErrorText {
  message?: string
  stack?: string
  value?: string
  snippet?: string
}

const REQUEST_LOG = /[→←] /;
// eslint-disable-next-line no-control-regex -- Playwright dims each call log line with ANSI codes
const HEADER_LINE = /^((?:\x1B\[\d+m|\s)*- ([\w-]+): )[^\n\x1B]*/gm;
const SAFE_HEADERS = new Set(['accept', 'accept-encoding', 'content-length', 'content-type', 'date', 'user-agent']);
const REQUEST_METHODS = new Set<PropertyKey>(['delete', 'fetch', 'get', 'head', 'patch', 'post', 'put']);

export function maskHeaderValues(text: string): string {
  if (!REQUEST_LOG.test(text)) {
    return text;
  }
  return text.replace(HEADER_LINE, (line: string, prefix: string, name: string) =>
    SAFE_HEADERS.has(name.toLowerCase()) ? line : `${prefix}***`);
}

export function maskErrorHeaders(error: ErrorText | undefined): void {
  if (error === undefined) {
    return;
  }
  for (const key of ['message', 'stack', 'value', 'snippet'] as const) {
    const text = error[key];
    if (typeof text === 'string') {
      error[key] = maskHeaderValues(text);
    }
  }
}

function rethrowMasked(error: unknown): never {
  if (error instanceof Error) {
    maskErrorHeaders(error);
    // Playwright repeats the raw call log here, and console.log(error) prints it.
    Reflect.deleteProperty(error, 'log');
  }
  throw error;
}

export function guardNetworkErrors(context: APIRequestContext): APIRequestContext {
  return new Proxy(context, {
    get(target, property) {
      const member: unknown = Reflect.get(target, property, target);
      if (typeof member !== 'function') {
        return member;
      }
      if (!REQUEST_METHODS.has(property)) {
        return member.bind(target) as unknown;
      }
      return async (...args: unknown[]) => (member.apply(target, args) as Promise<unknown>).catch(rethrowMasked);
    },
  });
}
