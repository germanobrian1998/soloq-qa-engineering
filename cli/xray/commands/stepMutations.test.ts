import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import * as config from '../lib/config.js';
import { stepComment } from './run.js';
import { removeStep, updateStep } from './test.js';

const STEP_ID = 'step-1';
const realFetch = globalThis.fetch;
let sent: { query: string, variables: Record<string, unknown> }[] = [];
let response: Record<string, unknown> = {};
let output = '';

beforeEach(() => {
  sent = [];
  response = { updateTestStep: { warnings: [] } };
  output = '';
  spyOn(config, 'loadToken').mockReturnValue({ token: 'fake', expires_at: Number.MAX_SAFE_INTEGER });
  for (const method of ['log', 'warn', 'error'] as const) {
    spyOn(console, method).mockImplementation((...args: unknown[]) => { output += `${args.join(' ')}\n`; });
  }
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ data: response });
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
    response = { updateTestStep: { warnings: ['attachment ignored'] } };
    await updateStep({ step: STEP_ID, action: 'Open' }, []);

    expect(output).toContain('attachment ignored');
  });
});

describe('xray test remove-step', () => {
  test('should call removeTestStep with the step id only and no selection', async () => {
    response = { removeTestStep: 'ok' };
    await removeStep({ test: '16243', step: STEP_ID });

    expect(sent[0].query).toMatch(/\{\s*removeTestStep\(stepId: \$stepId\)\s*\}/);
    expect(sent[0].variables).toEqual({ stepId: STEP_ID });
    expect(output).toContain(`Step ${STEP_ID} removed`);
  });
});

describe('xray run step-comment', () => {
  test('should not select fields on the String that updateTestRunStepComment returns', async () => {
    response = { updateTestRunStepComment: 'ok' };
    await stepComment({ run: 'run-1', step: STEP_ID, comment: 'Seen' });

    expect(sent[0].query).toMatch(/updateTestRunStepComment\([^)]*\)\s*\}/);
    expect(sent[0].variables).toEqual({ testRunId: 'run-1', stepId: STEP_ID, comment: 'Seen' });
    expect(output).toContain('Step comment updated');
  });
});
