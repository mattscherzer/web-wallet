import { supabase } from './supabase';
import { readFunctionError } from './functionError';

export interface StaffSession {
  access_token: string;
  refresh_token: string;
  user?: { id?: string };
}

type Refused =
  { ok: false; kind: 'wrong' } | { ok: false; kind: 'paused'; retryAfter: number } | { ok: false; kind: 'error' };
export type StaffLoginResult = { ok: true; session: StaffSession } | Refused;
export type StaffCheckResult = { ok: true; userId: string } | Refused;

const WRONG = 'Wrong username or PIN';

async function askStaffLogin(body: Record<string, unknown>): Promise<{ data: unknown } | Refused> {
  const { data, error } = await supabase.functions.invoke('staff-login', { body });
  if (!error) return { data };
  const answer = await readFunctionError(error);
  if (answer?.error === 'locked')
    return { ok: false, kind: 'paused', retryAfter: Math.max(1, answer.retryAfter ?? 60) };
  const wrong = answer?.status === 401 || (answer?.error ?? (error as { message?: string }).message) === WRONG;
  return { ok: false, kind: wrong ? 'wrong' : 'error' };
}

export async function requestStaffLogin(username: string, pin: string): Promise<StaffLoginResult> {
  const answer = await askStaffLogin({ username, pin });
  if (!('data' in answer)) return answer;
  const session = (answer.data as { session?: StaffSession } | null)?.session;
  if (!session?.access_token || !session.refresh_token) return { ok: false, kind: 'error' };
  return { ok: true, session };
}

export async function checkStaffPin(username: string, pin: string): Promise<StaffCheckResult> {
  const answer = await askStaffLogin({ username, pin, verifyOnly: true });
  if (!('data' in answer)) return answer;
  const userId = (answer.data as { userId?: string } | null)?.userId;
  return userId ? { ok: true, userId } : { ok: false, kind: 'error' };
}
