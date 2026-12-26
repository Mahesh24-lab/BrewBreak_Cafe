const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const LOGO_PATH = path.join(__dirname, '..', 'assets', 'logo-mark.png');

function formatCurrency(val) {
  return `Rs. ${Number(val || 0).toFixed(2)}`;
}

function formatDateTime(dt) {
  return new Date(dt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

/**
 * Stream a branded Brew Break digital receipt PDF directly to an Express response.
 */
function streamReceiptPdf(res, order) {
  const doc = new PDFDocument({ size: 'A5', margin: 32 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="BrewBreak-Receipt-${order.order_id}.pdf"`
  );

  doc.pipe(res);

  // Cream background band at top
  doc.rect(0, 0, doc.page.width, 112).fill('#FFF0D5');

  // Top-left circular Brew Break logo
  const logoSize = 68;
  const logoX = 32;
  const logoY = 22;
  const hasLogo = fs.existsSync(LOGO_PATH);

  if (hasLogo) {
    const cx = logoX + logoSize / 2;
    const cy = logoY + logoSize / 2;
    const radius = logoSize / 2;
    doc.save();
    doc.circle(cx, cy, radius).clip();
    doc.image(LOGO_PATH, logoX, logoY, { width: logoSize, height: logoSize });
    doc.restore();
    doc.circle(cx, cy, radius).lineWidth(1.5).strokeColor('#B87538').stroke();
  }

  // Brand Header next to top-left logo
  const textX = hasLogo ? logoX + logoSize + 14 : 32;
  const textWidth = doc.page.width - textX - 32;

  doc
    .fillColor('#6B2E0A')
    .font('Helvetica-Bold')
    .fontSize(21)
    .text('BREW BREAK.', textX, 31, { width: textWidth, align: hasLogo ? 'left' : 'center' });

  doc
    .fillColor('#B87538')
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .text('THE CAFÉ & CO.  •  ESTD. 2026', textX, 57, {
      width: textWidth,
      align: hasLogo ? 'left' : 'center',
    });

  doc
    .fillColor('#4A1F08')
    .font('Helvetica-Oblique')
    .fontSize(8.5)
    .text('Good Coffee. Great Moments. Better Breaks.', textX, 72, {
      width: textWidth,
      align: hasLogo ? 'left' : 'center',
    });

  // Divider
  doc
    .strokeColor('#D9B98C')
    .lineWidth(1)
    .moveTo(32, 120)
    .lineTo(doc.page.width - 32, 120)
    .stroke();

  // Order Metadata
  doc.x = 32;
  doc.y = 132;
  doc.fillColor('#4A1F08').font('Helvetica-Bold').fontSize(11).text('OFFICIAL DIGITAL RECEIPT');
  doc.moveDown(0.4);

  const metaRows = [
    ['Order ID:', order.order_id],
    ['Date & Time:', formatDateTime(order.created_at)],
    ['Customer:', order.customer_name],
    ['Mobile:', order.customer_mobile],
    ['Payment Method:', order.payment_method],
    ['Payment Status:', order.payment_status.replace(/_/g, ' ')],
    ['Order Status:', order.order_status.replace(/_/g, ' ')],
  ];

  doc.fontSize(9);
  for (const [label, value] of metaRows) {
    const y = doc.y;
    doc.font('Helvetica-Bold').fillColor('#6B2E0A').text(label, 32, y, { width: 110 });
    doc.font('Helvetica').fillColor('#2B1408').text(String(value), 145, y);
    doc.moveDown(0.25);
  }

  doc.moveDown(0.5);
  doc
    .strokeColor('#D9B98C')
    .moveTo(32, doc.y)
    .lineTo(doc.page.width - 32, doc.y)
    .stroke();
  doc.moveDown(0.5);

  // Items Table Header
  const tableTop = doc.y;
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#6B2E0A');
  doc.text('ITEM', 32, tableTop, { width: 175 });
  doc.text('QTY', 210, tableTop, { width: 35, align: 'center' });
  doc.text('PRICE', 250, tableTop, { width: 65, align: 'right' });
  doc.text('TOTAL', 320, tableTop, { width: 68, align: 'right' });

  doc.moveDown(0.4);
  doc
    .strokeColor('#D9B98C')
    .moveTo(32, doc.y)
    .lineTo(doc.page.width - 32, doc.y)
    .stroke();
  doc.moveDown(0.4);

  // Items
  const items = order.items || [];
  for (const item of items) {
    const rowY = doc.y;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#2B1408');
    doc.text(item.product_name, 32, rowY, { width: 175 });
    doc.font('Helvetica').text(String(item.quantity), 210, rowY, { width: 35, align: 'center' });
    doc.text(formatCurrency(item.unit_price), 250, rowY, { width: 65, align: 'right' });
    doc.text(formatCurrency(item.line_total), 320, rowY, { width: 68, align: 'right' });

    const addons = Array.isArray(item.addons_json) ? item.addons_json : [];
    if (addons.length > 0) {
      doc.moveDown(0.15);
      const addonSummary = addons
        .map((a) => `+ ${a.name} (${formatCurrency(a.price)})`)
        .join(', ');
      doc.font('Helvetica-Oblique').fontSize(8).fillColor('#6B2E0A').text(addonSummary, 40, doc.y, {
        width: 280,
      });
    }
    doc.moveDown(0.45);
  }

  doc
    .strokeColor('#D9B98C')
    .moveTo(32, doc.y)
    .lineTo(doc.page.width - 32, doc.y)
    .stroke();
  doc.moveDown(0.5);

  // Totals
  const totY = doc.y;
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#6B2E0A');
  doc.text('GRAND TOTAL', 32, totY);
  doc.text(formatCurrency(order.total_amount), 240, totY, { width: 148, align: 'right' });

  // Truly centered footer across full page width
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#6B2E0A')
    .text('Thank you for choosing Brew Break! Follow us @brewbreak__', 32, doc.y + 22, {
      width: doc.page.width - 64,
      align: 'center',
    });

  doc.end();
}

module.exports = { streamReceiptPdf };
