export const MAX_WALLET_NAME = 60;

export interface Wallet {
  id: string;
  name: string;
  currency: 'EUR';
  created_at: string;
}

export class WalletNameError extends Error {}

export function validateWalletName(raw: string): string {
  const name = raw.trim();
  if (!name) throw new WalletNameError('Enter a wallet name');
  if (name.length > MAX_WALLET_NAME) {
    throw new WalletNameError(`That name is too long (max ${MAX_WALLET_NAME} characters)`);
  }
  return name;
}

export function pickCurrentWallet(wallets: Wallet[], storedId: string | null): Wallet | null {
  return wallets.find((w) => w.id === storedId) ?? wallets[0] ?? null;
}

export function walletInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map((w) => w[0].toUpperCase()).join('') || '?';
}
