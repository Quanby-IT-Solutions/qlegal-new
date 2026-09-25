import 'package:flutter/material.dart';
import 'package:pdfx/pdfx.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Reads the sealed PDF, in the app (DEL-1, FR-DEL-02, `WN-262`).
///
/// **Web opens the notarized PDF in its own tab; this is the phone's equivalent.** The
/// alternative — handing the file to whatever PDF app the device has — would put a
/// notarial instrument outside the app, and every claim SEC-06 makes about the
/// `document_preview` surface is only true while we are the ones drawing it. That is why
/// this renders rather than launches.
///
/// It takes a **path**, not bytes and not a URL: the fetch, the `425` wait and the `%PDF`
/// check all happened in `HttpNotarizedDocumentDownloader` before anything was written, so
/// a file that exists here is already known to be a real PDF. Nothing in this screen can
/// decide a document is unreadable — it can only report that the renderer refused it.
class NotarizedPdfViewerScreen extends StatefulWidget {
  const NotarizedPdfViewerScreen({
    super.key,
    required this.path,
    required this.title,
    required this.onBack,
  });

  /// The app-private file written by the downloader.
  final String path;

  /// The document's own title, shown as the heading — a viewer that says "Document" gives
  /// a user with several notarized instruments no way to tell which one they opened.
  final String title;

  final VoidCallback onBack;

  @override
  State<NotarizedPdfViewerScreen> createState() => _NotarizedPdfViewerScreenState();
}

class _NotarizedPdfViewerScreenState extends State<NotarizedPdfViewerScreen> {
  late final PdfControllerPinch _controller = PdfControllerPinch(
    document: PdfDocument.openFile(widget.path),
  );

  /// Set when the renderer rejects the file. Nothing else sets it: a failed *fetch* never
  /// reaches this screen.
  bool _unreadable = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);

    return QAnalyticsStep(
      flow: 'delivery',
      step: 'notarized_pdf_viewer',
      index: 1,
      count: 1,
      // The whole surface, not just the page canvas: the heading names the instrument, and
      // a screenshot of that is still a screenshot of somebody's legal document.
      child: QProtectedSurface(
        surfaceId: 'document_preview',
        child: Material(
          type: MaterialType.transparency,
          child: SafeArea(
            bottom: false,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Padding(
                  padding: AppLayout.pagePadding,
                  child: QReadableWidth(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        QBackControl(label: l10n.commonBack, onPressed: widget.onBack),
                        const SizedBox(height: AppSpacing.xs),
                        Semantics(
                          header: true,
                          child: Text(widget.title, style: theme.textTheme.titleLarge),
                        ),
                      ],
                    ),
                  ),
                ),
                Expanded(
                  child: _unreadable
                      ? Padding(
                          padding: AppLayout.pagePadding,
                          child: QReadableWidth(
                            child: QGuidanceSlot(
                              title: l10n.delViewerUnreadableTitle,
                              message: l10n.delViewerUnreadableBody,
                            ),
                          ),
                        )
                      : PdfViewPinch(
                          key: const Key('notarized-pdf-canvas'),
                          controller: _controller,
                          onDocumentError: (Object _) {
                            // Reported, never swallowed: a blank grey rectangle is the one
                            // outcome a user cannot act on.
                            if (mounted) setState(() => _unreadable = true);
                          },
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
