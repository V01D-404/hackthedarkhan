import type { L } from '@/lib/i18n/core';
import { type Db, type Tx, schema } from './db/client';

/** Append-only audit trail. Messages are bilingual and must never contain secrets or contact details. */
export async function audit(db: Db | Tx, actorId: string | null, kind: string, message: L, entity?: string, entityId?: string) {
  await db.insert(schema.auditLogs).values({ actorId, kind, entity, entityId, messageMn: message.mn, messageEn: message.en });
}
