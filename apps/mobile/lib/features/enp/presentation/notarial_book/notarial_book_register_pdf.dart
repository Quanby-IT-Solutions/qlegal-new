import 'dart:convert';
import 'dart:typed_data';

import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';

/// ENP facts printed in the register header (from `GET /profile/me` + display name).
class EnbRegisterExportProfile {
  const EnbRegisterExportProfile({
    required this.name,
    this.namePrefix,
    this.rollNumber,
    this.commissionNumber,
    this.rollDate,
    this.commissionExpiry,
  });

  final String name;
  final String? namePrefix;
  final String? rollNumber;
  final String? commissionNumber;
  final String? rollDate;
  final String? commissionExpiry;

  String get displayName {
    final String prefix = namePrefix?.trim() ?? '';
    final String n = name.trim();
    if (prefix.isEmpty) return n.isEmpty ? '-' : n;
    if (n.toLowerCase().startsWith(prefix.toLowerCase())) return n;
    return '$prefix $n';
  }
}

/// Builds a real PDF of the Electronic Notarial Register (landscape, Helvetica,
/// table grid, page breaks with repeated column headers) — same 16 columns as web
/// `buildNotarialRegisterHtml`, without adding packages.
Uint8List buildNotarialRegisterPdf({
  required List<EnbAct> acts,
  required EnbRegisterExportProfile profile,
  String? enfAccreditationNo,
  String? bookYearKey,
}) =>
    _RegisterPdfBuilder(
      acts: acts,
      profile: profile,
      enfAccreditationNo: enfAccreditationNo,
      bookYearKey: bookYearKey,
    ).build();

// --- Minimal PDF writer (PDF 1.4, Helvetica) ---------------------------------

/// Landscape US Letter in points.
const double _pageW = 792;
const double _pageH = 612;
const double _margin = 18;

