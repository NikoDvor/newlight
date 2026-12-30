// Month calendar grid for booking pages (Dec 30 2026, Niko). Pure; tested in src/test/monthGrid.test.ts.
export interface GridCell { key: string; day: number; inMonth: boolean }
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Whole weeks (Sunday first) covering the month of `year`/`month` (0-based). */
export function monthGrid(year: number, month: number): GridCell[][] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const last = new Date(year, month + 1, 0);
  const weeks: GridCell[][] = [];
  const d = new Date(start);
  while (d <= last || d.getDay() !== 0) {
    if (d.getDay() === 0) weeks.push([]);
    weeks[weeks.length - 1].push({ key: ymd(d), day: d.getDate(), inMonth: d.getMonth() === month });
    d.setDate(d.getDate() + 1);
  }
  return weeks;
}
