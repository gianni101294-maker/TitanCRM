import type { CompanySettings } from "@/features/settings/api/settings";
import { formatDate, formatMoney } from "@/utils/format";
import { loadHeaderLogo } from "./headerLogo";
import type { Quote } from "../api/quotes";

const LEFT = 14;
const RIGHT = 196;
const BOTTOM = 280;
const AMBER: [number, number, number] = [255, 170, 31];

/** Nunca incluye costos ni márgenes. */
export async function downloadQuotePdf(quote: Quote, company: CompanySettings) {
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new JsPDF({ unit: "mm", format: "a4" });
  const amount = (value: string, digits = 2) => formatMoney(value, quote.currency, digits);
  const header = await loadHeaderLogo();
  const dark = header.background === "#000000";
  const headerText = dark ? 255 : 20;

  pdf.setFont("helvetica", "normal").setFontSize(8.5);
  const contact = [
    company.company_name,
    company.tax_id && `RUC ${company.tax_id}`,
    company.address,
    [company.phone, company.email].filter(Boolean).join("  |  "),
  ]
    .filter((line): line is string => Boolean(line))
    .flatMap((line) => pdf.splitTextToSize(line, 84) as string[]);

  // Franja con el logo, como la cabecera de jfgsac.com.
  const bandHeight = Math.max(34, 21 + contact.length * 4);
  if (dark) pdf.setFillColor(0, 0, 0).rect(0, 0, 210, bandHeight, "F");
  const scale = Math.min(66 / header.width, 26 / header.height);
  const logoHeight = header.height * scale;
  pdf.addImage(header.data, "JPEG", LEFT, (bandHeight - logoHeight) / 2, header.width * scale, logoHeight);
  pdf.setFillColor(...AMBER).rect(0, bandHeight, 210, 1.4, "F");

  pdf.setFont("helvetica", "bold").setFontSize(14).setTextColor(headerText);
  pdf.text(`Cotización ${quote.number}`, RIGHT, 13, { align: "right" });
  pdf.setFont("helvetica", "normal").setFontSize(8.5);
  pdf.text(contact, RIGHT, 19, { align: "right" });

  let y = bandHeight + 10;
  pdf.setTextColor(20).setFontSize(9);
  pdf.text(
    [`Fecha: ${formatDate(quote.issue_date)}`, `Válida hasta: ${formatDate(quote.valid_until)}`],
    RIGHT,
    y,
    { align: "right" },
  );

  for (const [label, value] of [
    ["Cliente", quote.customer_name],
    ["Atención", quote.contact_name],
    ["Referencia", quote.title],
  ]) {
    const lines = pdf.splitTextToSize(value, 110) as string[];
    pdf.setFont("helvetica", "bold").text(label, LEFT, y);
    pdf.setFont("helvetica", "normal").text(lines, LEFT + 24, y);
    y += lines.length * 4.5;
  }

  const right = { halign: "right" as const };
  autoTable(pdf, {
    startY: y + 2,
    margin: { left: LEFT, right: 210 - RIGHT, top: 16, bottom: 18 },
    head: [["N.º", "Código", "Descripción", "Und.", "Cant.", "P. unit.", "Importe"]],
    body: quote.items.map((item, index) => [
      index + 1,
      item.sku ?? "",
      item.name,
      item.unit,
      Number(item.quantity).toLocaleString("es-PE"),
      amount(item.unit_price, 4),
      amount(item.line_total),
    ]),
    styles: { font: "helvetica", fontSize: 8, cellPadding: 1.6, textColor: [17, 24, 39] },
    headStyles: { fillColor: [20, 20, 20], textColor: 255 },
    alternateRowStyles: { fillColor: [244, 245, 246] },
    columnStyles: {
      0: { cellWidth: 9 },
      1: { cellWidth: 24 },
      3: { cellWidth: 12 },
      4: { cellWidth: 16, ...right },
      5: { cellWidth: 26, ...right },
      6: { cellWidth: 29, ...right },
    },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index >= 4) data.cell.styles.halign = "right";
    },
  });

  const lastY = () =>
    (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const ensure = (height: number) => {
    if (y + height > BOTTOM) {
      pdf.addPage();
      y = 20;
    }
  };

  y = lastY() + 5;
  ensure(34);
  const totals = [
    ["Subtotal", amount(quote.subtotal)],
    ...(Number(quote.discount) > 0
      ? [[`Descuento ${Number(quote.discount_percent)} %`, `-${amount(quote.discount)}`]]
      : []),
    [`IGV ${Number(quote.tax_percent)} %`, amount(quote.tax)],
    ["Total", amount(quote.total)],
  ];
  autoTable(pdf, {
    startY: y,
    margin: { left: 120, right: 210 - RIGHT },
    theme: "plain",
    body: totals,
    styles: { fontSize: 9.5, cellPadding: 1.3 },
    columnStyles: { 1: right },
    didParseCell: (data) => {
      if (data.row.index === totals.length - 1) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fontSize = 12;
        data.cell.styles.fillColor = AMBER;
      }
    },
  });
  y = lastY() + 8;

  if (quote.terms) {
    ensure(16);
    pdf.setFont("helvetica", "bold").setFontSize(10).text("Condiciones", LEFT, y);
    pdf.setFont("helvetica", "normal").setFontSize(9);
    y += 5;
    for (const line of pdf.splitTextToSize(quote.terms, RIGHT - LEFT) as string[]) {
      ensure(5);
      pdf.text(line, LEFT, y);
      y += 4.3;
    }
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal").setFontSize(8).setTextColor(110);
    pdf.text(`${quote.number}  |  Página ${page} de ${pages}`, RIGHT, 290, { align: "right" });
  }
  pdf.save(`${quote.number}.pdf`);
}
