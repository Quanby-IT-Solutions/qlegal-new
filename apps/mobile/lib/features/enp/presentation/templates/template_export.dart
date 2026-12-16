import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import 'package:mobile/features/enp/presentation/templates/template_model.dart';

/// Client-side export of a filled template (web `pdf-export.ts` for built-ins).
/// PDF and DOCX are built from the same [DocBlock] preview wording — no server render
/// exists for built-in templates.
class TemplateExportResult {
  const TemplateExportResult({required this.bytes, required this.fileName});
  final Uint8List bytes;
  final String fileName;
}

enum TemplateExportFormat { pdf, docx }

String _safeFileBase(String title) {
  final String cleaned = title
      .trim()
      .replaceAll(RegExp(r'[\\/:*?"<>|]'), '_')
      .replaceAll(RegExp(r'\s+'), '-');
  return cleaned.isEmpty ? 'template' : cleaned;
}

/// Lines of the document for export, including table rows as tab-separated cells.
List<String> documentExportLines(List<DocBlock> blocks) {
  final List<String> lines = <String>[];
  for (final DocBlock b in blocks) {
    if (b.style == DocStyle.spacer) {
      lines.add('');
      continue;
    }
    if (b.style == DocStyle.table && b.rows != null) {
      for (final DocRow row in b.rows!) {
        lines.add(
          row
              .map(
                (DocCell cell) => cell
                    .map(
                      (Seg s) => switch (s) {
                        TextSeg() => s.text,
                        FieldSeg() => s.shown,
                      },
                    )
                    .join(),
              )
              .join('\t'),
        );
      }
      lines.add('');
      continue;
    }
    final String text = b.segs
        .map(
          (Seg s) => switch (s) {
            TextSeg() => s.text,
            FieldSeg() => s.shown,
          },
        )
        .join();
    if (b.style == DocStyle.indent) {
      lines.add('    $text');
    } else if (b.style == DocStyle.item) {
      lines.add('  $text');
    } else {
      lines.add(text);
    }
  }
  return lines;
}

/// Builds a print-ready PDF from the document blocks (Helvetica, letter page).
Uint8List buildTemplatePdf(List<DocBlock> blocks) {
  final List<String> lines = documentExportLines(blocks);
  final StringBuffer content = StringBuffer('BT\n/F1 11 Tf\n14 TL\n72 720 Td\n');
  for (int i = 0; i < lines.length; i++) {
    if (i > 0) content.write('T*\n');
    content
      ..write('(')
      ..write(_pdfEscape(_fitPdfLine(lines[i])))
      ..write(') Tj\n');
  }
  content.write('ET');
  final List<int> stream = utf8.encode(content.toString());

  final List<List<int>> objects = <List<int>>[
    utf8.encode('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'),
    utf8.encode(
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    ),
    utf8.encode(
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] '
      '/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    ),
    <int>[
      ...utf8.encode('4 0 obj\n<< /Length ${stream.length} >>\nstream\n'),
      ...stream,
      ...utf8.encode('\nendstream\nendobj\n'),
    ],
    utf8.encode(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    ),
  ];

  final BytesBuilder out = BytesBuilder();
  out.add(utf8.encode('%PDF-1.4\n'));
  final List<int> offsets = <int>[0];
  for (final List<int> obj in objects) {
    offsets.add(out.length);
    out.add(obj);
  }
  final int xrefAt = out.length;
  final StringBuffer xref = StringBuffer('xref\n0 ${objects.length + 1}\n');
  xref.write('0000000000 65535 f \n');
  for (int i = 1; i <= objects.length; i++) {
    xref.write('${offsets[i].toString().padLeft(10, '0')} 00000 n \n');
  }
  xref
    ..write('trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n')
    ..write('startxref\n$xrefAt\n%%EOF\n');
  out.add(utf8.encode(xref.toString()));
  return out.toBytes();
}

