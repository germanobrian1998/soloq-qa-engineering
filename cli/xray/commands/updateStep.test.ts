import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import * as config from '../lib/config.js';
import { updateStep } from './test.js';

const STEP_ID = 'step-1';
const realFetch = globalThis.fetch;
let sent: { query: string, variables: Record<string, unknown> }[] = [];
let warnings: string[] = [];
let output = '';

beforeEach(() => {
  sent = [];
  warnings = [];
  output = '';
  spyOn(config, 'loadToken').mockReturnValue({ token: 'fake', expires_at: Number.MAX_SAFE_INTEGER });
  for (const method of ['log', 'warn', 'error'] as const) {
    spyOn(console, method).mockImplementation((...args: unknown[]) => { output += `${args.join(' ')}\n`; });
  }
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ data: { updateTestStep: { warnings } } });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  mock.restore();
});

describe('xray test update-step', () => {
  test('should select only fields that UpdateTestStepResult has', async () => {
    await updateStep({ step: STEP_ID, result: 'Done' }, []);

    const selection = sent[0].query.match(/updateTestStep\([^)]*\)\s*\{([^}]*)\}/)?.[1].trim().split(/\s+/) ?? [];
    expect(selection.length).toBeGreaterThan(0);
    for (const field of selection) {
      expect(['addedAttachments', 'removedAttachments', 'warnings']).toContain(field);
    }
  });

  test('should send only the provided fields and report the step id', async () => {
    await updateStep({ step: STEP_ID, result: 'Done' }, ['16243']);

    expect(sent[0].variables).toEqual({ stepId: STEP_ID, step: { result: 'Done' } });
    expect(output).toContain(`Step updated (ID: ${STEP_ID})`);
    expect(output).toContain('Expected: Done');
    expect(output).not.toContain('undefined');
  });

  test('should print the warnings Xray returns', async () => {
    warnings = ['attachment ignored'];
    await updateStep({ step: STEP_ID, action: 'Open' }, []);

    expect(output).toContain('attachment ignored');
  });
});
