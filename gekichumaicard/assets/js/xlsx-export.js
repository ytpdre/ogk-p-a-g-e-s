/* Dependency-free XLSX writer: STORE-only ZIP plus a minimal SpreadsheetML package.
   build/download keep the legacy single-sheet API; buildBook/downloadBook write one
   worksheet per {sheetName, rows, columns, merges, rowHeights} entry. */
(function () {
  'use strict';

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n += 1) {
      var c = n;
      for (var k = 0; k < 8; k += 1) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function utf8(text) {
    if (window.TextEncoder) return new window.TextEncoder().encode(text);
    var escaped = unescape(encodeURIComponent(text));
    var bytes = new Uint8Array(escaped.length);
    for (var i = 0; i < escaped.length; i += 1) bytes[i] = escaped.charCodeAt(i);
    return bytes;
  }

  function crc32(bytes) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i += 1) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function dosStamp(date) {
    var year = Math.max(1980, date.getFullYear());
    return {
      time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
      date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
    };
  }

  function zipStore(files) {
    var stamp = dosStamp(new Date());
    var locals = [];
    var centrals = [];
    var offset = 0;

    files.forEach(function (file) {
      var name = utf8(file.name);
      var data = typeof file.data === 'string' ? utf8(file.data) : file.data;
      var crc = crc32(data);
      var size = data.length;

      var local = new Uint8Array(30 + name.length);
      var localView = new DataView(local.buffer);
      localView.setUint32(0, 0x04034B50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, stamp.time, true);
      localView.setUint16(12, stamp.date, true);
      localView.setUint32(14, crc, true);
      localView.setUint32(18, size, true);
      localView.setUint32(22, size, true);
      localView.setUint16(26, name.length, true);
      localView.setUint16(28, 0, true);
      local.set(name, 30);

      var central = new Uint8Array(46 + name.length);
      var centralView = new DataView(central.buffer);
      centralView.setUint32(0, 0x02014B50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x0800, true);
      centralView.setUint16(10, 0, true);
      centralView.setUint16(12, stamp.time, true);
      centralView.setUint16(14, stamp.date, true);
      centralView.setUint32(16, crc, true);
      centralView.setUint32(20, size, true);
      centralView.setUint32(24, size, true);
      centralView.setUint16(28, name.length, true);
      centralView.setUint16(30, 0, true);
      centralView.setUint16(32, 0, true);
      centralView.setUint16(34, 0, true);
      centralView.setUint16(36, 0, true);
      centralView.setUint32(38, 0, true);
      centralView.setUint32(42, offset, true);
      central.set(name, 46);

      locals.push(local, data);
      centrals.push(central);
      offset += local.length + data.length;
    });

    var centralSize = centrals.reduce(function (sum, part) { return sum + part.length; }, 0);
    var total = offset + centralSize + 22;
    var output = new Uint8Array(total);
    var position = 0;

    locals.forEach(function (part) {
      output.set(part, position);
      position += part.length;
    });

    var centralOffset = position;
    centrals.forEach(function (part) {
      output.set(part, position);
      position += part.length;
    });

    var end = new Uint8Array(22);
    var endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054B50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, centralOffset, true);
    endView.setUint16(20, 0, true);
    output.set(end, position);

    return output;
  }

  function xmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colName(index) {
    var name = '';
    var n = index + 1;
    while (n > 0) {
      var remainder = (n - 1) % 26;
      name = String.fromCharCode(65 + remainder) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function cellXml(ref, cell) {
    var value = cell;
    var style = 0;
    var type = '';

    if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
      value = cell.v;
      style = cell.s || 0;
      type = cell.t || '';
    }

    if (value === null || value === undefined) return '';

    var numeric = type === 'n' || (type !== 's' && typeof value === 'number' && isFinite(value));
    if (numeric) {
      return '<c r="' + ref + '" s="' + style + '"><v>' + value + '</v></c>';
    }

    return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' +
      xmlEscape(value) + '</t></is></c>';
  }

  function rowXml(row, rowNumber, height) {
    var cells = row.map(function (cell, index) {
      return cellXml(colName(index) + rowNumber, cell);
    }).join('');
    var dimensions = height ? ' ht="' + height + '" customHeight="1"' : '';
    return '<row r="' + rowNumber + '"' + dimensions + '>' + cells + '</row>';
  }

  function stylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="3">' +
      '<font><sz val="11"/><color theme="1"/><name val="Microsoft YaHei"/><family val="2"/><charset val="134"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/><family val="2"/><charset val="134"/></font>' +
      '<font><b/><sz val="14"/><color theme="1"/><name val="Microsoft YaHei"/><family val="2"/><charset val="134"/></font>' +
      '</fonts>' +
      '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF2D2D44"/><bgColor indexed="64"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border>' +
      '<left style="thin"><color rgb="FFD4AF37"/></left>' +
      '<right style="thin"><color rgb="FFD4AF37"/></right>' +
      '<top style="thin"><color rgb="FFD4AF37"/></top>' +
      '<bottom style="thin"><color rgb="FFD4AF37"/></bottom>' +
      '<diagonal/>' +
      '</border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="5">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf>' +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';
  }

  var INVALID_SHEET_CHARS = /[\[\]*\/\\:?]/g;

  function safeSheetName(value, fallback, used) {
    var name = String(value == null ? '' : value)
      .replace(INVALID_SHEET_CHARS, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^'+|'+$/g, '');
    if (!name) name = fallback;
    name = name.slice(0, 31).trim() || fallback;
    var base = name;
    var suffix = 2;
    while (used[name.toLowerCase()]) {
      var tail = ' (' + suffix + ')';
      name = base.slice(0, 31 - tail.length).trim() + tail;
      suffix += 1;
    }
    used[name.toLowerCase()] = true;
    return name;
  }

  function sheetXml(sheet, selected) {
    var widths = sheet.columns;
    var rows = sheet.rows;
    var merges = sheet.merges;
    var heightMap = sheet.rowHeights;
    var maxColumns = widths.length;
    rows.forEach(function (row) {
      if (row && row.length > maxColumns) maxColumns = row.length;
    });

    var dimensionEnd = colName(Math.max(1, maxColumns) - 1) + Math.max(1, rows.length);
    var cols = widths.map(function (width, index) {
      return '<col min="' + (index + 1) + '" max="' + (index + 1) +
        '" width="' + width + '" customWidth="1"/>';
    }).join('');

    var body = rows.map(function (row, index) {
      return rowXml(row || [], index + 1, heightMap[index + 1]);
    }).join('');

    var mergeXml = merges.length
      ? '<mergeCells count="' + merges.length + '">' + merges.map(function (range) {
        return '<mergeCell ref="' + xmlEscape(range) + '"/>';
      }).join('') + '</mergeCells>'
      : '';

    var views = selected
      ? '<sheetViews><sheetView tabSelected="1" workbookViewId="0"/></sheetViews>'
      : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<dimension ref="A1:' + dimensionEnd + '"/>' +
      views +
      '<sheetFormatPr defaultRowHeight="16"/>' +
      '<cols>' + cols + '</cols>' +
      '<sheetData>' + body + '</sheetData>' +
      mergeXml +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
      '</worksheet>';
  }

  function normalizeSheet(raw, index, total, used) {
    var sheet = raw || {};
    var fallback = total === 1 ? '订单' : 'Sheet' + (index + 1);
    return {
      sheetName: safeSheetName(sheet.sheetName, fallback, used),
      rows: Array.isArray(sheet.rows) ? sheet.rows : [],
      columns: Array.isArray(sheet.columns) && sheet.columns.length ? sheet.columns : [26, 14, 28],
      merges: Array.isArray(sheet.merges) ? sheet.merges : [],
      rowHeights: sheet.rowHeights || {}
    };
  }

  function buildWorkbook(options) {
    var settings = options || {};
    var sources = Array.isArray(settings.sheets) && settings.sheets.length ? settings.sheets : [settings];
    var used = {};
    var sheets = sources.map(function (raw, index) {
      return normalizeSheet(raw, index, sources.length, used);
    });

    var sheetFiles = sheets.map(function (sheet, index) {
      return {
        name: 'xl/worksheets/sheet' + (index + 1) + '.xml',
        data: sheetXml(sheet, index === 0)
      };
    });

    var workbookSheets = sheets.map(function (sheet, index) {
      return '<sheet name="' + xmlEscape(sheet.sheetName) + '" sheetId="' + (index + 1) +
        '" r:id="rId' + (index + 1) + '"/>';
    }).join('');

    var sheetOverrides = sheets.map(function (sheet, index) {
      return '<Override PartName="/xl/worksheets/sheet' + (index + 1) + '.xml" ' +
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
    }).join('');

    var workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (sheet, index) {
        return '<Relationship Id="rId' + (index + 1) + '" ' +
          'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
          'Target="worksheets/sheet' + (index + 1) + '.xml"/>';
      }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" ' +
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" ' +
      'Target="styles.xml"/>' +
      '</Relationships>';

    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' + workbookSheets + '</sheets>' +
      '</workbook>';

    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheetOverrides +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';

    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';

    var now = new Date().toISOString();
    var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>印卡订单</dc:title><dc:creator>印卡图鉴</dc:creator>' +
      '<cp:lastModifiedBy>印卡图鉴</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified>' +
      '</cp:coreProperties>';

    var app = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
      'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>印卡图鉴</Application>' +
      '</Properties>';

    var files = [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'docProps/core.xml', data: core },
      { name: 'docProps/app.xml', data: app },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/styles.xml', data: stylesXml() }
    ];

    sheetFiles.forEach(function (file) { files.push(file); });
    return zipStore(files);
  }

  function saveBytes(bytes, filename) {
    var blob = new window.Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    var url = window.URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename || '印卡订单.xlsx';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { window.URL.revokeObjectURL(url); }, 1200);
    return bytes.length;
  }

  function download(options) {
    var settings = options || {};
    return saveBytes(buildWorkbook(settings), settings.filename || '印卡订单.xlsx');
  }

  function downloadBook(options) {
    var settings = options || {};
    return saveBytes(buildWorkbook(settings), settings.filename || '印卡订单.xlsx');
  }

  window.SegaXlsx = {
    build: buildWorkbook,
    buildBook: buildWorkbook,
    download: download,
    downloadBook: downloadBook
  };
})();
