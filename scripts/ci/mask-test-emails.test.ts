import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, test } from 'bun:test';

import { emailsFrom, maskDirectory, maskEmails } from './mask-test-emails.ts';

const EMAIL = 'owner+qa@example.com';
const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach(dir => rmSync(dir, { recursive: true, force: true }));
});

describe('mask-test-emails', () => {
  test('reads only the variables that hold an email, once each', () => {
    expect(emailsFrom({ STAGING_USER_EMAIL: EMAIL, STAGING_USER_B_EMAIL: ` ${EMAIL} `, LOCAL_USER_EMAIL: '', OTHER: 'x@example.com' }))
      .toEqual([EMAIL]);
  });

  test('masks the plain, upper case and URL-encoded forms and keeps other emails', () => {
    expect(maskEmails(`${EMAIL} ${EMAIL.toUpperCase()} ?e=owner%2Bqa%40example.com client@example.com`, [EMAIL]))
      .toBe('*** *** ?e=*** client@example.com');
  });

  test('masks results and attachments at any depth and leaves binary files as they are', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mask-emails-'));
    dirs.push(dir);
    mkdirSync(join(dir, 'nested'));
    writeFileSync(join(dir, 'a-result.json'), JSON.stringify({ name: `login({ email: "${EMAIL}" })` }));
    writeFileSync(join(dir, 'nested', 'b-attachment.txt'), EMAIL);
    const binary = Buffer.from(`\0${EMAIL}`);
    writeFileSync(join(dir, 'c-attachment.webm'), binary);

    expect(maskDirectory(dir, [EMAIL])).toBe(2);
    expect(JSON.parse(readFileSync(join(dir, 'a-result.json'), 'utf8'))).toEqual({ name: 'login({ email: "***" })' });
    expect(readFileSync(join(dir, 'nested', 'b-attachment.txt'), 'utf8')).toBe('***');
    expect(readFileSync(join(dir, 'c-attachment.webm'))).toEqual(binary);
  });

  test('fails when no email is known, so the upload does not run', () => {
    expect(() => maskDirectory('.', [])).toThrow('No *_EMAIL variable is set');
  });
});
