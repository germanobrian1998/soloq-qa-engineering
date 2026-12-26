import { withholdForeignRows } from '@utils/foreignRows';

import { describe, expect, test } from 'bun:test';

const own = { id: 'own-invoice', user_id: 'user-b', client: { email: 'own@example.com' } };
const foreign = { id: 'foreign-invoice', user_id: 'user-a', client: { email: 'foreign@example.com' } };
const withheld = (id: string) => ({ id, withheld: 'row of another user' });

function tokenWith(payload: object): string {
  return ['header', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'signature'].join('.');
}

describe('withholdForeignRows', () => {
  test('keeps the rows of the token owner and only the id of any other row', () => {
    const rows = withholdForeignRows([own, foreign], tokenWith({ sub: 'user-b' }));

    expect(rows).toEqual([own, withheld('foreign-invoice')]);
    expect(JSON.stringify(rows)).not.toContain('foreign@example.com');
  });

  const unknownOwners: [string, string | null][] = [
    ['no token', null],
    ['a token that is not a JWT', 'invalid-token'],
    ['a token without a subject', tokenWith({ role: 'anon' })],
  ];
  for (const [label, token] of unknownOwners) {
    test(`withholds every row with ${label}`, () => {
      expect(withholdForeignRows([own, foreign], token)).toEqual([withheld('own-invoice'), withheld('foreign-invoice')]);
    });
  }
});
