import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(join(process.cwd(), 'supabase', file), 'utf8');
const MIGRATIONS = [
  'migrations/20260101000000_initial_schema.sql',
  'migrations/20261006120000_wallets.sql',
  'migrations/20261007000000_soft_remove.sql',
];
const AUTH_MIGRATION = 'migrations/20261008000000_auth_rls.sql';
const FAST_READS_MIGRATION = 'migrations/20261222000000_fast_reads.sql';
const DEFAULT_WALLET = '00000000-0000-0000-0000-000000000001';

const W1 = '10000000-0000-0000-0000-000000000001';
const W2 = '10000000-0000-0000-0000-000000000002';
const OWNER_A = 'a0000000-0000-0000-0000-00000000000a';
const STAFF_A1 = 'a1000000-0000-0000-0000-0000000000a1';
const STAFF_A2 = 'a2000000-0000-0000-0000-0000000000a2';
const OWNER_B = 'b0000000-0000-0000-0000-00000000000b';
const STAFF_B = 'b1000000-0000-0000-0000-0000000000b1';
const E1 = 'e0000000-0000-0000-0000-000000000001';
const E2 = 'e0000000-0000-0000-0000-000000000002';
const E3 = 'e0000000-0000-0000-0000-000000000003';

const AUTH_STUB = `
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, raw_user_meta_data jsonb, created_at timestamptz NOT NULL DEFAULT now());
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  -- Like Supabase: everything created in schema public is handed to both roles; the migration must take back what clients must not have.
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
`;

const member = (user: string, wallet: string, role: 'owner' | 'staff') =>
  `INSERT INTO wallet_members (user_id, wallet_id, role) VALUES ('${user}', '${wallet}', '${role}')`;
const newTx = (wallet: string, extraCols = '', extraVals = '') =>
  `INSERT INTO transactions (wallet_id, type, amount, date, account_id${extraCols})
   VALUES ('${wallet}', 'inflow', 5, '2026-04-01', 'bank'${extraVals})`;
const change = (id: string, set: string) => `UPDATE transactions SET ${set} WHERE id = '${id}'`;
const remove = (id: string) => change(id, `deleted = true, removed_reason = 'duplicate', removed_at = now()`);
const restore = (id: string) =>
  change(id, 'deleted = false, removed_reason = NULL, removed_at = NULL, removed_by = NULL');
const disable = (user: string, at = 'now()') =>
  `UPDATE staff_credentials SET disabled_at = ${at} WHERE user_id = '${user}'`;

async function baseDb() {
  const db = new PGlite();
  await db.exec('CREATE PUBLICATION supabase_realtime;');
  await db.exec(AUTH_STUB);
  for (const m of MIGRATIONS) await db.exec(read(m));
  return db;
}

async function migratedDb() {
  const db = await baseDb();
  await db.exec(read(AUTH_MIGRATION));
  await db.exec(read(FAST_READS_MIGRATION));
  await db.exec(read(FAST_READS_MIGRATION));
  const user = (id: string, name: string, kind: 'owner' | 'staff') =>
    db.query(`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, $3)`, [
      id,
      kind === 'staff' ? `${id}@staff.invalid` : `${name.toLowerCase()}@x.org`,
      JSON.stringify({ display_name: name, kind }),
    ]);
  await user(OWNER_A, 'Olga', 'owner');
  await user(STAFF_A1, 'Anna', 'staff');
  await user(STAFF_A2, 'Carl', 'staff');
  await user(OWNER_B, 'Ben', 'owner');
  await user(STAFF_B, 'Bea', 'staff');
  await db.exec(`
    INSERT INTO wallets (id, name) VALUES ('${W1}', 'Wallet One'), ('${W2}', 'Wallet Two');
    ${member(OWNER_A, W1, 'owner')}; ${member(STAFF_A1, W1, 'staff')}; ${member(STAFF_A2, W1, 'staff')};
    ${member(OWNER_B, W2, 'owner')}; ${member(STAFF_B, W2, 'staff')};
    INSERT INTO staff_credentials (user_id, wallet_id, username, pin_hash) VALUES
      ('${STAFF_A1}', '${W1}', 'anna', 'hash'), ('${STAFF_A2}', '${W1}', 'carl', 'hash'), ('${STAFF_B}', '${W2}', 'bea', 'hash');
    INSERT INTO transactions (id, wallet_id, type, amount, date, account_id, created_by) VALUES
      ('${E1}', '${W1}', 'inflow', 100, '2026-03-01', 'cash', '${STAFF_A1}'),
      ('${E2}', '${W1}', 'inflow', 50, '2026-03-02', 'cash', '${STAFF_A2}'),
      ('${E3}', '${W2}', 'inflow', 7, '2026-03-03', 'cash', '${OWNER_B}');
  `);
  return db;
}

