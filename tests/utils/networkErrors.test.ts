import type { AddressInfo, Server } from 'node:net';

import { createServer } from 'node:net';
import { request } from '@playwright/test';
import { guardNetworkErrors, maskErrorHeaders, maskHeaderValues } from '@utils/networkErrors';

import { afterAll, describe, expect, test } from 'bun:test';

const SECRET = 'fake-credential-value';
const headers = { 'Authorization': `Bearer ${SECRET}`, 'apikey': SECRET, 'Cookie': `sid=${SECRET}`, 'X-Custom': SECRET };
const servers: Server[] = [];

async function listen(server: Server): Promise<string> {
  servers.push(server);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`;
}

async function failure(url: string, timeout?: number): Promise<Error> {
  const context = await request.newContext();
  try {
    await guardNetworkErrors(context).post(url, { headers, timeout, data: { a: 1 } });
  }
  catch (error) {
    return error as Error;
  }
  finally {
    await context.dispose();
  }
  throw new Error('The request was expected to fail');
}

afterAll(() => {
  servers.forEach(server => server.close());
});

describe('guardNetworkErrors', () => {
  const cases: [string, RegExp, () => Promise<Error>][] = [
    ['refused connection', /ECONNREFUSED/, async () => failure('http://127.0.0.1:1/x')],
    ['timeout', /Timeout 200ms exceeded/, async () => failure(await listen(createServer(() => {})), 200)],
    ['reset', /ECONNRESET|socket hang up/, async () =>
      failure(await listen(createServer((socket) => {
        socket.on('error', () => {});
        socket.on('data', () => socket.destroy());
      })))],
  ];

  for (const [name, cause, run] of cases) {
    test(`keeps the cause and drops every credential on a ${name}`, async () => {
      const error = await run();
      expect(error.message).toMatch(cause);
      expect(error.message).toContain('Authorization: ***');
      expect(error.message).toContain('content-type: application/json');
      expect(`${error.message}${error.stack}${Bun.inspect(error)}`).not.toContain(SECRET);
    });
  }

  test('returns the response untouched when the request succeeds', async () => {
    const url = await listen(createServer((socket) => {
      socket.on('error', () => {});
      socket.on('data', () => socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok'));
    }));
    const context = await request.newContext();
    const response = await guardNetworkErrors(context).get(url, { headers });
    expect(response.status()).toBe(200);
    expect(await response.text()).toBe('ok');
    await context.dispose();
  });
});

describe('maskHeaderValues', () => {
  test('leaves a locator call log as it is', () => {
    const text = 'Timeout\nCall log:\n  - waiting for locator(\'#a\')\n  - status: hidden';
    expect(maskHeaderValues(text)).toBe(text);
  });

  test('masks response headers too', () => {
    expect(maskHeaderValues(`  - ← 302 Found\n    - set-cookie: sid=${SECRET}`)).not.toContain(SECRET);
  });
});

test('maskErrorHeaders masks a reported error in place', () => {
  const error = { message: `→ GET http://x\n    - Authorization: Bearer ${SECRET}`, stack: `→ GET http://x\n  - apikey: ${SECRET}` };
  maskErrorHeaders(error);
  expect(JSON.stringify(error)).not.toContain(SECRET);
  maskErrorHeaders(undefined);
});