Uint8List _savePdf(List<_PdfPage> pages) {
  final BytesBuilder out = BytesBuilder();
  final List<int> offsets = <int>[0];

  void w(String s) => out.add(utf8.encode(s));
  void wBytes(List<int> b) => out.add(b);

  w('%PDF-1.4\n');
  w('%\xE2\xE3\xCF\xD3\n');

  // 1 Catalog
  offsets.add(out.length);
  w('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2 Pages — kids are page objects 5, 7, 9, ...
  offsets.add(out.length);
  final String kids = List<String>.generate(
    pages.length,
    (int i) => '${5 + i * 2} 0 R',
  ).join(' ');
  w(
    '2 0 obj\n<< /Type /Pages /Kids [$kids] /Count ${pages.length} >>\nendobj\n',
  );

  // 3 Helvetica
  offsets.add(out.length);
  w(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica '
    '/Encoding /WinAnsiEncoding >>\nendobj\n',
  );
  // 4 Helvetica-Bold
  offsets.add(out.length);
  w(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold '
    '/Encoding /WinAnsiEncoding >>\nendobj\n',
  );

  for (int i = 0; i < pages.length; i++) {
    final int pageObjId = 5 + i * 2;
    final int contentObjId = 6 + i * 2;
    final List<int> stream = pages[i].streamBytes();

    offsets.add(out.length);
    w(
      '$pageObjId 0 obj\n'
      '<< /Type /Page /Parent 2 0 R '
      '/MediaBox [0 0 ${_pageW.toStringAsFixed(0)} ${_pageH.toStringAsFixed(0)}] '
      '/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> '
      '/Contents $contentObjId 0 R >>\n'
      'endobj\n',
    );

    offsets.add(out.length);
    w('$contentObjId 0 obj\n<< /Length ${stream.length} >>\nstream\n');
    wBytes(stream);
    w('\nendstream\nendobj\n');
  }

  final int xref = out.length;
  w('xref\n0 ${offsets.length}\n');
  w('0000000000 65535 f \n');
  for (int i = 1; i < offsets.length; i++) {
    w('${offsets[i].toString().padLeft(10, '0')} 00000 n \n');
  }
  w('trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\n');
  w('startxref\n$xref\n%%EOF\n');
  return out.toBytes();
}

class _PdfPage {
  final StringBuffer _buf = StringBuffer();

  void setStroke({double width = 0.4}) {
    _buf.writeln('${width.toStringAsFixed(2)} w');
  }

  void line(double x1, double y1, double x2, double y2) {
    _buf.writeln('${_n(x1)} ${_n(y1)} m ${_n(x2)} ${_n(y2)} l S');
  }

  void rect(double x, double y, double w, double h) {
    _buf.writeln('${_n(x)} ${_n(y)} ${_n(w)} ${_n(h)} re S');
  }

  void text(
    String raw, {
    required double x,
    required double y,
    required double size,
    bool bold = false,
  }) {
    final String s = _pdfEscape(_toWinAnsi(raw));
    _buf.writeln('BT');
    _buf.writeln('/${bold ? 'F2' : 'F1'} ${_n(size)} Tf');
    _buf.writeln('1 0 0 1 ${_n(x)} ${_n(y)} Tm');
    _buf.writeln('($s) Tj');
    _buf.writeln('ET');
  }

  List<int> streamBytes() => latin1.encode(_buf.toString());
}

String _n(double v) {
  if (v == v.roundToDouble()) return v.toInt().toString();
  return v.toStringAsFixed(2);
}

String _toWinAnsi(String input) {
  final StringBuffer b = StringBuffer();
  for (final int c in input.runes) {
    if (c == 0x2014 || c == 0x2013) {
      b.write('-');
    } else if (c == 0x2018 || c == 0x2019) {
      b.write("'");
    } else if (c == 0x201C || c == 0x201D) {
      b.write('"');
    } else if (c == 0x2022) {
      b.write('*');
    } else if (c == 0x00A0) {
      b.write(' ');
    } else if (c >= 0x20 && c <= 0x7E) {
      b.writeCharCode(c);
    } else if (c >= 0xA0 && c <= 0xFF) {
      b.writeCharCode(c);
    } else {
      b.write('?');
    }
  }
  return b.toString();
}

String _pdfEscape(String s) =>
    s.replaceAll(r'\', r'\\').replaceAll('(', r'\(').replaceAll(')', r'\)');

double _textWidth(String text, double size) {
  double w = 0;
  for (final int c in text.codeUnits) {
    if (c >= 48 && c <= 57) {
      w += 0.55;
    } else if (c >= 65 && c <= 90) {
      w += 0.72;
    } else if (c == 32) {
      w += 0.28;
    } else if (c == 46 || c == 44) {
      w += 0.28;
    } else {
      w += 0.52;
    }
  }
  return w * size;
}

List<String> _wrap(String text, double maxWidth, double size) {
  final String cleaned = text.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  final List<String> paragraphs = cleaned.split('\n');
  final List<String> lines = <String>[];
  for (final String para in paragraphs) {
    if (para.isEmpty) {
      lines.add('');
      continue;
    }
    final List<String> words = para.split(RegExp(r'\s+'));
    String current = '';
    for (final String word in words) {
      final String next = current.isEmpty ? word : '$current $word';
      if (_textWidth(next, size) <= maxWidth || current.isEmpty) {
        current = next;
      } else {
        lines.add(current);
        current = word;
      }
    }
    if (current.isNotEmpty) lines.add(current);
  }
  return lines.isEmpty ? <String>[''] : lines;
}

// --- Register layout --------------------------------------------------------

const List<String> _colHeaders = <String>[
  'ENTRY NO.',
  'NOTARIAL ACT',
  'DATE & TIME',
  'DOCUMENT TITLE',
  'PRINCIPAL(S) & ID',
  'SIG PRINCIPAL(S)',
  'WITNESS(ES) & ID',
  'SIG WITNESS(ES)',
  'FEES',
  'LOCATION',
  'MODE',
  "ENP'S REMARKS",
  'DOC REF / NRID',
  'PURPOSE',
  'DOC INFO',
  'STATUS',
];

const List<double> _colWeights = <double>[
  5.5,
  6.5,
  6.0,
  8.0,
  10.0,
  6.0,
  9.0,
  5.5,
  4.0,
  7.5,
  4.0,
  7.0,
  6.5,
  5.0,
  4.5,
  5.0,
];

class _RegisterPdfBuilder {
  _RegisterPdfBuilder({
    required this.acts,
    required this.profile,
    this.enfAccreditationNo,
    this.bookYearKey,
  });

  final List<EnbAct> acts;
  final EnbRegisterExportProfile profile;
  final String? enfAccreditationNo;
  final String? bookYearKey;

  static const double _headerFont = 7;
  static const double _cellFont = 5.2;
  static const double _titleFont = 11;
  static const double _lineH = 6.4;
  static const double _cellPad = 2;
  static const double _headerRowH = 28;

  Uint8List build() {
    final List<_PdfPage> pages = <_PdfPage>[];
    final List<double> colW = _columnWidths();
    final List<List<String>> rows = acts.map(_rowCells).toList();

    _PdfPage page = _PdfPage()..setStroke(width: 0.35);
    pages.add(page);
    double y = _pageH - _margin;
    int pageNo = 1;

    y = _drawTitleBlock(page, y);
    y -= 6;
    y = _drawTableHeader(page, y, colW);

    void newPage() {
      _drawPageNumber(page, pageNo);
      pageNo += 1;
      page = _PdfPage()..setStroke(width: 0.35);
      pages.add(page);
      y = _pageH - _margin;
      y = _drawTableHeader(page, y, colW);
    }

    if (rows.isEmpty) {
      final double emptyH = _lineH + _cellPad * 2;
      if (y - emptyH < _margin + 20) newPage();
      final List<List<String>> emptyWrapped = List<List<String>>.generate(
        _colHeaders.length,
        (_) => <String>['-'],
      );
      _drawRow(page, y, colW, emptyH, emptyWrapped);
      y -= emptyH;
    } else {
      for (final List<String> cells in rows) {
        final List<List<String>> wrapped = <List<String>>[
          for (int i = 0; i < cells.length; i++)
            _wrap(cells[i], colW[i] - _cellPad * 2, _cellFont),
        ];
        int maxLines = 1;
        for (final List<String> lines in wrapped) {
          if (lines.length > maxLines) maxLines = lines.length;
        }
        const int maxLinesPerRow = 18;
        if (maxLines > maxLinesPerRow) {
          for (int i = 0; i < wrapped.length; i++) {
            if (wrapped[i].length > maxLinesPerRow) {
              wrapped[i] = <String>[
                ...wrapped[i].take(maxLinesPerRow - 1),
                '...',
              ];
            }
          }
          maxLines = maxLinesPerRow;
        }
        final double rowH = maxLines * _lineH + _cellPad * 2;
        if (y - rowH < _margin + 20) newPage();
        _drawRow(page, y, colW, rowH, wrapped);
        y -= rowH;
      }
    }

    if (y < _margin + 36) {
      _drawPageNumber(page, pageNo);
      pageNo += 1;
      page = _PdfPage()..setStroke(width: 0.35);
      pages.add(page);
      y = _pageH - _margin;
    }
    _drawFooterMeta(page, y);
    _drawPageNumber(page, pageNo);

    return _savePdf(pages);
  }

  List<double> _columnWidths() {
    final double usable = _pageW - _margin * 2;
    final double sum = _colWeights.fold(0, (double a, double b) => a + b);
    return <double>[for (final double w in _colWeights) usable * w / sum];
  }

  double _drawTitleBlock(_PdfPage page, double top) {
    double y = top;
    final String enpName = profile.displayName;
    final String roll = _dash(profile.rollNumber);
    final String commission = _dash(profile.commissionNumber);
    final String start = _formatCommissionDate(profile.rollDate);
    final String end = _formatCommissionDate(profile.commissionExpiry);
    final String enf = (enfAccreditationNo?.trim().isNotEmpty ?? false)
        ? enfAccreditationNo!.trim()
        : '-';

    page.text(
      'ELECTRONIC NOTARIAL REGISTER',
      x: _margin,
      y: y - _titleFont,
      size: _titleFont,
      bold: true,
    );
    y -= _titleFont + 4;
    page.text(
      'Supreme Court of the Philippines - Electronic Notary Services',
      x: _margin,
      y: y - _headerFont,
      size: _headerFont,
      bold: true,
    );
    y -= _headerFont + 6;

    page.text(
      'ENP Name: $enpName',
      x: _margin,
      y: y - _headerFont,
      size: _headerFont,
    );
    page.text(
      'ENF Accreditation No. $enf',
      x: _pageW / 2,
      y: y - _headerFont,
      size: _headerFont,
    );
    y -= _headerFont + 2;
    page.text(
      'Roll Number: $roll',
      x: _margin,
      y: y - _headerFont,
      size: _headerFont,
    );
    page.text(
      'ENP Commission No.: $commission',
      x: _pageW / 2,
      y: y - _headerFont,
      size: _headerFont,
    );
    y -= _headerFont + 2;
    page.text(
      'Commissioning Validity: Start $start  End $end',
      x: _margin,
      y: y - _headerFont,
      size: _headerFont,
    );
    y -= _headerFont + 6;

    const String cert =
        'I certify that the instruments listed below were sworn to or acknowledged '
        'before me pursuant to the Rules on Electronic Notarization. I further certify '
        'to the accuracy and chronology of the entries in this Electronic Notarial Book, '
        'using the facility notario.ph.';
    for (final String line in _wrap(cert, _pageW - _margin * 2, _headerFont)) {
      page.text(line, x: _margin, y: y - _headerFont, size: _headerFont);
      y -= _headerFont + 1.5;
    }
    y -= 4;
    page.text(
      'DRAFT',
      x: _pageW - _margin - _textWidth('DRAFT', 9),
      y: top - 12,
      size: 9,
      bold: true,
    );
    return y;
  }

  double _drawTableHeader(_PdfPage page, double top, List<double> colW) {
    final double bottom = top - _headerRowH;
    double x = _margin;
    page.rect(_margin, bottom, _pageW - _margin * 2, _headerRowH);
    for (int i = 0; i < colW.length; i++) {
      final List<String> lines = _wrap(
        _colHeaders[i],
        colW[i] - _cellPad * 2,
        4.6,
      );
      double ty = top - _cellPad - 5;
      for (final String line in lines.take(4)) {
        page.text(line, x: x + _cellPad, y: ty - 4.6, size: 4.6, bold: true);
        ty -= 5.2;
      }
      x += colW[i];
      if (i < colW.length - 1) {
        page.line(x, top, x, bottom);
      }
    }
    return bottom;
  }

  void _drawRow(
    _PdfPage page,
    double top,
    List<double> colW,
    double rowH,
    List<List<String>> wrapped,
  ) {
    final double bottom = top - rowH;
    page.rect(_margin, bottom, _pageW - _margin * 2, rowH);
    double x = _margin;
    for (int i = 0; i < colW.length; i++) {
      double ty = top - _cellPad - 1;
      for (final String line in wrapped[i]) {
        page.text(
          line,
          x: x + _cellPad,
          y: ty - _cellFont,
          size: _cellFont,
        );
        ty -= _lineH;
      }
      x += colW[i];
      if (i < colW.length - 1) {
        page.line(x, top, x, bottom);
      }
    }
  }

  void _drawFooterMeta(_PdfPage page, double top) {
    final ({String pageNo, String bookMonthNo, String yearNo}) meta =
        _footerPageMeta(acts, bookYearKey);
    double y = top - 10;
    page.text(
      'Legend: auto-filled data (register) - ENP input where required',
      x: _margin,
      y: y - _headerFont,
      size: _headerFont,
    );
    y -= _headerFont + 8;
    page.text(
      'PAGE NO. ${meta.pageNo}    BOOK/MONTH NO. ${meta.bookMonthNo}    YEAR NO. ${meta.yearNo}',
      x: _margin,
      y: y - _headerFont,
      size: _headerFont,
      bold: true,
    );
  }

  void _drawPageNumber(_PdfPage page, int n) {
    final String label = 'Page $n';
    page.text(
      label,
      x: _pageW - _margin - _textWidth(label, 7),
      y: 10,
      size: 7,
    );
  }

  List<String> _rowCells(EnbAct a) {
    final List<String> pNames = a.principals
        .map((EnbParty p) => p.name.trim())
        .where((String n) => n.isNotEmpty)
        .toList();
    final String principals = a.principals
        .where((EnbParty p) => p.name.isNotEmpty)
        .map((EnbParty p) {
          final String addr = p.address ?? enbAddressMissing;
          final String id = idEvidenceLine(
            a.idEvidence,
            p.name,
            'principal',
            pNames,
          );
          return '${p.name}, $addr\n$id';
        })
        .join('\n');
    final List<String> wNames = a.witnesses
        .map((EnbParty p) => p.name.trim())
        .where((String n) => n.isNotEmpty)
        .toList();
    final String witnesses = a.witnesses
        .where((EnbParty p) => p.name.isNotEmpty)
        .map((EnbParty p) {
          final String addr = p.address ?? '-';
          final String id = idEvidenceLine(
            a.idEvidence,
            p.name,
            'witness',
            wNames,
          );
          return '${p.name}, $addr\n$id';
        })
        .join('\n');
    final String principalSigs = a.signatures
        .where((EnbSignature s) => s.signerRole != 'witness')
        .map((EnbSignature s) => s.signerName)
        .join('\n');
    final String witnessSigs = a.signatures
        .where((EnbSignature s) => s.signerRole == 'witness')
        .map((EnbSignature s) => s.signerName)
        .join('\n');
    final String fee = a.feeLabel == '—'
        ? '-'
        : (a.feePhp != null && a.feePhp! > 0 ? '${a.feePhp}' : a.feeLabel);
    final String location = a.location == enbPartiesInPhilippines
        ? enbPartiesInPhilippines
        : '$enbPartiesInPhilippines; ${a.location}';
    final String remarks = a.feeRemarks?.trim().isNotEmpty ?? false
        ? a.feeRemarks!.trim()
        : (a.isCompleted
              ? 'Completed'
              : (notCompletedReasons(a).isEmpty
                    ? '-'
                    : notCompletedReasons(a)));
    final String status = a.isVoid
        ? 'Void'
        : a.isIncomplete
        ? 'Incomplete'
        : a.isCancelled
        ? 'Cancelled'
        : 'Completed';

    return <String>[
      a.entryNo,
      scActLabel(a.actType),
      _formatShortDateTime(a.executedAt),
      a.title.isEmpty ? '-' : a.title,
      principals.isEmpty ? '-' : principals,
      principalSigs.isEmpty ? '-' : principalSigs,
      witnesses.isEmpty ? '-' : witnesses,
      witnessSigs.isEmpty ? '-' : witnessSigs,
      fee,
      location,
      notarizationMode(a.sessionMode),
      remarks,
      a.nrid,
      a.purposeOfNotarization ?? a.appointmentPurpose ?? '-',
      '-',
      status,
    ];
  }
}

({String pageNo, String bookMonthNo, String yearNo}) _footerPageMeta(
  List<EnbAct> acts,
  String? bookYearKey,
) {
  final EnbAct? ref = acts.isEmpty ? null : acts.first;
  int year;
  int month;
  if (bookYearKey != null && RegExp(r'^\d{4}-\d{2}$').hasMatch(bookYearKey)) {
    year = int.parse(bookYearKey.substring(0, 4));
    month = int.parse(bookYearKey.substring(5, 7));
  } else if (ref?.bookKey != null) {
    year = int.parse(ref!.bookKey!.substring(0, 4));
    month = int.parse(ref.bookKey!.substring(5, 7));
  } else {
    final DateTime manila = DateTime.now().toUtc().add(manilaOffset);
    year = manila.year;
    month = manila.month;
  }
  final String monthNo = month.toString().padLeft(2, '0');
  final String stored = ref?.bookNo?.trim() ?? '';
  final String bookNo = RegExp(r'^\d{1,2}$').hasMatch(stored)
      ? '${int.parse(stored)}'
      : '$month';
  final String page = (ref?.pageNo?.trim() ?? '001')
      .replaceAll(RegExp(r'\D'), '')
      .padLeft(3, '0');
  return (
    pageNo: page.isEmpty ? '001' : page.substring(page.length - 3),
    bookMonthNo: '$bookNo/$monthNo',
    yearNo: '$year',
  );
}

String _formatCommissionDate(String? iso) {
  if (iso == null || iso.trim().isEmpty) return '-';
  final DateTime? d = DateTime.tryParse(iso);
  if (d == null) return iso;
  final DateTime m = d.toUtc().add(manilaOffset);
  const List<String> months = <String>[
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return '${m.day.toString().padLeft(2, '0')} ${months[m.month - 1]} ${m.year}';
}

String _formatShortDateTime(String iso) {
  final DateTime? d = DateTime.tryParse(iso);
  if (d == null) return iso;
  final DateTime m = d.toUtc().add(manilaOffset);
  const List<String> months = <String>[
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  final String hh = m.hour.toString().padLeft(2, '0');
  final String mm = m.minute.toString().padLeft(2, '0');
  return '${m.day.toString().padLeft(2, '0')} ${months[m.month - 1]} ${m.year}\n$hh:$mm';
}

String _dash(String? v) => (v == null || v.trim().isEmpty) ? '-' : v.trim();
