export const NOTIFICATION_SOURCES = [
  "approvals",
  "dashboard",
  "billing_dispatch",
  "invoice_downloads",
  "saas_billing",
] as const;
export type NotificationSource = (typeof NOTIFICATION_SOURCES)[number];

export const NOTIFICATION_TYPES = [
  "trip_expense_pending",
  "driver_advance_pending",
  "settlement_pending",
  "overdue_trip",
  "license_expiring",
  "medical_certificate_expiring",
  "insurance_expiring",
  "sct_permit_expiring",
  "dispatch_item_failed",
  "dispatch_run_failed",
  "dispatch_pending_stamp",
  "invoice_download_ready",
  "invoice_download_failed",
  "saas_charge_attention",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_SEVERITIES = ["error", "warning", "info"] as const;
export type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];

export const NOTIFICATION_READ_STATUS = ["all", "unread", "read"] as const;
export type NotificationReadStatus = (typeof NOTIFICATION_READ_STATUS)[number];

export interface UserNotification {
  id: string;
  source: NotificationSource;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  body: string | null;
  actionHref: string;
  entityType: string | null;
  entityId: string | null;
  dedupeKey: string;
  readAt: string | null;
  dismissedAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ListNotificationsFilters {
  status?: NotificationReadStatus;
  source?: NotificationSource;
  type?: NotificationType;
  severity?: NotificationSeverity;
  page?: number;
  pageSize?: number;
}

export interface PaginatedNotifications {
  items: UserNotification[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  unreadCount: number;
  syncedAt: string;
}

export interface MarkAllNotificationsReadInput {
  source?: NotificationSource;
  type?: NotificationType;
}
