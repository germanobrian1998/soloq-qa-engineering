#!/usr/bin/env bun
/**
 * Replaces the emails of the test users with `***` in every text file of a results directory, in place.
 * The report scrub covers attachments only, and an email also reaches step titles and error messages.
 * The values come from the `*_EMAIL` variables. It fails when none is set, so nothing unmasked is uploaded.
 *
 * Usage: bun scripts/ci/mask-test-emails.ts --results allure-results
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MASK = '***';

export function emailsFrom(variables: Record<string, string | undefined>): string[] {
  const values = Object.entries(variables)
    .filter(([name, value]) => name.endsWith('_EMAIL') && value?.includes('@'))
    .map(([, value]) => value!.trim());
  return [...new Set(values)].sort((a, b) => b.length - a.length);
}

export function maskEmails(text: string, emails: string[]): string {
  return emails
    .flatMap(email => [email, encodeURIComponent(email)])
    .map(email => email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .reduce((out, pattern) => out.replace(new RegExp(pattern, 'gi'), MASK), text);
}

export function maskDirectory(dir: string, emails: string[]): number {
  if (emails.length === 0) {
    throw new Error('No *_EMAIL variable is set, so the test emails cannot be masked');
  }
  let changed = 0;
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) { continue; }
    const path = join(entry.parentPath, entry.name);
    const bytes = readFileSync(path);
    if (bytes.includes(0)) { continue; }
    const text = bytes.toString('utf8');
    const masked = maskEmails(text, emails);
    if (masked !== text) {
      writeFileSync(path, masked);
      changed++;
    }
  }
  return changed;
}

if (import.meta.main) {
  const flag = process.argv.indexOf('--results');
  const dir = flag === -1 ? undefined : process.argv[flag + 1];
  if (!dir) { throw new Error('--results <dir> is required'); }
  if (existsSync(dir)) {
    console.log(`[mask-emails] ${maskDirectory(dir, emailsFrom(process.env))} files changed`);
  }
  else {
    console.log(`[mask-emails] no results directory at ${dir}: nothing to mask`);
  }
}