String _pdfEscape(String s) => s
    .replaceAll(r'\', r'\\')
    .replaceAll('(', r'\(')
    .replaceAll(')', r'\)')
    .replaceAll('\r', ' ')
    .replaceAll('\n', ' ');

/// Keeps a line within a letter page content width for the simple PDF writer.
String _fitPdfLine(String line) {
  if (line.length <= 95) return line;
  return '${line.substring(0, 92)}...';
}

/// Minimal OOXML DOCX (stored ZIP entries) from the document wording.
Uint8List buildTemplateDocx(List<DocBlock> blocks) {
  final List<String> lines = documentExportLines(blocks);
  final StringBuffer body = StringBuffer();
  for (final String line in lines) {
    if (line.isEmpty) {
      body.write('<w:p><w:r><w:t></w:t></w:r></w:p>');
      continue;
    }
    body.write(
      '<w:p><w:r><w:t xml:space="preserve">${_xmlEscape(line)}</w:t></w:r></w:p>',
    );
  }
  final String documentXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
      '<w:body>$body<w:sectPr/></w:body></w:document>';

  const String contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      '<Default Extension="xml" ContentType="application/xml"/>'
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
      '</Types>';
  const String rels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
      '</Relationships>';
  const String docRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>';

  return _zipStore(<({String name, List<int> data})>[
    (name: '[Content_Types].xml', data: utf8.encode(contentTypes)),
    (name: '_rels/.rels', data: utf8.encode(rels)),
    (name: 'word/document.xml', data: utf8.encode(documentXml)),
    (name: 'word/_rels/document.xml.rels', data: utf8.encode(docRels)),
  ]);
}

String _xmlEscape(String s) => s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

/// ZIP with stored (uncompressed) entries — enough for a valid DOCX.
Uint8List _zipStore(List<({String name, List<int> data})> files) {
  final BytesBuilder out = BytesBuilder();
  final List<({int offset, int crc, int size, String name})> centrals =
      <({int offset, int crc, int size, String name})>[];

  for (final ({String name, List<int> data}) f in files) {
    final List<int> nameBytes = utf8.encode(f.name);
    final int crc = _crc32(f.data);
    final int offset = out.length;
    // local file header
    out
      ..add(<int>[0x50, 0x4b, 0x03, 0x04])
      ..add(_u16(20))
      ..add(_u16(0))
      ..add(_u16(0)) // store
      ..add(_u16(0))
      ..add(_u16(0))
      ..add(_u32(crc))
      ..add(_u32(f.data.length))
      ..add(_u32(f.data.length))
      ..add(_u16(nameBytes.length))
      ..add(_u16(0))
      ..add(nameBytes)
      ..add(f.data);
    centrals.add((
      offset: offset,
      crc: crc,
      size: f.data.length,
      name: f.name,
    ));
  }

  final int centralAt = out.length;
  for (final ({int offset, int crc, int size, String name}) c in centrals) {
    final List<int> nameBytes = utf8.encode(c.name);
    out
      ..add(<int>[0x50, 0x4b, 0x01, 0x02])
      ..add(_u16(20))
      ..add(_u16(20))
      ..add(_u16(0))
      ..add(_u16(0))
      ..add(_u16(0))
      ..add(_u16(0))
      ..add(_u32(c.crc))
      ..add(_u32(c.size))
      ..add(_u32(c.size))
      ..add(_u16(nameBytes.length))
      ..add(_u16(0))
      ..add(_u16(0))
      ..add(_u16(0))
      ..add(_u16(0))
      ..add(_u32(0))
      ..add(_u32(c.offset))
      ..add(nameBytes);
  }
  final int centralSize = out.length - centralAt;
  out
    ..add(<int>[0x50, 0x4b, 0x05, 0x06])
    ..add(_u16(0))
    ..add(_u16(0))
    ..add(_u16(centrals.length))
    ..add(_u16(centrals.length))
    ..add(_u32(centralSize))
    ..add(_u32(centralAt))
    ..add(_u16(0));
  return out.toBytes();
}

List<int> _u16(int v) => <int>[v & 0xff, (v >> 8) & 0xff];
List<int> _u32(int v) => <int>[
  v & 0xff,
  (v >> 8) & 0xff,
  (v >> 16) & 0xff,
  (v >> 24) & 0xff,
];

int _crc32(List<int> data) {
  int crc = 0xffffffff;
  for (final int b in data) {
    crc ^= b;
    for (int i = 0; i < 8; i++) {
      final bool bit = (crc & 1) != 0;
      crc = (crc >> 1) ^ (bit ? 0xedb88320 : 0);
    }
  }
  return crc ^ 0xffffffff;
}

Future<TemplateExportResult> exportTemplateDocument({
  required List<DocBlock> blocks,
  required String title,
  required TemplateExportFormat format,
}) async {
  final String base = _safeFileBase(title);
  final Uint8List bytes = format == TemplateExportFormat.pdf
      ? buildTemplatePdf(blocks)
      : buildTemplateDocx(blocks);
  final String fileName = format == TemplateExportFormat.pdf
      ? '$base.pdf'
      : '$base.docx';
  return TemplateExportResult(bytes: bytes, fileName: fileName);
}

/// Writes [bytes] under a temp path and opens the system share sheet (same pattern as
/// session recording download).
Future<String> shareExportedFile({
  required Uint8List bytes,
  required String fileName,
}) async {
  final Directory dir = await getTemporaryDirectory();
  final File file = File('${dir.path}/$fileName');
  await file.writeAsBytes(bytes, flush: true);
  await SharePlus.instance.share(
    ShareParams(files: <XFile>[XFile(file.path)]),
  );
  return file.path;
}

/// Writes the filled template as a PDF under temp and returns its path for Upload-for-client.
Future<({String name, String path})> writeFilledPdfTemp({
  required List<DocBlock> blocks,
  required String title,
}) async {
  final TemplateExportResult exported = await exportTemplateDocument(
    blocks: blocks,
    title: title,
    format: TemplateExportFormat.pdf,
  );
  final Directory dir = await getTemporaryDirectory();
  final File file = File('${dir.path}/${exported.fileName}');
  await file.writeAsBytes(exported.bytes, flush: true);
  return (name: exported.fileName, path: file.path);
}
