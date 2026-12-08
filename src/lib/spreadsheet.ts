import readXlsxFile from 'read-excel-file/browser';
import writeXlsxFile from 'write-excel-file/browser';
import Papa from 'papaparse';

export interface SpreadsheetColumn {
  width?: number;
}

export interface SpreadsheetSheetInput {
  name: string;
  objects?: Record<string, any>[];
  aoa?: any[][];
  columns?: SpreadsheetColumn[];
  headerBold?: boolean;
}

function isZipHeader(bytes: Uint8Array): boolean {
  return bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
}

function isLegacyOleXls(bytes: Uint8Array): boolean {
  return bytes.length >= 8 &&
    bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 && bytes[5] === 0xb1 && bytes[6] === 0x1a && bytes[7] === 0xe1;
}

function normalizeCellValue(val: any): any {
  if (val === undefined || val === null) return val;
  if (val instanceof Date) {
    return val.toISOString().split('T')[0];
  }
  return val;
}

function aoaToObjects(aoa: any[][]): Record<string, any>[] {
  if (!Array.isArray(aoa) || aoa.length === 0) return [];
  const rawHeaders = aoa[0] || [];
  const headers = rawHeaders.map((h, i) => {
    const label = h === undefined || h === null ? '' : String(h).trim();
    return label || `__EMPTY${i === 0 ? '' : `_${i}`}`;
  });

  const rows: Record<string, any>[] = [];
  for (let r = 1; r < aoa.length; r++) {
    const rawRow = aoa[r] || [];
    const hasValue = rawRow.some((c) => c !== undefined && c !== null && String(c).trim() !== '');
    if (!hasValue) continue;
    const obj: Record<string, any> = {};
    for (let c = 0; c < headers.length; c++) {
      const cell = normalizeCellValue(rawRow[c]);
      if (cell !== undefined && cell !== null && cell !== '') {
        obj[headers[c]] = cell;
      }
    }
    rows.push(obj);
  }
  return rows;
}

function toWriteCell(val: any, bold = false): any {
  const base = bold ? { fontWeight: 'bold' as const } : {};
  if (val === undefined || val === null || val === '') {
    return { value: '', type: String, ...base };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { value: '', type: String, ...base };
    return { value: val, type: Number, ...base };
  }
  if (typeof val === 'boolean') {
    return { value: val, type: Boolean, ...base };
  }
  if (val instanceof Date) {
    return { value: val, type: Date, format: 'yyyy-mm-dd', ...base };
  }
  return { value: String(val), type: String, ...base };
}

function objectsToWriteRows(objects: Record<string, any>[]): { rows: any[][]; headers: string[] } {
  if (!Array.isArray(objects) || objects.length === 0) {
    return { rows: [[{ value: '', type: String }]], headers: [] };
  }
  const headers: string[] = [];
  const seen = new Set<string>();
  for (const row of objects) {
    for (const key of Object.keys(row || {})) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  const headerRow = headers.map((h) => ({ value: h, type: String, fontWeight: 'bold' as const }));
  const bodyRows = objects.map((obj) => headers.map((h) => toWriteCell(obj?.[h])));
  return { rows: [headerRow, ...bodyRows], headers };
}

function aoaToWriteRows(aoa: any[][], headerBold = false): any[][] {
  if (!Array.isArray(aoa) || aoa.length === 0) return [[{ value: '', type: String }]];
  return aoa.map((row, idx) =>
    (Array.isArray(row) ? row : []).map((cell) => toWriteCell(cell, headerBold && idx === 0))
  );
}

/**
 * Download one or more sheets as an `.xlsx` file using `write-excel-file`.
 */
export async function downloadWorkbook(
  sheetsInput: SpreadsheetSheetInput | SpreadsheetSheetInput[],
  filename: string
): Promise<void> {
  const list = Array.isArray(sheetsInput) ? sheetsInput : [sheetsInput];
  const specs = list.map((sheet) => {
    const data = sheet.objects !== undefined
      ? objectsToWriteRows(sheet.objects).rows
      : aoaToWriteRows(sheet.aoa || [], Boolean(sheet.headerBold));
    const spec: any = { sheet: sheet.name || 'Sheet1', data };
    if (Array.isArray(sheet.columns) && sheet.columns.length > 0) {
      spec.columns = sheet.columns;
    }
    return spec;
  });

  const outName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  if (specs.length === 1) {
    const only = specs[0];
    await writeXlsxFile(only.data, {
      sheet: only.sheet,
      columns: only.columns,
    }).toFile(outName);
    return;
  }
  await writeXlsxFile(specs).toFile(outName);
}

/**
 * Parse an uploaded `.xlsx` or `.csv` File into row objects keyed by first-row headers.
 */
export async function parseSpreadsheetFile(file: File): Promise<Record<string, any>[]> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  if (isLegacyOleXls(bytes)) {
    throw new Error('Legacy binary .xls files are not supported. Please save as .xlsx or .csv.');
  }

  if (file.name.toLowerCase().endsWith('.csv') || !isZipHeader(bytes)) {
    const csvText = new TextDecoder('utf-8').decode(bytes);
    const parsed = Papa.parse<string[]>(csvText, { skipEmptyLines: 'greedy' });
    return aoaToObjects(Array.isArray(parsed.data) ? parsed.data : []);
  }

  const sheets = await readXlsxFile(file);
  const firstSheet = sheets[0]?.data || [];
  return aoaToObjects(firstSheet);
}
