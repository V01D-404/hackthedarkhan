// Org ops work package (migration 0029_org_ops).
// No new tables: the task board extends `os_checklist` and sponsor-logo review extends `os_logos`.
// Both column sets are declared on those tables in './os-schema' (osChecklist, osLogos) so existing rows,
// RLS and grants carry over unchanged.
export {};
