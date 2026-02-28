import PDFDocument from "pdfkit";
import { stringify } from "csv-stringify/sync";

export function buildDonationsCsv(rows: Array<Record<string, unknown>>) {
  return stringify(rows, { header: true });
}

export function buildCampaignPdf(input: {
  campaignTitle: string;
  goalAmount: number;
  collectedAmount: number;
  approvedExpenses: number;
  availableBalance: number;
}) {
  const doc = new PDFDocument();
  const chunks: Buffer[] = [];

  doc.on("data", (chunk) => chunks.push(chunk));
  doc.fontSize(18).text("TUNIDONS - Rapport Campagne");
  doc.moveDown();
  doc.fontSize(12).text(`Campagne: ${input.campaignTitle}`);
  doc.text(`Objectif: ${input.goalAmount.toFixed(3)} TND`);
  doc.text(`Collecte confirmee: ${input.collectedAmount.toFixed(3)} TND`);
  doc.text(`Depenses approuvees: ${input.approvedExpenses.toFixed(3)} TND`);
  doc.text(`Solde disponible: ${input.availableBalance.toFixed(3)} TND`);
  doc.end();

  return new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });
}
