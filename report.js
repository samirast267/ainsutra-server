const PDFDocument = require('pdfkit');

module.exports = function (app) {
  app.get('/api/report/lawyers', async (req, res) => {
    try {
      const port = process.env.PORT || 3000;
      const r = await fetch(`http://127.0.0.1:${port}/api/lawyers?limit=200`);
      const j = await r.json();
      const list = Array.isArray(j) ? j : j.data || j.lawyers || j.items || j.results || [];

      const groups = {};
      list.forEach((l) => {
        const d = l.district || 'Unknown';
        (groups[d] = groups[d] || []).push(l);
      });
      const proBonoTotal = list.filter((l) => l.proBono).length;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="ainsutra-lawyers-report.pdf"');

      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      doc.pipe(res);

      doc.fontSize(20).fillColor('#231810').text('AinSutra - Lawyers Directory Report', { align: 'center' });
      doc.moveDown(0.3);
      doc.fontSize(10).fillColor('#555').text('Generated: ' + new Date().toLocaleString(), { align: 'center' });
      doc.moveDown(1);

      doc.fontSize(12).fillColor('#000').text(`Total lawyers: ${list.length}`);
      doc.text(`Pro-bono lawyers: ${proBonoTotal}`);
      doc.text(`Districts covered: ${Object.keys(groups).length}`);
      doc.moveDown(1);

      Object.keys(groups).sort().forEach((district) => {
        if (doc.y > 700) doc.addPage();
        const rows = groups[district];
        doc.fontSize(13).fillColor('#8a5a00').text(`District: ${district}`);
        doc.moveDown(0.2);

        let y = doc.y;
        doc.fontSize(10).fillColor('#000');
        doc.text('Name', 40, y, { width: 200 });
        doc.text('Category', 245, y, { width: 170 });
        doc.text('Pro bono', 420, y, { width: 100 });
        doc.y = y + 16;
        doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke('#999');
        doc.y += 4;

        rows.forEach((l) => {
          if (doc.y > 760) doc.addPage();
          y = doc.y;
          doc.fontSize(10).fillColor('#222');
          doc.text(String(l.name || '-'), 40, y, { width: 200 });
          doc.text(String(l.category || l.categoryName || l.categoryId || '-'), 245, y, { width: 170 });
          doc.text(l.proBono ? 'Yes' : 'No', 420, y, { width: 100 });
          doc.y = y + 16;
        });

        const pb = rows.filter((l) => l.proBono).length;
        doc.fontSize(10).fillColor('#8a5a00').text(`Subtotal: ${rows.length} lawyers (${pb} pro-bono)`, 40, doc.y + 2);
        doc.moveDown(1);
      });

      if (doc.y > 740) doc.addPage();
      doc.fontSize(12).fillColor('#000').text(`Grand total: ${list.length} lawyers, ${proBonoTotal} pro-bono`, 40);
      doc.end();
    } catch (e) {
      res.status(500).json({ error: String(e.message || e) });
    }
  });
  app.get('/api/export/lawyers.csv', async (req, res) => {
    try {
      const port = process.env.PORT || 3000;
      const r = await fetch(`http://127.0.0.1:${port}/api/lawyers?limit=200`);
      const j = await r.json();
      const list = Array.isArray(j) ? j : j.data || j.lawyers || j.items || j.results || [];
      const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const rows = [['id', 'name', 'category', 'district', 'proBono']];
      list.forEach((l) =>
        rows.push([l.id, l.name, l.category || l.categoryName || l.categoryId, l.district, l.proBono ? 'Yes' : 'No'])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="lawyers.csv"');
      res.send('\ufeff' + rows.map((row) => row.map(esc).join(',')).join('\r\n'));
    } catch (e) {
      res.status(500).json({ error: String(e.message || e) });
    }
  });
};