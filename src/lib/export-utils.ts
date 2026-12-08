import { downloadWorkbook, parseSpreadsheetFile } from './spreadsheet';

export function exportToExcel(data: any[], filename: string) {
  if (!data || data.length === 0) return;
  const maxLengths = Object.keys(data[0]).map((key) =>
    Math.max(key.length, ...data.map((row) => String(row[key] ?? '').length))
  );
  const columns = maxLengths.map((len) => ({ width: Math.min(Math.max(len + 2, 10), 50) }));
  void downloadWorkbook({ name: 'Data', objects: data, columns }, filename);
}

export function parseExcel(file: File): Promise<any[]> {
  return parseSpreadsheetFile(file);
}
