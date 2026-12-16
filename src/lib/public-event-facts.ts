// Organizer-confirmed display fallback for the V2 public site. Timetable, eligibility
// and enrollment remain controlled by their own live publication and approval checks.
import { l } from '@/lib/i18n/core';

export const PUBLIC_EVENT_FACTS = {
  date: l('2027.03.13', '13 March 2027'),
  dateNote: l('Зохион байгуулагчийн сонгосон', 'Selected by the organizers'),
  selectedDate: l('2027.03.13 · зохион байгуулагчийн сонгосон', '13 March 2027 · selected by the organizers'),
  venue: l('Дархан-Уул · 31 дүгээр сургууль', 'Darkhan-Uul · School No. 31'),
} as const;