type Rows = Record<string, unknown>[];

function session(db: PGlite) {
  const run = async (user: string | null, text: string) => {
    await db.exec(
      `SET ROLE ${user ? 'authenticated' : 'anon'}; SELECT set_config('request.jwt.claim.sub', '${user ?? ''}', false);`,
    );
    try {
      return await db.query<Rows[number]>(text);
    } finally {
      await db.exec('RESET ROLE');
    }
  };
  return {
    db,
    /** Rows a person gets back; null is a visitor who is not logged in. */
    as: async (user: string | null, text: string): Promise<Rows> => (await run(user, text)).rows,
    /** Rows read past every permission. */
    stored: async (text: string): Promise<Rows> => (await db.query<Rows[number]>(text)).rows,
    /** True when the database raised an error or touched and returned nothing. */
    refused: (user: string | null, text: string) =>
      run(user, text).then(
        (res) => (res.affectedRows ?? 0) === 0 && res.rows.length === 0,
        () => true,
      ),
  };
}

function dbTest(name: string, test: (s: ReturnType<typeof session>) => Promise<void>, open = migratedDb) {
  it(name, async () => {
    const db = await open();
    await test(session(db));
    await db.close();
  });
}

const RLS = /row-level security/i;
const DENIED = /permission denied/i;
const AUTHOR = 'created_by, created_by_role, created_by_name';

describe('fast reads migration: entry_totals', () => {
  const TOTALS = `SELECT wallet_id, type, account_id, from_account_id, amount::text FROM entry_totals ORDER BY type, account_id`;

  dbTest('adds up live entries per type and accounts, and leaves removed ones out', async ({ db, as }) => {
    await db.exec(`
      INSERT INTO transactions (wallet_id, type, amount, date, account_id, from_account_id, deleted) VALUES
        ('${W1}', 'outflow', 30.25, '2026-03-04', 'cash', NULL, false),
        ('${W1}', 'transfer', 40, '2026-03-05', 'prudent_reserve', 'cash', false),
        ('${W1}', 'inflow', 999, '2026-03-06', 'cash', NULL, true);
    `);
    const row = { wallet_id: W1, account_id: 'cash', from_account_id: null };
    expect(await as(STAFF_A1, TOTALS)).toEqual([
      { ...row, type: 'inflow', amount: '150.00' },
      { ...row, type: 'outflow', amount: '30.25' },
      { ...row, type: 'transfer', account_id: 'prudent_reserve', from_account_id: 'cash', amount: '40.00' },
    ]);
  });

  dbTest('shows each person only their own wallet, and disabled staff and visitors nothing', async ({ db, as }) => {
    const wallets = async (user: string) => (await as(user, TOTALS)).map((r) => r.wallet_id);
    expect([await wallets(OWNER_A), await wallets(STAFF_A1)]).toEqual([[W1], [W1]]);
    expect([await wallets(OWNER_B), await wallets(STAFF_B)]).toEqual([[W2], [W2]]);

    await db.exec(disable(STAFF_A1));
    expect(await wallets(STAFF_A1)).toEqual([]);
    await expect(as(null, TOTALS)).rejects.toThrow(DENIED);
  });
});

