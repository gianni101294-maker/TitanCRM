import type { CompanySettings } from "@/features/settings/api/settings";
import { formatDate, formatMoney } from "@/utils/format";
import type { Quote } from "../api/quotes";

const LEFT = 14;
const RIGHT = 196;
const BOTTOM = 280;

/** Nunca incluye costos ni márgenes. */
export async function downloadQuotePdf(quote: Quote, company: CompanySettings) {
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new JsPDF({ unit: "mm", format: "a4" });
  const amount = (value: string, digits = 2) => formatMoney(value, quote.currency, digits);
  let y = 20;

  pdf.setFont("helvetica", "bold").setFontSize(15);
  const name = pdf.splitTextToSize(company.company_name, 110) as string[];
  pdf.text(name, LEFT, y);
  pdf.setFontSize(12).text(`Cotización ${quote.number}`, RIGHT, y, { align: "right" });

  pdf.setFont("helvetica", "normal").setFontSize(9);
  const contact = [
    company.tax_id && `RUC ${company.tax_id}`,
    company.address,
    [company.phone, company.email].filter(Boolean).join("  |  "),
  ]
    .filter((line): line is string => Boolean(line))
    .flatMap((line) => pdf.splitTextToSize(line, 110) as string[]);
  const contactY = y + name.length * 6;
  if (contact.length) pdf.text(contact, LEFT, contactY);
  pdf.text(
    [`Fecha: ${formatDate(quote.issue_date)}`, `Válida hasta: ${formatDate(quote.valid_until)}`],
    RIGHT,
    y + 6,
    { align: "right" },
  );
  y = Math.max(contactY + contact.length * 4, y + 14);
  pdf.setDrawColor(67, 56, 202).setLineWidth(0.6).line(LEFT, y, RIGHT, y);
  y += 7;

  for (const [label, value] of [
    ["Cliente", quote.customer_name],
    ["Atención", quote.contact_name],
    ["Referencia", quote.title],
  ]) {
    const lines = pdf.splitTextToSize(value, 150) as string[];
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
    headStyles: { fillColor: [67, 56, 202], textColor: 255 },
    alternateRowStyles: { fillColor: [246, 247, 251] },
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
