// Direct PDF export: renders each A4 ".paper" page to an image and assembles a
// multi-page A4 PDF that downloads straight away (no browser print dialog).
// Works identically in the website and the desktop app.
export async function exportElementToPdf(container, filename = "document.pdf") {
  const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
    import("jspdf"),
    import("html2canvas")
  ]);

  const pages = Array.from(container.querySelectorAll(".paper"));
  const targets = pages.length ? pages : [container];

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < targets.length; i++) {
    const canvas = await html2canvas(targets[i], {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      windowWidth: targets[i].scrollWidth
    });
    const img = canvas.toDataURL("image/jpeg", 0.95);
    // Fit the captured page to A4 while keeping aspect ratio.
    const ratio = canvas.height / canvas.width;
    let w = pageW;
    let hh = w * ratio;
    if (hh > pageH) { hh = pageH; w = hh / ratio; }
    const x = (pageW - w) / 2;
    if (i > 0) pdf.addPage();
    pdf.addImage(img, "JPEG", x, 0, w, hh);
  }
  pdf.save(filename);
}

export function safeFileName(s) {
  return String(s || "document")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}
