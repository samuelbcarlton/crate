type BodyResult = { ok: true; body: unknown } | { ok: false; status: 400 | 408 | 413 };

export async function readWaltBody(request: Request, timeoutMs = 2000): Promise<BodyResult> {
  const maxBytes = 15000;
  const declared = request.headers.get('content-length');
  if (declared !== null) {
    if (!/^\d+$/.test(declared)) return { ok: false, status: 400 };
    if (Number(declared) > maxBytes) return { ok: false, status: 413 };
  }
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<symbol>((resolve) => {
    timer = setTimeout(() => resolve(Symbol()), timeoutMs);
  });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let body = '';
  let complete = false;
  try {
    for (;;) {
      const next = await Promise.race([reader.read(), deadline]);
      if (typeof next === 'symbol') return { ok: false, status: 408 };
      if (next.done) {
        complete = true;
        return { ok: true, body: JSON.parse(body + decoder.decode()) as unknown };
      }
      length += next.value.byteLength;
      if (length > maxBytes) return { ok: false, status: 413 };
      body += decoder.decode(next.value, { stream: true });
    }
  } catch {
    return { ok: false, status: 400 };
  } finally {
    clearTimeout(timer);
    if (!complete) void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
