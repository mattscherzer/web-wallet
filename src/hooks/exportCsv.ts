import type { Transaction } from '../domain/transaction';
import { downloadTextFile } from '../platform/download';

export async function exportCsv(
  what: string,
  load: () => Promise<Transaction[]>,
  build: (entries: Transaction[]) => { filename: string; csv: string },
) {
  let file;
  try {
    file = build(await load());
  } catch (error) {
    console.error(`Failed to fetch transactions for ${what}:`, error);
    throw error;
  }
  downloadTextFile(file.filename, file.csv, 'text/csv;charset=utf-8;');
}
