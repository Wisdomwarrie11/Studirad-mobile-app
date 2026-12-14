import { jsPDF } from 'jspdf';
import { CVTemplateId, WorkProfile } from '../types';

export interface CVTemplateMeta {
  id: CVTemplateId;
  name: string;
  tagline: string;
  accentHex: string;
}

export const CV_TEMPLATES: CVTemplateMeta[] = [
  {
    id: 'navy_executive',
    name: 'Executive Split',
    tagline: 'Two-column navy sidebar & timeline layout',
    accentHex: '#002147',
  },
  {
    id: 'swiss_grid',
    name: 'Swiss Clinical Grid',
    tagline: 'Minimalist structured grid with bold top rule',
    accentHex: '#1E293B',
  },
  {
    id: 'clinical_editorial',
    name: 'Editorial Gold',
    tagline: 'Centered masthead with warm amber dividers',
    accentHex: '#B45309',
  },
  {
    id: 'modern_accent',
    name: 'Modern Teal Band',
    tagline: 'Asymmetric banner & left-accented cards',
    accentHex: '#0F766E',
  },
];

/**
 * Picks an automatic varied default CV template based on the user's ID
 * so generated CVs do not all look alike across different users.
 */
export function pickDefaultTemplateForUser(userId?: string): CVTemplateId {
  if (!userId) return 'navy_executive';
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return CV_TEMPLATES[hash % CV_TEMPLATES.length].id;
}