describe('auth migration: wallet isolation', () => {
  dbTest(
    "T1 a member of one wallet sees only that wallet's entries and balances, and cannot write into the other",
    async ({ as, refused }) => {
      const sums = `SELECT wallet_id, sum(amount)::text AS total FROM transactions GROUP BY wallet_id`;
      expect(await as(STAFF_A1, sums)).toEqual([{ wallet_id: W1, total: '150.00' }]);
      expect(await as(OWNER_B, sums)).toEqual([{ wallet_id: W2, total: '7.00' }]);

      await expect(as(STAFF_A1, newTx(W2))).rejects.toThrow(RLS);
      const edit = `UPDATE transactions SET notes = 'x' WHERE wallet_id = '${W2}'`;
      expect(await refused(STAFF_A1, edit)).toBe(true);
      expect(await refused(OWNER_A, edit)).toBe(true);
      expect(await as(STAFF_A1, `SELECT count(*)::int AS n FROM audit_log WHERE wallet_id = '${W2}'`)).toEqual([
        { n: 0 },
      ]);
    },
  );

  dbTest('T1b nobody can move an entry to another wallet or change who made it', async ({ as, stored }) => {
    await expect(as(STAFF_A1, change(E1, `wallet_id = '${W2}'`))).rejects.toThrow(/row-level security|cannot move/i);
    await expect(as(STAFF_A1, change(E1, `created_by = '${STAFF_A2}'`))).rejects.toThrow();
    await expect(as(OWNER_A, change(E1, `created_by_name = 'Someone'`))).rejects.toThrow();
    expect(await stored(`SELECT wallet_id, created_by FROM transactions WHERE id = '${E1}'`)).toEqual([
      { wallet_id: W1, created_by: STAFF_A1 },
    ]);
  });

  dbTest(
    'T1c an owner who belongs to two wallets still cannot move an entry from one to the other',
    async ({ db, as, stored }) => {
      await db.exec(`DROP INDEX one_owner_per_wallet`);
      await db.exec(member(OWNER_B, W1, 'owner'));
      await expect(as(OWNER_B, change(E1, `wallet_id = '${W2}'`))).rejects.toThrow();
      expect(await stored(`SELECT wallet_id FROM transactions WHERE id = '${E1}'`)).toEqual([{ wallet_id: W1 }]);
    },
  );
});

describe('auth migration: authorship', () => {
  dbTest(
    'T2 every entry and audit row records who made it (role, id, name), the client cannot forge it, and it survives removing the account',
    async ({ db, as }) => {
      const anna = { created_by: STAFF_A1, created_by_role: 'staff', created_by_name: 'Anna' };
      const carl = { created_by: STAFF_A2, created_by_role: 'staff', created_by_name: 'Carl' };
      const added = `SELECT ${AUTHOR} FROM transactions WHERE wallet_id = '${W1}' AND date = '2026-04-01'`;
      await as(STAFF_A1, newTx(W1));
      expect(await as(OWNER_A, added)).toEqual([anna]);

      await expect(as(STAFF_A2, newTx(W1, ', created_by', `, '${STAFF_A1}'`))).rejects.toThrow(RLS);
      await as(STAFF_A2, newTx(W1, ', created_by_role, created_by_name', `, 'owner', 'The Boss'`));
      expect(await as(OWNER_A, `${added} AND created_by = '${STAFF_A2}'`)).toEqual([carl]);

      await as(
        STAFF_A2,
        `INSERT INTO audit_log (transaction_id, wallet_id, action, created_by_role, created_by_name) VALUES ('${E1}', '${W1}', 'update', 'owner', 'The Boss')`,
      );
      expect(await as(OWNER_A, `SELECT ${AUTHOR} FROM audit_log WHERE wallet_id = '${W1}'`)).toEqual([carl]);

      await db.exec(`DELETE FROM auth.users WHERE id = '${STAFF_A1}'`);
      expect(await as(OWNER_A, `SELECT ${AUTHOR} FROM transactions WHERE id = '${E1}'`)).toEqual([
        { ...anna, created_by: null },
      ]);
    },
  );
});

