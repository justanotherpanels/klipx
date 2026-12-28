interface SecurityLogFields {
  requestId?: string;
  route?: string;
  actorId?: number;
  status?: number;
  reason?: string;
  factor?: 'password' | 'totp' | 'recovery';
}

function safeFields(fields: SecurityLogFields): SecurityLogFields {
  const safe: SecurityLogFields = {};
  if (fields.requestId && /^[a-zA-Z0-9-]{8,80}$/.test(fields.requestId)) {
    safe.requestId = fields.requestId;
  }
  if (fields.route) safe.route = fields.route.split('?')[0].slice(0, 120);
  if (Number.isSafeInteger(fields.actorId) && (fields.actorId ?? 0) > 0) safe.actorId = fields.actorId;
  if (Number.isInteger(fields.status) && fields.status! >= 100 && fields.status! <= 599) {
    safe.status = fields.status;
  }
  if (fields.reason && /^[a-z0-9_-]{1,64}$/i.test(fields.reason)) safe.reason = fields.reason;
  if (fields.factor) safe.factor = fields.factor;
  return safe;
}

/** Emits an allowlisted JSON security event; never pass credentials or raw request data. */
export function logSecurityEvent(event: string, fields: SecurityLogFields = {}): void {
  const record = {
    timestamp: new Date().toISOString(),
    level: 'security',
    event: event.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80),
    ...safeFields(fields),
  };
  console.info(JSON.stringify(record));
}

/** Logs only an error class/code, never raw messages that may contain PII or secrets. */
export function logAppError(event: string, error: unknown, requestId?: string): void {
  const value: { name?: unknown; code?: unknown } =
    error && typeof error === 'object' ? error as { name?: unknown; code?: unknown } : {};
  const record: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level: 'error',
    event: event.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80),
  };
  if (requestId && /^[a-zA-Z0-9-]{8,80}$/.test(requestId)) record.requestId = requestId;
  if (typeof value.name === 'string') record.errorType = value.name.slice(0, 80);
  if (typeof value.code === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(value.code)) {
    record.errorCode = value.code;
  }
  console.error(JSON.stringify(record));
}
