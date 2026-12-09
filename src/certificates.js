export function certificateFromBooking(booking) {
  const completedAt = new Date(booking.checkedInAt);
  let serialNumber = 0;
  for (const character of booking.id) {
    serialNumber = (serialNumber * 31 + character.charCodeAt(0)) % 1_000_000;
  }
  return {
    id: booking.id,
    code: `VC-${completedAt.getFullYear()}-${String(serialNumber).padStart(6, '0')}`,
    eventTitle: booking.event.title,
    eventDate: booking.event.date,
    location: `${booking.station.name}, ${booking.event.location}`,
    hours: Number(booking.shift.hours) || 0,
    completedAt: completedAt.toISOString(),
    approvedAt: booking.certificateApprovedAt || null,
  };
}

export function certificateIsAvailable(certificate) {
  return Boolean(certificate.approvedAt);
}

export async function generateCertificatePdf(certificate, volunteerName) {
  const [{ PDFDocument, rgb }, { default: fontkit }] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
  ]);
  const fontUrls = [
    '/assets/MedeoSans-Regular.ttf',
    '/assets/MedeoSans-SemiBold.ttf',
    '/assets/MedeoSans-Bold.ttf',
  ];
  const fontResponses = await Promise.all(fontUrls.map((url) => fetch(url)));
  if (fontResponses.some((response) => !response.ok)) {
    throw new Error('Certificate fonts could not be loaded. Please try again.');
  }
  const fontBytes = await Promise.all(fontResponses.map((response) => response.arrayBuffer()));
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const [regular, semibold, bold] = await Promise.all(fontBytes.map((bytes) => document.embedFont(bytes)));
  const page = document.addPage([595.28, 841.89]);
  const pageWidth = page.getWidth();
  const pageHeight = page.getHeight();
  const colors = {
    page: rgb(0.949, 0.965, 0.937),
    paper: rgb(1, 1, 1),
    primary: rgb(0.125, 0.302, 0.176),
    secondary: rgb(0.157, 0.365, 0.196),
    text: rgb(0.035, 0.055, 0.051),
    muted: rgb(0.29, 0.38, 0.314),
    border: rgb(0.792, 0.847, 0.78),
    accent: rgb(0.875, 0.933, 0.855),
  };

  page.drawRectangle({ x: 0, y: 0, width: pageWidth, height: pageHeight, color: colors.page });
  page.drawRectangle({
    x: 28, y: 28, width: pageWidth - 56, height: pageHeight - 56,
    color: colors.paper, borderColor: colors.primary, borderWidth: 2,
  });
  page.drawRectangle({
    x: 42, y: 42, width: pageWidth - 84, height: pageHeight - 84,
    borderColor: colors.border, borderWidth: 1,
  });

  const centered = (text, font, size, y, color = colors.text) => {
    const width = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: (pageWidth - width) / 2, y, size, font, color });
  };
  const fittingSize = (text, font, maxSize, maxWidth) => {
    let size = maxSize;
    while (size > 13 && font.widthOfTextAtSize(text, size) > maxWidth) size -= 1;
    return size;
  };

  centered('VOLUNCREW', bold, 22, pageHeight - 105, colors.primary);
  centered('VERIFIED VOLUNTEER SERVICE', semibold, 10, pageHeight - 127, colors.muted);
  page.drawLine({
    start: { x: 115, y: pageHeight - 151 },
    end: { x: pageWidth - 115, y: pageHeight - 151 },
    thickness: 1,
    color: colors.border,
  });
  centered('CERTIFICATE OF', semibold, 15, pageHeight - 218, colors.muted);
  centered('VOLUNTEERING', bold, 29, pageHeight - 258, colors.primary);
  centered('This certificate is awarded to', regular, 13, pageHeight - 313);

  const nameSize = fittingSize(volunteerName, bold, 32, pageWidth - 112);
  centered(volunteerName, bold, nameSize, pageHeight - 363, colors.text);
  page.drawLine({
    start: { x: 95, y: pageHeight - 378 },
    end: { x: pageWidth - 95, y: pageHeight - 378 },
    thickness: 1,
    color: colors.border,
  });

  centered('In recognition of verified service at', regular, 13, pageHeight - 420);
  const eventSize = fittingSize(certificate.eventTitle, semibold, 21, pageWidth - 100);
  centered(certificate.eventTitle, semibold, eventSize, pageHeight - 457, colors.primary);
  centered(`${certificate.hours} verified volunteer hours`, bold, 19, pageHeight - 503, colors.secondary);
  centered(certificate.location, regular, 12, pageHeight - 535, colors.muted);
  centered(`Completed ${new Date(certificate.completedAt).toLocaleDateString()}`, regular, 12, pageHeight - 558, colors.muted);

  page.drawRectangle({
    x: 115, y: 154, width: pageWidth - 230, height: 38,
    color: colors.accent,
  });
  centered(`Certificate ID  ${certificate.code}`, semibold, 11, 168, colors.primary);
  centered('Thank you for making a difference in your community.', regular, 12, 118, colors.muted);

  const bytes = await document.save();
  return new Blob([bytes], { type: 'application/pdf' });
}