describe('auth migration: roles and the permission table', () => {
  const live = `SELECT id FROM transactions WHERE id IN ('${E1}', '${E2}') AND NOT deleted ORDER BY id`;

  dbTest(
    'T3 staff add, edit and remove their own entries; only the owner restores, creates wallets and manages staff',
    async ({ as, stored, refused }) => {
      await as(STAFF_A1, newTx(W1));
      await as(STAFF_A1, change(E2, `notes = 'edited'`));
      expect(await stored(`SELECT notes FROM transactions WHERE id = '${E2}'`)).toEqual([{ notes: 'edited' }]);
      await as(STAFF_A1, remove(E1));
      expect(await stored(live)).toEqual([{ id: E2 }]);

      expect(await refused(STAFF_A1, remove(E2))).toBe(true);
      expect(await refused(STAFF_A1, restore(E1))).toBe(true);
      await expect(as(STAFF_A1, `SELECT create_wallet('Mine')`)).rejects.toThrow();
      await expect(as(STAFF_A1, member(STAFF_A1, W2, 'staff'))).rejects.toThrow();
      expect(await stored(live)).toEqual([{ id: E2 }]);

      await as(OWNER_A, remove(E2));
      await as(OWNER_A, restore(E1));
      expect(await stored(live)).toEqual([{ id: E1 }]);
      const [{ id }] = await as(OWNER_A, `SELECT create_wallet('Owner made') AS id`);
      expect(await stored(`SELECT user_id, role FROM wallet_members WHERE wallet_id = '${id}'`)).toEqual([
        { user_id: OWNER_A, role: 'owner' },
      ]);
    },
  );

  dbTest(
    'T3b the permission table is the single source of truth: removing a row changes what the database allows',
    async ({ db, as, stored, refused }) => {
      await as(STAFF_A1, newTx(W1));
      await db.exec(`DELETE FROM role_permissions WHERE role = 'staff' AND action = 'add_entry'`);
      await expect(as(STAFF_A1, newTx(W1))).rejects.toThrow(RLS);
      await db.exec(`INSERT INTO role_permissions (role, action) VALUES ('staff', 'restore_entry')`);
      await as(STAFF_A1, remove(E1));
      await as(STAFF_A1, restore(E1));
      expect(await stored(live)).toEqual([{ id: E1 }, { id: E2 }]);
      expect(
        await as(STAFF_A1, `SELECT action FROM role_permissions WHERE role = 'owner' AND action = 'manage_staff'`),
      ).toHaveLength(1);
      expect(
        await refused(OWNER_A, `INSERT INTO role_permissions (role, action) VALUES ('staff', 'manage_staff')`),
      ).toBe(true);
    },
  );

  dbTest(
    'T3c nobody can rewrite profiles, memberships, permissions, wallets or the history through the public API',
    async ({ db, stored, refused }) => {
      for (const user of [STAFF_A1, OWNER_A]) {
        for (const sql of [
          `UPDATE profiles SET kind = 'owner' WHERE id = '${user}'`,
          `UPDATE profiles SET display_name = 'Forged' WHERE id = '${user}'`,
          `INSERT INTO wallets (name) VALUES ('Direct')`,
          member(STAFF_B, W1, 'staff'),
          `UPDATE wallet_members SET role = 'owner' WHERE user_id = '${STAFF_A1}'`,
          `DELETE FROM wallet_members WHERE user_id = '${OWNER_A}'`,
          `UPDATE role_permissions SET action = 'x'`,
          `DELETE FROM wallets WHERE id = '${W1}'`,
          `DELETE FROM audit_log`,
          `UPDATE audit_log SET action = 'create'`,
          `UPDATE wallets SET name = 'Renamed' WHERE id = '${W2}'`,
        ]) {
          expect(await refused(user, sql), `${user === OWNER_A ? 'owner' : 'staff'}: ${sql}`).toBe(true);
        }
      }
      expect(await stored(`SELECT kind FROM profiles WHERE id = '${STAFF_A1}'`)).toEqual([{ kind: 'staff' }]);
      await expect(db.exec(member(STAFF_B, W2, 'owner'))).rejects.toThrow();
      await expect(db.exec(member(OWNER_A, W2, 'staff'))).rejects.toThrow();
    },
  );

  dbTest(
    'T3d the remove/restore rules hold column by column, and the database writes who removed an entry',
    async ({ as, stored, refused }) => {
      await as(STAFF_A1, `${remove(E1).replace(' WHERE', `, removed_by = 'Someone Else' WHERE`)}`);
      expect(await refused(STAFF_A1, change(E1, `removed_at = NULL, notes = 'sneaky'`))).toBe(true);
      expect(await refused(STAFF_A1, change(E1, 'deleted = false'))).toBe(true);
      expect(await refused(STAFF_A2, change(E1, `removed_reason = 'other'`))).toBe(true);
      expect(await stored(`SELECT deleted, removed_reason, removed_by FROM transactions WHERE id = '${E1}'`)).toEqual([
        { deleted: true, removed_reason: 'duplicate', removed_by: 'Anna' },
      ]);
    },
  );

  dbTest(
    'T3e staff cannot remove an entry that has no author (made before login existed) or whose author account is gone',
    async ({ db, as, stored, refused }) => {
      const LEGACY = 'e0000000-0000-0000-0000-0000000000f1';
      await db.exec(newTx(W1, ', id', `, '${LEGACY}'`));
      expect(await refused(STAFF_A1, remove(LEGACY))).toBe(true);
      await db.exec(`DELETE FROM auth.users WHERE id = '${STAFF_A2}'`);
      expect(await refused(STAFF_A1, remove(E2))).toBe(true);
      expect(await stored(`SELECT id FROM transactions WHERE deleted`)).toEqual([]);
      await as(OWNER_A, remove(LEGACY));
    },
  );

  dbTest(
    'T4d one owner per wallet and staff in one wallet are removable limits: allowing a second owner needs no schema change',
    async ({ db, as, stored, refused }) => {
      await expect(db.exec(member(OWNER_B, W1, 'owner'))).rejects.toThrow(/unique|duplicate/i);
      await expect(db.exec(member(STAFF_A1, W2, 'staff'))).rejects.toThrow(/unique|duplicate/i);

      const limit = await stored(
        `SELECT indexname FROM pg_indexes WHERE tablename = 'wallet_members' AND indexdef ILIKE '%UNIQUE%' AND indexdef ILIKE '%owner%'`,
      );
      expect(limit).toHaveLength(1);
      await db.exec(`DROP INDEX ${limit[0].indexname}`);
      await db.exec(member(OWNER_B, W1, 'owner'));
      await as(OWNER_B, remove(E2));
      await as(OWNER_B, restore(E2));
      expect(await refused(OWNER_B, change(E3, `notes = 'x'`))).toBe(false);
    },
  );
});

