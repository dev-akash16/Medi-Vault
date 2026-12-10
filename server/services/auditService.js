import AuditLog from '../models/AuditLog.js';
import { syncAuditLogDoc } from './cloudSqlService.js';

export const logAudit = async ({
  actor,
  actorName = '',
  actorRole = 'patient',
  action,
  targetType,
  targetId = '',
  patient = null,
  purpose = 'Healthcare record management',
  metadata = {},
  req = null,
}) => {
  try {
    const ipAddress = req ? req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '' : '';
    const logEntry = await AuditLog.create({
      actor,
      actorName,
      actorRole,
      action,
      targetType,
      targetId: String(targetId),
      patient,
      purpose,
      metadata,
      ipAddress: String(ipAddress),
    });
    syncAuditLogDoc(logEntry).catch(() => {});
  } catch (err) {
    console.error('[AuditLog Error]', err.message);
  }
};
