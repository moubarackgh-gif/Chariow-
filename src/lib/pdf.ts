import { jsPDF } from "jspdf";
import type { CourseProject, EbookProject } from "../types/app";
import { formatXof } from "./format";

export function exportEbookPdf(ebook: EbookProject) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - margin * 2;

  const themeColor: [number, number, number] =
    ebook.theme === "slate"
      ? [30, 41, 59]
      : ebook.theme === "ink"
      ? [16, 24, 40]
      : [15, 118, 110];

  // Page de couverture
  doc.setFillColor(...themeColor);
  doc.rect(0, 0, pageWidth, pageHeight, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  const titleLines = doc.splitTextToSize(ebook.title || "Livre numérique", contentWidth);
  doc.text(titleLines, margin, 90);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(14);
  const subtitleLines = doc.splitTextToSize(ebook.subtitle || "", contentWidth);
  doc.text(subtitleLines, margin, 95 + titleLines.length * 12);

  doc.setFontSize(11);
  doc.text(`Par ${ebook.author || "Auteur"}`, margin, pageHeight - 36);
  if (ebook.priceXof > 0) {
    doc.text(`Édition numérique · ${formatXof(ebook.priceXof)}`, margin, pageHeight - 28);
  }

  // Sommaire
  doc.addPage();
  doc.setTextColor(16, 24, 40);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Sommaire", margin, 28);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  let y = 44;
  ebook.chapters.forEach((ch, idx) => {
    doc.text(`${idx + 1}. ${ch.title || "Chapitre sans titre"}`, margin, y);
    y += 9;
    if (y > pageHeight - 25) {
      doc.addPage();
      y = 28;
    }
  });

  // Chapitres
  ebook.chapters.forEach((ch, idx) => {
    doc.addPage();
    doc.setTextColor(...themeColor);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(`CHAPITRE ${idx + 1}`, margin, 24);

    doc.setTextColor(16, 24, 40);
    doc.setFontSize(20);
    const chTitleLines = doc.splitTextToSize(ch.title || `Chapitre ${idx + 1}`, contentWidth);
    doc.text(chTitleLines, margin, 34);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11.5);
    doc.setTextColor(52, 64, 84);
    let cy = 40 + chTitleLines.length * 9;

    const paragraphs = (ch.body || "").split("\n");
    paragraphs.forEach((para) => {
      if (!para.trim()) {
        cy += 4;
        return;
      }
      const lines = doc.splitTextToSize(para, contentWidth);
      lines.forEach((line: string) => {
        if (cy > pageHeight - 22) {
          doc.addPage();
          cy = 24;
        }
        doc.text(line, margin, cy);
        cy += 6.2;
      });
      cy += 2;
    });
  });

  // 4e de couverture
  if (ebook.backCover.trim()) {
    doc.addPage();
    doc.setTextColor(...themeColor);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("À propos de ce guide", margin, 32);

    doc.setTextColor(52, 64, 84);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    const backLines = doc.splitTextToSize(ebook.backCover, contentWidth);
    doc.text(backLines, margin, 46);
  }

  // Numérotation discrète
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(9);
    doc.setTextColor(102, 112, 133);
    doc.text(`${p - 1} / ${totalPages - 1}`, pageWidth - margin, pageHeight - 10, {
      align: "right",
    });
  }

  const slug = (ebook.title || "ebook")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  doc.save(`${slug || "ebook"}.pdf`);
}

export function exportCourseSyllabusPdf(course: CourseProject) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = doc.internal.pageSize.getWidth() - margin * 2;

  doc.setTextColor(15, 118, 110);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("PROGRAMME DE FORMATION", margin, 22);

  doc.setTextColor(16, 24, 40);
  doc.setFontSize(22);
  const titleLines = doc.splitTextToSize(course.title, contentWidth);
  doc.text(titleLines, margin, 32);

  let y = 36 + titleLines.length * 9;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(71, 84, 103);
  doc.text(`Public : ${course.audience || "Créateurs & entrepreneurs"}`, margin, y);
  y += 7;
  const totalMinutes = course.modules.reduce(
    (sum, m) => sum + m.lessons.reduce((s, l) => s + (l.durationMinutes || 0), 0),
    0
  );
  doc.text(`Durée totale estimée : ${totalMinutes} min · Tarif : ${formatXof(course.priceXof)}`, margin, y);
  y += 12;

  course.modules.forEach((mod, mi) => {
    if (y > pageHeight - 35) {
      doc.addPage();
      y = 24;
    }
    doc.setTextColor(16, 24, 40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(`Module ${mi + 1} : ${mod.title}`, margin, y);
    y += 8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(52, 64, 84);
    mod.lessons.forEach((lesson, li) => {
      if (y > pageHeight - 20) {
        doc.addPage();
        y = 24;
      }
      doc.text(
        `  ${mi + 1}.${li + 1} ${lesson.title} (${lesson.durationMinutes} min)`,
        margin,
        y
      );
      y += 6.5;
    });
    y += 6;
  });

  const slug = (course.title || "formation")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "-")
    .slice(0, 48);
  doc.save(`programme-${slug || "formation"}.pdf`);
}
