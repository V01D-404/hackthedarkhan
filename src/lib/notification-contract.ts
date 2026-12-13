export interface NotificationPage {
  ok: true;
  items: {
    id: string;
    kind: string;
    message: { mn: string; en: string };
    createdAt: string;
    readAt: string | null;
  }[];
  nextCursor: string | null;
}
