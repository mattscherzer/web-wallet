-- Reads that stay fast as a wallet grows. Nobody can see more or less than before.
--
-- * The read policy on transactions asked can() once per row; it now asks once per wallet.
-- * entry_totals adds up entries in the database, so a balance no longer downloads every entry.
--   security_invoker: the view obeys the reader's own row level security.
--
-- Apply BEFORE deploying the app version that reads entry_totals. Safe to run twice.
--
-- ROLLBACK (after rolling the app back): DROP VIEW entry_totals; then re-create the policy
-- "members read transactions" on transactions with USING (can(wallet_id, 'view')).

DROP POLICY IF EXISTS "members read transactions" ON transactions;
CREATE POLICY "members read transactions" ON transactions FOR SELECT TO authenticated
  USING (wallet_id IN (SELECT w.id FROM wallets w WHERE can(w.id, 'view')));

CREATE OR REPLACE VIEW entry_totals WITH (security_invoker = true) AS
  SELECT wallet_id, type, account_id, from_account_id, sum(amount) AS amount
  FROM transactions
  WHERE NOT deleted
  GROUP BY wallet_id, type, account_id, from_account_id;

REVOKE ALL ON entry_totals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON entry_totals TO authenticated;
