/* File reading: docx (mammoth), pdf (pdf.js), txt. */
(function (root) {
  'use strict';

  function readTxt(file) {
    return file.text();
  }

  function readDocx(file) {
    if (!root.mammoth) {
      throw new Error('The .docx reader needs internet access for its library. Paste the text instead.');
    }
    return file.arrayBuffer().then(function (buffer) {
      return root.mammoth.extractRawText({ arrayBuffer: buffer });
    }).then(function (result) {
      return result.value;
    });
  }

  function readPdf(file) {
    if (!root.pdfjsLib) {
      throw new Error('The .pdf reader needs internet access for its library. Paste the text instead.');
    }
    root.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
    return file.arrayBuffer().then(function (buffer) {
      return root.pdfjsLib.getDocument({ data: buffer }).promise;
    }).then(function (pdf) {
      var pages = [];
      var chain = Promise.resolve();
      for (var p = 1; p <= pdf.numPages; p++) {
        (function (num) {
          chain = chain.then(function () {
            return pdf.getPage(num).then(function (page) {
              return page.getTextContent();
            }).then(function (content) {
              var line = '';
              var lines = [];
              content.items.forEach(function (item) {
                line += item.str;
                if (item.hasEOL) { lines.push(line); line = ''; }
              });
              if (line) lines.push(line);
              pages.push(lines.join('\n'));
            });
          });
        })(p);
      }
      return chain.then(function () { return pages.join('\n\n'); });
    });
  }

  function readFile(file) {
    var name = (file.name || '').toLowerCase();
    if (name.endsWith('.docx')) return readDocx(file);
    if (name.endsWith('.pdf')) return readPdf(file);
    return readTxt(file);
  }

  root.SCMIngest = { readFile: readFile };
})(window);
