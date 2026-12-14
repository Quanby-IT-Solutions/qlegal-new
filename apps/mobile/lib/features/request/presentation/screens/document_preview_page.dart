import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:pdfrx/pdfrx.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/documents/data/document_file_reader.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/services/api/api_client.dart';

/// VD-29 v6 — one uploaded document, opened from the eye on its card: a back button, the
/// PDF or image itself, and the file's name, size and purpose.
class DocumentPreviewPage extends ConsumerStatefulWidget {
  const DocumentPreviewPage({super.key, required this.document});

  final RequestDocument document;

  @override
  ConsumerState<DocumentPreviewPage> createState() =>
      _DocumentPreviewPageState();
}

class _DocumentPreviewPageState extends ConsumerState<DocumentPreviewPage> {
  late final Future<Uint8List> _bytes = _load();
  String? _pdfPath;

  Future<Uint8List> _load() async {
    final List<int> bytes = await DocumentFileReader(
      ref.read(dioProvider),
    ).bytes(widget.document.fileObjectIds.first);
    final Uint8List data = Uint8List.fromList(bytes);
    if (_isPdf(data)) {
      final Directory dir = await getTemporaryDirectory();
      final File file = File(
        '${dir.path}/vd29-preview-${widget.document.fileObjectIds.first}.pdf',
      );
      await file.writeAsBytes(data, flush: true);
      _pdfPath = file.path;
    }
    return data;
  }

  static bool _isPdf(Uint8List data) =>
      data.length >= 4 &&
      data[0] == 0x25 &&
      data[1] == 0x50 &&
      data[2] == 0x44 &&
      data[3] == 0x46;

  @override
  void dispose() {
    final String? path = _pdfPath;
    if (path != null) {
      File(path).delete().ignore();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final RequestDocument document = widget.document;
    final String purpose = document.purpose.trim();
    return Scaffold(
      key: const Key('document-preview-page'),
      backgroundColor: AppPalette.white,
      appBar: AppBar(
        backgroundColor: AppPalette.white,
        leading: IconButton(
          key: const Key('document-preview-back'),
          tooltip: l10n.commonBack,
          icon: const Icon(Icons.arrow_back),
          onPressed: () => Navigator.of(context).maybePop(),
        ),
        title: Text(
          document.title,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
      body: Column(
        children: <Widget>[
          Expanded(
            child: FutureBuilder<Uint8List>(
              future: _bytes,
              builder: (BuildContext context, AsyncSnapshot<Uint8List> snap) {
                if (snap.hasError) {
                  return Center(
                    key: const Key('document-preview-error'),
                    child: Text(l10n.documentPreviewUnavailable),
                  );
                }
                final Uint8List? data = snap.data;
                if (data == null) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (_pdfPath case final String path) {
                  return PdfViewer.file(
                    path,
                    key: const Key('document-preview-pdf'),
                  );
                }
                return InteractiveViewer(
                  child: Center(
                    child: Image.memory(
                      data,
                      key: const Key('document-preview-image'),
                      errorBuilder: (_, _, _) =>
                          Text(l10n.documentPreviewUnavailable),
                    ),
                  ),
                );
              },
            ),
          ),
          SafeArea(
            top: false,
            child: Container(
              key: const Key('document-preview-details'),
              width: double.infinity,
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    document.title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  if (document.sizeBytes > 0)
                    Text(
                      PhFormats.fileSize(document.sizeBytes),
                      style: theme.textTheme.bodySmall,
                    ),
                  Text(
                    '${l10n.reqDocumentPurposeLabel}: '
                    '${purpose.isEmpty ? l10n.documentPreviewNoPurpose : purpose}',
                    key: const Key('document-preview-purpose'),
                    style: theme.textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
