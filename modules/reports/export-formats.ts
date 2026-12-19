import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface ExportColumn {
  key: string;
  header: string;
  width?: number;
}

function escapeCsvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const str = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsvBuffer(
  columns: ReadonlyArray<ExportColumn>,
  rows: ReadonlyArray<Record<string, unknown>>,
  totalsRow?: Record<string, unknown> | null
): Buffer {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(",")
  );
  if (totalsRow) {
    dataLines.push(
      columns.map((c) => escapeCsvCell(totalsRow[c.key])).join(",")
    );
  }
  return Buffer.from([headerLine, ...dataLines].join("\r\n"), "utf8");
}

export async function toXlsxBuffer(
  sheetName: string,
  title: string,
  columns: ReadonlyArray<ExportColumn>,
  rows: ReadonlyArray<Record<string, unknown>>,
  totalsRow?: Record<string, unknown> | null
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));

  sheet.addRow([title]);
  sheet.getRow(1).font = { bold: true, size: 13 };
  sheet.addRow([]);

  const headerRow = sheet.addRow(columns.map((c) => c.header));
  headerRow.font = { bold: true };

  for (const row of rows) {
    sheet.addRow(columns.map((c) => row[c.key] ?? ""));
  }

  if (totalsRow) {
    const totalExcelRow = sheet.addRow(
      columns.map((c) => totalsRow[c.key] ?? "")
    );
    totalExcelRow.font = { bold: true };
    totalExcelRow.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFB45309" } },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFEF3C7" },
      };
    });
  }

  columns.forEach((col, i) => {
    sheet.getColumn(i + 1).width = col.width ?? 20;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function toPdfBuffer(
  title: string,
  subtitle: string,
  columns: ReadonlyArray<ExportColumn>,
  rows: ReadonlyArray<Record<string, unknown>>,
  totalsRow?: Record<string, unknown> | null
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageSize: [number, number] = [792, 612]; // Landscape Letter
  const margin = 32;
  const usableWidth = pageSize[0] - margin * 2;
  const colWidth = usableWidth / Math.max(1, columns.length);

  let page = pdfDoc.addPage(pageSize);
  let y = pageSize[1] - 40;

  const drawHeader = () => {
    page.drawText(title, {
      x: margin,
      y,
      size: 13,
      font: fontBold,
      color: rgb(0.5, 0.1, 0.1),
    });
    y -= 16;
    page.drawText(subtitle, {
      x: margin,
      y,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.4, 0.38, 0.36),
    });
    y -= 20;

    columns.forEach((col, idx) => {
      page.drawText(col.header.slice(0, 22), {
        x: margin + idx * colWidth,
        y,
        size: 8,
        font: fontBold,
        color: rgb(0.15, 0.13, 0.12),
      });
    });
    y -= 12;
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageSize[0] - margin, y },
      thickness: 0.6,
      color: rgb(0.75, 0.72, 0.7),
    });
    y -= 12;
  };

  drawHeader();

  for (const row of rows) {
    if (y < 42) {
      page = pdfDoc.addPage(pageSize);
      y = pageSize[1] - 40;
      drawHeader();
    }
    columns.forEach((col, idx) => {
      const text =
        row[col.key] == null ? "" : String(row[col.key]).slice(0, 26);
      page.drawText(text, {
        x: margin + idx * colWidth,
        y,
        size: 7.5,
        font: fontRegular,
        color: rgb(0.2, 0.18, 0.17),
      });
    });
    y -= 14;
  }

  if (totalsRow) {
    if (y < 46) {
      page = pdfDoc.addPage(pageSize);
      y = pageSize[1] - 40;
      drawHeader();
    }
    page.drawLine({
      start: { x: margin, y: y + 8 },
      end: { x: pageSize[0] - margin, y: y + 8 },
      thickness: 0.8,
      color: rgb(0.55, 0.25, 0.05),
    });
    y -= 2;
    columns.forEach((col, idx) => {
      const text =
        totalsRow[col.key] == null ? "" : String(totalsRow[col.key]).slice(0, 26);
      page.drawText(text, {
        x: margin + idx * colWidth,
        y,
        size: 8,
        font: fontBold,
        color: rgb(0.15, 0.13, 0.12),
      });
    });
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
