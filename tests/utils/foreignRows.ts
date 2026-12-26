interface OwnedRow {
  id: string
  user_id: string
}

function tokenSubject(authToken: string | null): string | null {
  try {
    const payload = JSON.parse(Buffer.from(authToken?.split('.')[1] ?? '', 'base64url').toString('utf8')) as { sub?: unknown };
    return typeof payload.sub === 'string' ? payload.sub : null;
  }
  catch {
    return null;
  }
}

export function withholdForeignRows<TRow extends OwnedRow>(rows: TRow[], authToken: string | null) {
  const ownerId = tokenSubject(authToken);
  return rows.map(row => (ownerId !== null && row.user_id === ownerId
    ? row
    : { id: row.id, withheld: 'row of another user' }));
}
