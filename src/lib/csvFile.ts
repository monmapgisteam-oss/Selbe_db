/**
 * CSV ба ТЕКСТ ФАЙЛ ТАТАХ — жижиг, хамааралгүй туслах (2026-10-01, «хэрэглэгч: бүгдийг зас»).
 */
import { dayKey } from './format';

/** Нэг нүд — `null`/`undefined` → ХООСОН (0 БИШ — null ≠ 0) */
export function csvCell(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Толгой + мөрүүд → CSV бичвэр (CRLF — Excel-ийн хүлээдэг мөрийн төгсгөл) */
export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

/**
 * Бичвэрийг файл болгон татна (хөтөчид л ажиллана).
 */
export function downloadText(filename: string, text: string, mime: string): void {
  const body = mime.startsWith('text/csv') ? `﻿${text}` : text;
  const url = URL.createObjectURL(new Blob([body], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Файлын нэрийн огноо — `2026-10-01`, 2026-12-09 (01-17): Улаанбаатарын өдрөөр (`format.dayKey`) */
export function fileDate(d = new Date()): string {
  return dayKey(d.getTime());
}