describe('auth migration: logged-out visitors and secrets', () => {
  dbTest('T4 the anon key reads and writes nothing', async ({ as }) => {
    for (const table of ['transactions', 'audit_log', 'wallets', 'wallet_members', 'profiles']) {
      expect(await as(null, `SELECT count(*)::int AS n FROM ${table}`), table).toEqual([{ n: 0 }]);
    }
    await expect(as(null, `SELECT count(*) FROM role_permissions`)).rejects.toThrow();
    await expect(as(null, newTx(W1))).rejects.toThrow();
    await expect(as(null, `SELECT * FROM app_config`)).rejects.toThrow(/does not exist/i);
  });

  dbTest('T4b the permission helpers cannot be called without logging in', async ({ as }) => {
    for (const call of [`can('${W1}', 'view')`, `is_wallet_member('${W1}')`, `create_wallet('x')`]) {
      await expect(as(null, `SELECT ${call}`), call).rejects.toThrow(DENIED);
    }
  });

  dbTest('T4c nobody with the public key can read or change the staff PIN hashes', async ({ as }) => {
    for (const user of [null, STAFF_A1, OWNER_A]) {
      await expect(as(user, `SELECT pin_hash FROM staff_credentials`)).rejects.toThrow(DENIED);
      await expect(as(user, `UPDATE staff_credentials SET pin_hash = 'x'`)).rejects.toThrow(DENIED);
    }
  });

  dbTest(
    'T14c a disabled staff member loses database access immediately, even with a session that is still valid',
    async ({ db, as, refused }) => {
      const seen = `SELECT count(*)::int AS n FROM transactions`;
      expect(await as(STAFF_A1, seen)).toEqual([{ n: 2 }]);
      await db.exec(disable(STAFF_A1));
      expect(await as(STAFF_A1, seen)).toEqual([{ n: 0 }]);
      await expect(as(STAFF_A1, newTx(W1))).rejects.toThrow(RLS);
      expect(await refused(STAFF_A1, change(E2, `notes = 'x'`))).toBe(true);
      await db.exec(disable(STAFF_A1, 'NULL'));
      expect(await as(STAFF_A1, seen)).toEqual([{ n: 2 }]);
    },
  );
});

