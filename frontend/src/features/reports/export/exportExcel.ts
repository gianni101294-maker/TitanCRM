import writeExcelFile, { type SheetData } from "write-excel-file/browser";

export interface ExcelSheet {
  name: string;
  rows: Record<string, string | number | boolean | null>[];
}

interface ExportExcelOptions {
  fileName: string;
  sheets: ExcelSheet[];
}

function sanitizeSheetName(name: string) {
  return name
    .replace(/[\\/?*[\]:]/g, " ")
    .trim()
    .slice(0, 31);
}

function sanitizeFileName(fileName: string) {
  const cleanName = fileName
    .trim()
    .replace(/[<>:"/\\|?*]/g, "-");

  return cleanName.toLowerCase().endsWith(".xlsx")
    ? cleanName
    : `${cleanName}.xlsx`;
}

function columnWidth(header: string, rows: ExcelSheet["rows"]) {
  const longest = Math.max(
    header.length,
    ...rows.map((row) => String(row[header] ?? "").length),
  );

  return { width: Math.min(Math.max(longest + 2, 12), 40) };
}

export async function exportToExcel({
  fileName,
  sheets,
}: ExportExcelOptions) {
  if (sheets.length === 0) {
    throw new Error(
      "Debe existir al menos una hoja para exportar.",
    );
  }

  await writeExcelFile(
    sheets.map((sheet, index) => {
      const headers = Object.keys(sheet.rows[0] ?? {});
      const data: SheetData = headers.length
        ? [
            headers.map((value) => ({
              value,
              fontWeight: "bold" as const,
              backgroundColor: "#ffaa1f",
            })),
            ...sheet.rows.map((row) => headers.map((header) => row[header] ?? null)),
          ]
        : [["Sin datos disponibles"]];

      return {
        sheet: sanitizeSheetName(sheet.name) || `Hoja ${index + 1}`,
        data,
        columns: headers.map((header) => columnWidth(header, sheet.rows)),
        stickyRowsCount: headers.length ? 1 : 0,
      };
    }),
  ).toFile(sanitizeFileName(fileName));
}