function cleanText(val?: string | null): string {
  return String(val || '').replace(/\r\n/g, '\n').trim();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Generates and downloads a styled, multi-layout PDF CV matching the user's chosen template.
 */
export function downloadCvAsPdf(profile: WorkProfile): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // ~595pt
  const pageHeight = doc.internal.pageSize.getHeight(); // ~842pt
  const cv = profile.cvData;
  const template: CVTemplateId = profile.cvTemplateId || 'navy_executive';

  const fullName = cleanText(cv.fullName || profile.fullName) || 'Radiography Candidate';
  const headline = cleanText(cv.headline || profile.headline || profile.qualification);
  const contactParts = [
    cleanText(cv.email || profile.email),
    cleanText(cv.phone),
    cleanText(cv.location),
  ].filter(Boolean);

  if (template === 'navy_executive') {
    const sidebarW = 185;
    const drawSidebarBg = () => {
      doc.setFillColor(0, 33, 71);
      doc.rect(0, 0, sidebarW, pageHeight, 'F');
    };
    drawSidebarBg();

    // Sidebar content
    let sy = 46;
    const sx = 20;
    const sw = sidebarW - 36;

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    const nameLines = doc.splitTextToSize(fullName, sw);
    doc.text(nameLines, sx, sy);
    sy += nameLines.length * 20 + 4;

    if (headline) {
      doc.setTextColor(245, 158, 11);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const hLines = doc.splitTextToSize(headline, sw);
      doc.text(hLines, sx, sy);
      sy += hLines.length * 13 + 14;
    } else {
      sy += 10;
    }

    const drawSidebarSection = (title: string, items: string[]) => {
      if (!items.length || sy > pageHeight - 60) return;
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(1.2);
      doc.line(sx, sy, sx + 28, sy);
      sy += 13;

      doc.setTextColor(245, 158, 11);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(title.toUpperCase(), sx, sy);
      sy += 13;

      doc.setTextColor(226, 232, 240);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      for (const item of items) {
        if (sy > pageHeight - 36) break;
        const lines = doc.splitTextToSize(`• ${item}`, sw);
        doc.text(lines, sx, sy);
        sy += lines.length * 11 + 4;
      }
      sy += 10;
    };

    drawSidebarSection('Contact', contactParts);
    drawSidebarSection('Core Skills', cv.skills || []);
    drawSidebarSection('Certifications', cv.certifications || []);
    drawSidebarSection('Memberships', cv.memberships || []);
    drawSidebarSection('Interests', cv.interests || []);

    // Main Right Column
    const mx = sidebarW + 28;
    const mw = pageWidth - mx - 34;
    let my = 48;

    const ensureMainSpace = (needed: number) => {
      if (my + needed > pageHeight - 44) {
        doc.addPage();
        drawSidebarBg();
        my = 46;
      }
    };

    const drawMainHeader = (title: string) => {
      ensureMainSpace(36);
      doc.setTextColor(0, 33, 71);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(title.toUpperCase(), mx, my);
      my += 5;
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(1.5);
      doc.line(mx, my, mx + 44, my);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(mx + 44, my, mx + mw, my);
      my += 16;
    };

    if (cleanText(cv.summary)) {
      drawMainHeader('Professional Summary');
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const sumLines = doc.splitTextToSize(cleanText(cv.summary), mw);
      ensureMainSpace(sumLines.length * 13 + 12);
      doc.text(sumLines, mx, my);
      my += sumLines.length * 13 + 16;
    }

    if (cv.experience?.length) {
      drawMainHeader('Clinical & Work Experience');
      for (const exp of cv.experience) {
        if (!cleanText(exp.role) && !cleanText(exp.organization)) continue;
        ensureMainSpace(54);
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.text(cleanText(exp.role || 'Radiographer'), mx, my);
        if (cleanText(exp.period)) {
          doc.setTextColor(100, 116, 139);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.text(cleanText(exp.period), mx + mw, my, { align: 'right' });
        }
        my += 13;
        if (cleanText(exp.organization)) {
          doc.setTextColor(0, 33, 71);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.text(cleanText(exp.organization), mx, my);
          my += 13;
        }
        if (cleanText(exp.highlights)) {
          doc.setTextColor(71, 85, 105);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          const hlLines = doc.splitTextToSize(cleanText(exp.highlights), mw);
          ensureMainSpace(hlLines.length * 12 + 10);
          doc.text(hlLines, mx, my);
          my += hlLines.length * 12 + 12;
        } else {
          my += 6;
        }
      }
    }

    if (cv.education?.length) {
      drawMainHeader('Educational Qualifications');
      for (const edu of cv.education) {
        if (!cleanText(edu.degree) && !cleanText(edu.institution)) continue;
        ensureMainSpace(40);
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(cleanText(edu.degree || 'Qualification'), mx, my);
        if (cleanText(edu.year)) {
          doc.setTextColor(100, 116, 139);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.text(cleanText(edu.year), mx + mw, my, { align: 'right' });
        }
        my += 13;
        if (cleanText(edu.institution)) {
          doc.setTextColor(71, 85, 105);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.text(cleanText(edu.institution), mx, my);
          my += 14;
        }
        if (cleanText(edu.details)) {
          doc.setTextColor(100, 116, 139);
          doc.setFontSize(8.5);
          const dLines = doc.splitTextToSize(cleanText(edu.details), mw);
          doc.text(dLines, mx, my);
          my += dLines.length * 11 + 8;
        }
      }
    }

    if (cleanText(cv.additionalInfo)) {
      drawMainHeader('Additional Information');
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const aLines = doc.splitTextToSize(cleanText(cv.additionalInfo), mw);
      ensureMainSpace(aLines.length * 12 + 10);
      doc.text(aLines, mx, my);
    }
  } else {
    // Full-width distinct layouts for swiss_grid, clinical_editorial, modern_accent
    const marginX = 42;
    const contentW = pageWidth - marginX * 2;
    let y = 44;

    const accentHex =
      template === 'clinical_editorial'
        ? '#B45309'
        : template === 'modern_accent'
        ? '#0F766E'
        : '#0F172A';
    const [ar, ag, ab] = hexToRgb(accentHex);

    if (template === 'modern_accent') {
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 112, 'F');
      doc.setFillColor(245, 158, 11);
      doc.rect(0, 112, pageWidth, 4, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text(fullName, marginX, 50);

      if (headline) {
        doc.setTextColor(204, 251, 241);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.text(headline, marginX, 70);
      }

      if (contactParts.length) {
        doc.setTextColor(226, 232, 240);
        doc.setFontSize(8.5);
        doc.text(contactParts.join('   |   '), marginX, 94);
      }
      y = 140;
    } else if (template === 'clinical_editorial') {
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(2);
      doc.line(marginX, 34, pageWidth - marginX, 34);

      doc.setTextColor(15, 23, 42);
      doc.setFont('times', 'bold');
      doc.setFontSize(23);
      doc.text(fullName, pageWidth / 2, 62, { align: 'center' });

      if (headline) {
        doc.setTextColor(ar, ag, ab);
        doc.setFont('times', 'italic');
        doc.setFontSize(11.5);
        doc.text(headline, pageWidth / 2, 80, { align: 'center' });
      }

      if (contactParts.length) {
        doc.setTextColor(71, 85, 105);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(contactParts.join('  •  '), pageWidth / 2, 97, { align: 'center' });
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(1);
      doc.line(marginX, 110, pageWidth - marginX, 110);
      y = 132;
    } else {
      // swiss_grid
      doc.setFillColor(15, 23, 42);
      doc.rect(marginX, 34, contentW, 5, 'F');

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text(fullName.toUpperCase(), marginX, 64);

      if (headline) {
        doc.setTextColor(71, 85, 105);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(headline, marginX, 82);
      }

      if (contactParts.length) {
        doc.setTextColor(100, 116, 139);
        doc.setFont('courier', 'normal');
        doc.setFontSize(8.5);
        doc.text(contactParts.join('  /  '), marginX, 99);
      }

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.75);
      doc.line(marginX, 112, pageWidth - marginX, 112);
      y = 134;
    }

    const ensurePageSpace = (needed: number) => {
      if (y + needed > pageHeight - 44) {
        doc.addPage();
        y = 46;
      }
    };

    const drawSectionHeading = (title: string) => {
      ensurePageSpace(38);
      if (template === 'clinical_editorial') {
        doc.setTextColor(ar, ag, ab);
        doc.setFont('times', 'bold');
        doc.setFontSize(11.5);
        doc.text(title.toUpperCase(), marginX, y);
        y += 5;
        doc.setDrawColor(ar, ag, ab);
        doc.setLineWidth(0.8);
        doc.line(marginX, y, pageWidth - marginX, y);
        y += 16;
      } else if (template === 'modern_accent') {
        doc.setFillColor(ar, ag, ab);
        doc.rect(marginX, y - 9, 4, 12, 'F');
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(title.toUpperCase(), marginX + 10, y);
        y += 14;
      } else {
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(title.toUpperCase(), marginX, y);
        y += 4;
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(1);
        doc.line(marginX, y, pageWidth - marginX, y);
        y += 15;
      }
    };

    if (cleanText(cv.summary)) {
      drawSectionHeading('Professional Summary');
      doc.setTextColor(51, 65, 85);
      doc.setFont(template === 'clinical_editorial' ? 'times' : 'helvetica', 'normal');
      doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(cleanText(cv.summary), contentW);
      ensurePageSpace(lines.length * 13 + 12);
      doc.text(lines, marginX, y);
      y += lines.length * 13 + 16;
    }

    if (cv.experience?.length) {
      drawSectionHeading('Work & Clinical Experience');
      for (const exp of cv.experience) {
        if (!cleanText(exp.role) && !cleanText(exp.organization)) continue;
        ensurePageSpace(50);
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.text(cleanText(exp.role || 'Role'), marginX, y);
        if (cleanText(exp.period)) {
          doc.setTextColor(100, 116, 139);
          doc.setFont(template === 'swiss_grid' ? 'courier' : 'helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.text(cleanText(exp.period), pageWidth - marginX, y, { align: 'right' });
        }
        y += 13;
        if (cleanText(exp.organization)) {
          doc.setTextColor(ar, ag, ab);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.text(cleanText(exp.organization), marginX, y);
          y += 13;
        }
        if (cleanText(exp.highlights)) {
          doc.setTextColor(71, 85, 105);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          const hl = doc.splitTextToSize(cleanText(exp.highlights), contentW);
          ensurePageSpace(hl.length * 12 + 10);
          doc.text(hl, marginX, y);
          y += hl.length * 12 + 12;
        } else {
          y += 6;
        }
      }
    }

    if (cv.education?.length) {
      drawSectionHeading('Educational Qualifications');
      for (const edu of cv.education) {
        if (!cleanText(edu.degree) && !cleanText(edu.institution)) continue;
        ensurePageSpace(38);
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(cleanText(edu.degree || 'Qualification'), marginX, y);
        if (cleanText(edu.year)) {
          doc.setTextColor(100, 116, 139);
          doc.setFont(template === 'swiss_grid' ? 'courier' : 'helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.text(cleanText(edu.year), pageWidth - marginX, y, { align: 'right' });
        }
        y += 13;
        if (cleanText(edu.institution)) {
          doc.setTextColor(71, 85, 105);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.text(cleanText(edu.institution), marginX, y);
          y += 14;
        }
        if (cleanText(edu.details)) {
          doc.setTextColor(100, 116, 139);
          doc.setFontSize(8.5);
          const dLines = doc.splitTextToSize(cleanText(edu.details), contentW);
          doc.text(dLines, marginX, y);
          y += dLines.length * 11 + 8;
        }
      }
    }

    const listBlocks: Array<{ title: string; items: string[] }> = [
      { title: 'Certifications & Licensure', items: cv.certifications || [] },
      { title: 'Professional Memberships', items: cv.memberships || [] },
      { title: 'Clinical Skills', items: cv.skills || [] },
      { title: 'Clinical & Academic Interests', items: cv.interests || [] },
    ].filter((b) => b.items.length > 0);

    for (const block of listBlocks) {
      drawSectionHeading(block.title);
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const joined = block.items.map((x) => `• ${x}`).join('    ');
      const lines = doc.splitTextToSize(joined, contentW);
      ensurePageSpace(lines.length * 12 + 12);
      doc.text(lines, marginX, y);
      y += lines.length * 12 + 12;
    }

    if (cleanText(cv.additionalInfo)) {
      drawSectionHeading('Additional Information');
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const aLines = doc.splitTextToSize(cleanText(cv.additionalInfo), contentW);
      ensurePageSpace(aLines.length * 12 + 10);
      doc.text(aLines, marginX, y);
    }
  }

  const safeFileName = fullName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'StudiRad_CV';
  const fileName = `${safeFileName}_StudiRad_CV.pdf`;
  doc.save(fileName);
  return fileName;
}