describe('auth migration: rollout of existing data', () => {
  dbTest(
    'T5 the owner (an account created before the update) becomes owner of the existing wallet, others become staff, data stays, and it can run twice',
    async ({ db, as, stored }) => {
      await db.exec(`
        INSERT INTO auth.users (id, email, created_at) VALUES
          ('${OWNER_A}', 'owner@x.org', '2026-01-01'), ('${STAFF_A1}', 'later@x.org', '2026-02-01');
        INSERT INTO transactions (type, amount, date, account_id) VALUES
          ('inflow', 100, '2026-03-01', 'cash'), ('outflow', 30, '2026-03-02', 'cash');
      `);
      const [before] = await stored(`SELECT sum(amount)::text AS t FROM transactions`);

      await db.exec(read(AUTH_MIGRATION));
      await db.exec(read(AUTH_MIGRATION));

      expect(await stored(`SELECT id, kind FROM profiles ORDER BY id`)).toEqual([
        { id: OWNER_A, kind: 'owner' },
        { id: STAFF_A1, kind: 'staff' },
      ]);
      expect(
        await stored(`SELECT user_id, role FROM wallet_members WHERE wallet_id = '${DEFAULT_WALLET}' ORDER BY user_id`),
      ).toEqual([
        { user_id: OWNER_A, role: 'owner' },
        { user_id: STAFF_A1, role: 'staff' },
      ]);
      expect(
        await as(OWNER_A, `SELECT sum(amount)::text AS t, count(created_by)::int AS authors FROM transactions`),
      ).toEqual([{ ...before, authors: 0 }]);
    },
    baseDb,
  );

  it('T6 the rollout notes require a backup before the production change, and explain the rollback', () => {
    const text = read('backfill/README.md');
    expect(text).toMatch(/pg_dump/);
    expect(text.search(/pg_dump/)).toBeLessThan(text.search(/db push/i));
    expect(text).toMatch(/owner account/i);
    expect(text).toMatch(/rollback/i);
    expect(read(AUTH_MIGRATION)).toMatch(/rollback/i);
    expect(text).toMatch(/6[- ]digit/i);
    expect(text).toMatch(/staff/i);
    expect(text).toMatch(/db:reset|db reset/i);
  });
});

describe('auth migration: staff PIN attempts (server only)', () => {
  const at = (seconds: number) => new Date(Date.UTC(2026, 5, 1, 12, 0, seconds)).toISOString();
  interface Attempt {
    locked: boolean;
    retry_after: number;
    user_id: string | null;
    disabled: boolean;
  }
  const attempts = (db: PGlite) => async (username: string, seconds: number) =>
    (await db.query<Attempt>(`SELECT * FROM staff_begin_attempt($1, $2::timestamptz)`, [username, at(seconds)]))
      .rows[0];

  dbTest(
    'T8 five tries are allowed, then the account locks with a longer wait each time, and a success resets it',
    async ({ db }) => {
      const begin = attempts(db);
      for (let i = 0; i < 5; i++) expect((await begin('anna', 0)).locked, `try ${i + 1}`).toBe(false);
      const { locked, retry_after: firstWait } = await begin('anna', 1);
      expect(locked).toBe(true);
      expect(firstWait).toBeGreaterThan(0);

      expect((await begin('anna', firstWait + 5)).locked).toBe(false);
      const again = await begin('anna', firstWait + 6);
      expect(again.locked).toBe(true);
      expect(again.retry_after).toBeGreaterThan(firstWait);

      let last = again.retry_after;
      for (let i = 0; i < 20; i++) {
        await begin('anna', 100000 + i * 10000);
        last = (await begin('anna', 100000 + i * 10000 + 1)).retry_after;
      }
      expect(last).toBeLessThanOrEqual(3600);

      expect((await begin('carl', 0)).locked).toBe(false);
      await db.query(`SELECT staff_reset_attempts('carl')`);
      for (let i = 0; i < 5; i++) expect((await begin('carl', 0)).locked).toBe(false);
    },
  );

  dbTest(
    'T7b unknown names are counted and refused exactly like real ones, names are case-folded, counting is one atomic statement, and only the server may call it',
    async ({ db, as, stored }) => {
      const begin = attempts(db);
      expect(await begin('ANNA', 0)).toMatchObject({ user_id: STAFF_A1, disabled: false });
      expect((await begin('nobody', 0)).user_id).toBeNull();
      for (let i = 0; i < 4; i++) {
        await begin('nobody', 0);
        await begin('anna', 0);
      }
      const known = await begin('Anna', 1);
      const unknown = await begin('NoBody', 1);
      expect(known.locked).toBe(true);
      expect(unknown.locked).toBe(true);
      expect(known.retry_after).toBe(unknown.retry_after);

      await db.exec(disable(STAFF_A2));
      expect((await begin('carl', 0)).disabled).toBe(true);

      const [{ def }] = await stored(
        `SELECT pg_get_functiondef('staff_begin_attempt(text, timestamptz)'::regprocedure) AS def`,
      );
      expect(def).toMatch(/ON CONFLICT[\s\S]*DO UPDATE[\s\S]*RETURNING/i);
      for (const user of [null, STAFF_A1, OWNER_A]) {
        await expect(as(user, `SELECT * FROM staff_begin_attempt('anna')`)).rejects.toThrow(DENIED);
        await expect(as(user, `SELECT staff_reset_attempts('anna')`)).rejects.toThrow(DENIED);
      }
    },
  );
});
