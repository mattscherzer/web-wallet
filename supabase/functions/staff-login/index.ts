import { createClient } from 'npm:@supabase/supabase-js@2';
import bcrypt from 'npm:bcryptjs@2.4.3';
import { admin, env, url } from '../_deno/admin.ts';
import { handleStaffLogin } from '../_shared/staffLogin.ts';
import { mintStaffSession, type StaffSessionClient } from '../_shared/staffSession.ts';

const anonKey = env('SUPABASE_ANON_KEY');

// Unknown usernames still run a bcrypt compare, so response time doesn't reveal which usernames exist.
const DUMMY_HASH = bcrypt.hashSync('000000', 10);

const sessionClient: StaffSessionClient = {
  generateLink: async ({ email }) => {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    return { data: data?.properties ? { properties: { email_otp: data.properties.email_otp } } : null, error };
  },
  verifyOtp: async ({ email, token }) => {
    const fresh = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await fresh.auth.verifyOtp({ email, token, type: 'email' });
    return { data: { session: data.session as unknown as Record<string, unknown> | null }, error };
  },
  getUserEmail: async (userId) => {
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data.user?.email) throw new Error('unknown staff login');
    return data.user.email;
  },
};

Deno.serve((req) =>
  handleStaffLogin(req, {
    async beginAttempt(username) {
      const { data, error } = await admin.rpc('staff_begin_attempt', { p_username: username });
      if (error) throw new Error(error.message);
      const row = Array.isArray(data) ? data[0] : data;
      return {
        userId: row?.user_id ?? null,
        pinHash: row?.pin_hash ?? null,
        disabled: row?.disabled === true,
        locked: row?.locked === true,
        retryAfter: Number(row?.retry_after ?? 0),
      };
    },
    async verifyPin(pin, hash) {
      const ok = await bcrypt.compare(pin, hash ?? DUMMY_HASH);
      return ok && hash !== null;
    },
    async resetAttempts(username) {
      const { error } = await admin.rpc('staff_reset_attempts', { p_username: username });
      if (error) throw new Error(error.message);
    },
    mintSession: (userId) => mintStaffSession(sessionClient, userId),
  }),
);
