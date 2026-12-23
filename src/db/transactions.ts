import { supabase } from './supabase';
import { isRemoveReason, type AuditEntry, type Transaction } from '../domain/transaction';

type HistoryRow = Omit<Partial<AuditEntry>, 'wallet_id' | 'transaction_id' | 'action'> &
  Pick<AuditEntry, 'wallet_id' | 'transaction_id' | 'action'>;

const NOT_REMOVED = { deleted: false, removed_reason: null, removed_note: null, removed_by: null, removed_at: null };

async function recordHistory(
  row: HistoryRow,
  undo: () => PromiseLike<{ error: unknown }>,
  undoFailed: string,
  failed: string,
): Promise<void> {
  const { error: logError } = await supabase
    .from('audit_log')
    .insert({ timestamp: new Date().toISOString(), ...row, actor: row.actor ?? null });
  if (!logError) return;
  const { error: undoError } = await undo();
  if (undoError) console.error(undoFailed, undoError);
  throw new Error(`${failed}: ${logError.message}`);
}

const updateEntry = (walletId: string, id: string, changes: Partial<Transaction>) =>
  supabase.from('transactions').update(changes).eq('id', id).eq('wallet_id', walletId);

async function expectChanged(
  update: ReturnType<typeof updateEntry>,
  { wasRemoved, failed, missing }: { wasRemoved: boolean; failed: string; missing: string },
): Promise<void> {
  const { data, error } = await update.eq('deleted', wasRemoved).select('id');
  if (error) throw new Error(`${failed}: ${error.message}`);
  if (!data || data.length === 0) throw new Error(missing);
}

export async function createTransaction(
  data: Omit<Transaction, 'id' | 'created_at' | 'updated_at' | 'deleted'>,
  actor?: string,
): Promise<string> {
  const failed = 'Failed to create transaction';
  const { data: inserted, error } = await supabase
    .from('transactions')
    .insert({
      wallet_id: data.wallet_id,
      type: data.type,
      amount: data.amount,
      date: data.date,
      account_id: data.account_id,
      from_account_id: data.from_account_id || null,
      category: data.category,
      notes: data.notes,
      reason: data.reason || null,
    })
    .select('id')
    .single();

  if (error) throw new Error(`${failed}: ${error.message}`);

  const id = inserted.id;
  await recordHistory(
    { wallet_id: data.wallet_id, transaction_id: id, action: 'create', actor, new_data: { ...data, id } },
    () => supabase.from('transactions').delete().eq('id', id).eq('wallet_id', data.wallet_id),
    'Could not remove entry after a history failure',
    failed,
  );
  return id;
}

export async function updateTransaction(
  id: string,
  updates: Partial<Omit<Transaction, 'id' | 'created_at' | 'deleted'>>,
  meta: { walletId?: string; reason?: string; note?: string; actor?: string } = {},
): Promise<void> {
  let lookup = supabase.from('transactions').select('*').eq('id', id);
  if (meta.walletId) lookup = lookup.eq('wallet_id', meta.walletId);
  const { data: previous, error: fetchError } = await lookup.single();

  if (fetchError || !previous) throw new Error('Transaction not found');

  const failed = 'Failed to update transaction';
  const now = new Date().toISOString();
  const updateData = { ...updates, updated_at: now };
  await expectChanged(updateEntry(previous.wallet_id, id, updateData), {
    wasRemoved: false,
    failed,
    missing: 'Entry not found or removed',
  });

  const original = Object.fromEntries(Object.entries(previous).filter(([key]) => key in updateData));
  await recordHistory(
    {
      wallet_id: previous.wallet_id,
      transaction_id: id,
      action: 'update',
      timestamp: now,
      previous_data: previous,
      new_data: { ...previous, ...updateData },
      reason: meta.reason ?? null,
      note: meta.note?.trim() || null,
      actor: meta.actor,
    },
    () => updateEntry(previous.wallet_id, id, original),
    'Could not undo edit after a history failure',
    failed,
  );
}

export async function removeTransaction(
  id: string,
  { walletId, reason, note, actor }: { walletId: string; reason: string; note?: string; actor?: string },
): Promise<void> {
  if (!isRemoveReason(reason)) throw new Error('A reason is required');

  const failed = 'Failed to remove transaction';
  const now = new Date().toISOString();
  const trimmedNote = note?.trim() || null;
  const removal = {
    deleted: true,
    removed_reason: reason,
    removed_note: trimmedNote,
    removed_by: actor ?? null,
    removed_at: now,
  };
  await expectChanged(updateEntry(walletId, id, removal), {
    wasRemoved: false,
    failed,
    missing: 'Entry not found or already removed',
  });

  await recordHistory(
    { wallet_id: walletId, transaction_id: id, action: 'remove', timestamp: now, reason, note: trimmedNote, actor },
    () => updateEntry(walletId, id, NOT_REMOVED),
    'Could not undo removal after a history failure',
    failed,
  );
}

export async function restoreTransaction(
  id: string,
  { walletId, actor }: { walletId: string; actor?: string },
): Promise<void> {
  const failed = 'Failed to restore transaction';
  const missing = 'Entry not found or not removed';
  const { data: removed, error: lookupError } = await supabase
    .from('transactions')
    .select('removed_reason, removed_note, removed_by, removed_at')
    .eq('id', id)
    .eq('wallet_id', walletId)
    .eq('deleted', true)
    .single();

  if (lookupError) throw new Error(`${failed}: ${lookupError.message}`);
  if (!removed) throw new Error(missing);

  await expectChanged(updateEntry(walletId, id, NOT_REMOVED), { wasRemoved: true, failed, missing });

  await recordHistory(
    { wallet_id: walletId, transaction_id: id, action: 'restore', actor },
    () => updateEntry(walletId, id, { deleted: true, ...removed }),
    'Could not undo restore after a history failure',
    failed,
  );
}
