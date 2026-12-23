interface FunctionError {
  status: number;
  error?: string;
  retryAfter?: number;
}

/** What an edge function sent back with a non-2xx answer (supabase-js hides it behind a generic error). */
export async function readFunctionError(error: unknown): Promise<FunctionError | null> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response)) return null;
  try {
    return { ...(await response.clone().json()), status: response.status };
  } catch {
    // Body is not JSON.
    return null;
  }
}

export async function functionErrorMessage(error: unknown, fallback: string): Promise<string> {
  const answer = await readFunctionError(error);
  if (answer?.error !== 'locked') return answer?.error || fallback;
  const minutes = Math.max(1, Math.ceil((answer.retryAfter ?? 60) / 60));
  return `Too many wrong tries. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}
