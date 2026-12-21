import { PDFDocument, rgb, StandardFonts, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { normalizeRo } from './diacritics';
import type { JobProfile } from './types';

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const words = text.replace(/\r\n/g, '\n').split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportJobProfileToPdf(profile: JobProfile): Promise<void> {
  const doc = await PDFDocument.create();
  let regularFont: PDFFont;
  let boldFont: PDFFont;
  let useAsciiFallback = false;

  try {
    doc.registerFontkit(fontkit);
    const [regRes, boldRes] = await Promise.all([
      fetch('/fonts/LiberationSans-Regular.ttf'),
      fetch('/fonts/LiberationSans-Bold.ttf'),
    ]);
    if (!regRes.ok || !boldRes.ok) throw new Error('Font fetch failed');
    const [regBytes, boldBytes] = await Promise.all([
      regRes.arrayBuffer(),
      boldRes.arrayBuffer(),
    ]);
    regularFont = await doc.embedFont(regBytes);
    boldFont = await doc.embedFont(boldBytes);
  } catch {
    useAsciiFallback = true;
    regularFont = await doc.embedFont(StandardFonts.Helvetica);
    boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  }

  const safe = (str: string) => (useAsciiFallback ? normalizeRo(str) : str);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 46;
  const contentWidth = pageWidth - margin * 2;

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 50;

  const ensureSpace = (needed: number) => {
    if (y - needed < 48) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 50;
    }
  };

  const drawTextLine = (
    text: string,
    opts: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; gap?: number } = {}
  ) => {
    const size = opts.size ?? 10.5;
    const font = opts.bold ? boldFont : regularFont;
    const color = opts.color ?? rgb(0.06, 0.09, 0.16);
    const gap = opts.gap ?? size + 4;
    const lines = wrapText(safe(text), font, size, contentWidth);
    for (const line of lines) {
      ensureSpace(gap + 4);
      page.drawText(line, { x: margin, y, size, font, color });
      y -= gap;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    y -= 8;
    page.drawText(safe(title.toUpperCase()), {
      x: margin,
      y,
      size: 10,
      font: boldFont,
      color: rgb(0.145, 0.388, 0.922), // #2563EB
    });
    y -= 6;
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageWidth - margin, y },
      thickness: 0.8,
      color: rgb(0.88, 0.91, 0.94),
    });
    y -= 14;
  };

  // Header bar
  page.drawRectangle({
    x: 0,
    y: pageHeight - 88,
    width: pageWidth,
    height: 88,
    color: rgb(0.145, 0.388, 0.922),
  });
  page.drawText(safe(profile.fullName || 'Candidat Zoona'), {
    x: margin,
    y: pageHeight - 40,
    size: 20,
    font: boldFont,
    color: rgb(1, 1, 1),
  });
  if (profile.desiredTitle) {
    page.drawText(safe(profile.desiredTitle), {
      x: margin,
      y: pageHeight - 59,
      size: 11.5,
      font: regularFont,
      color: rgb(0.9, 0.94, 1),
    });
  }
  const contactLine = [
    profile.email,
    profile.phone,
    [profile.city, profile.county].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join('  •  ');
  page.drawText(safe(contactLine), {
    x: margin,
    y: pageHeight - 76,
    size: 9,
    font: regularFont,
    color: rgb(0.85, 0.91, 1),
  });

  y = pageHeight - 110;

  if (profile.summary) {
    drawSectionHeading('Despre mine');
    drawTextLine(profile.summary, { size: 10, color: rgb(0.2, 0.25, 0.33), gap: 14 });
  }

  if (profile.experience.length > 0) {
    drawSectionHeading('Experiență profesională');
    for (const exp of profile.experience) {
      const period = [exp.startDate, exp.current ? 'Prezent' : exp.endDate]
        .filter(Boolean)
        .join(' – ');
      drawTextLine(`${exp.role}${exp.company ? ` — ${exp.company}` : ''}`, {
        size: 11,
        bold: true,
        gap: 15,
      });
      if (period || exp.city) {
        drawTextLine([period, exp.city].filter(Boolean).join(' · '), {
          size: 9.5,
          color: rgb(0.39, 0.45, 0.55),
          gap: 13,
        });
      }
      if (exp.description) {
        drawTextLine(exp.description, { size: 9.5, color: rgb(0.2, 0.25, 0.33), gap: 13 });
      }
      y -= 4;
    }
  }

  if (profile.education.length > 0) {
    drawSectionHeading('Educație & cursuri');
    for (const edu of profile.education) {
      drawTextLine(`${edu.institution}${edu.degree ? ` — ${edu.degree}` : ''}`, {
        size: 10.5,
        bold: true,
        gap: 14,
      });
      if (edu.period) {
        drawTextLine(edu.period, { size: 9.5, color: rgb(0.39, 0.45, 0.55), gap: 13 });
      }
      y -= 3;
    }
  }

  if (profile.languages && profile.languages.length > 0) {
    drawSectionHeading('Limbi străine');
    drawTextLine(
      profile.languages.map((l) => `${l.language} (${l.level})`).join('  •  '),
      { size: 10, gap: 14 }
    );
  }

  if (profile.skills && profile.skills.length > 0) {
    drawSectionHeading('Competențe & unelte');
    drawTextLine(profile.skills.join('  •  '), { size: 10, gap: 14 });
  }

  if (profile.drivingLicenses && profile.drivingLicenses.length > 0) {
    drawSectionHeading('Permis de conducere');
    drawTextLine(profile.drivingLicenses.map((d) => `Cat. ${d}`).join(', '), {
      size: 10,
      gap: 14,
    });
  }

  if (profile.certifications && profile.certifications.length > 0) {
    drawSectionHeading('Atestate & certificări');
    for (const cert of profile.certifications) {
      drawTextLine(`• ${cert}`, { size: 10, gap: 14 });
    }
  }

  if (profile.links && profile.links.length > 0) {
    drawSectionHeading('Portofoliu & linkuri');
    for (const lnk of profile.links) {
      drawTextLine(lnk, { size: 9.5, color: rgb(0.145, 0.388, 0.922), gap: 13 });
    }
  }

  if (profile.availability || profile.expectedSalary) {
    drawSectionHeading('Disponibilitate & așteptări');
    drawTextLine(
      [
        profile.availability ? `Disponibilitate: ${profile.availability}` : '',
        profile.expectedSalary ? `Salariu dorit: ${profile.expectedSalary}` : '',
      ]
        .filter(Boolean)
        .join('  •  '),
      { size: 10, gap: 14 }
    );
  }

  const pdfBytes = await doc.save();
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slugName = normalizeRo(profile.fullName || 'cv-zoona')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  a.download = `CV-${slugName || 'zoona'}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
