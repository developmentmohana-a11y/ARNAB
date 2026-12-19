import { ProjectStatus } from './types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'developmentmohana@gmail.com';

export const PROJECT_STATUSES: ProjectStatus[] = [
  'Completed',
  'Ongoing',
  'Not Started',
  'Proposed for Diversion',
  'Duplicate',
  'Invalid',
];

export const EDITABLE_REQUEST_FIELDS: { key: string; label: string }[] = [
  { key: 'name', label: 'Name of the Project / Infrastructure' },
  { key: 'sanctionedRaw', label: 'Funds Sanctioned (Rs. in Lakh / Rs.)' },
  { key: 'caseRecord', label: 'Case Record Number' },
  { key: 'status', label: 'Project Status' },
  { key: 'roadLen', label: 'Length of Road Damaged (in kms)' },
  { key: 'noBreaches', label: 'No. of Breaches' },
  { key: 'breachLen', label: 'Length of Breach (in kms)' },
  { key: 'totalLen', label: 'Total Length of Road & Breaches (in kms)' },
  { key: 'remark', label: 'Project Remark and Reason' },
];

export function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function normalizeEmail(val: string | undefined | null): string {
  return clampStr(val, 160).toLowerCase();
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

export function parseCurrencyToRupees(val: string | number | null | undefined): number {
  if (val === null || val === undefined || val === '') return 0;
  const num = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  if (isNaN(num) || num < 0) return 0;
  return num > 0 && num <= 1000 ? Math.round(num * 100000) : Math.round(num);
}

export function formatRupees(amount: number | undefined | null): string {
  const safe = Math.round(Number(amount || 0));
  return '₹ ' + safe.toLocaleString('en-IN');
}

export function formatDisplayDate(dateObj?: Date, includeTime = true): string {
  const d = dateObj || new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(d.getDate()).padStart(2, '0');
  const mon = months[d.getMonth()];
  const yyyy = d.getFullYear();
  if (!includeTime) return `${dd}-${mon}-${yyyy}`;
  const rawH = d.getHours();
  const hh = String(rawH % 12 || 12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ampm = rawH >= 12 ? 'PM' : 'AM';
  return `${dd}-${mon}-${yyyy} ${hh}:${mm} ${ampm}`;
}

export function getStatusColorClasses(status: string): string {
  switch (status) {
    case 'Completed':
      return 'text-emerald-700 bg-emerald-50';
    case 'Ongoing':
      return 'text-blue-700 bg-blue-50';
    case 'Proposed for Diversion':
      return 'text-amber-800 bg-amber-50';
    case 'Duplicate':
    case 'Invalid':
      return 'text-red-700 bg-red-50';
    default:
      return 'text-slate-700 bg-slate-100';
  }
}

export function safeCsvCell(value: string | number | boolean | null | undefined): string {
  const s = String(value ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}
