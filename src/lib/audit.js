import { db } from "@/lib/db";


export async function logAudit({ action, entity, entity_id, summary, metadata }) {
  try {
    const user = await db.auth.me();
    await db.entities.AuditLog.create({
      action,
      entity,
      entity_id: entity_id || "",
      summary: summary || "",
      actor_email: user?.email || "",
      actor_name: user?.full_name || user?.email || "",
      metadata: metadata || {},
    });
  } catch {
    // Audit logging must never block the business action it records.
  }
}

export async function pushNotification({ title, message, type = "System", severity = "Info", link }) {
  try {
    await db.entities.Notification.create({ title, message, type, severity, link: link || "", read_by: [] });
  } catch {
    // Notifications are advisory; a failure must not roll back the action.
  }
}