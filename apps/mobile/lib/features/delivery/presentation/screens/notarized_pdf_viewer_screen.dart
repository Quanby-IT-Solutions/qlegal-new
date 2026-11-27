import 'package:flutter/material.dart';
import 'package:pdfrx/pdfrx.dart';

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
    this.password,
    this.notice,
  });

  /// A line under the title saying what the file is, when it is not the sealed copy
  /// (MQA-6 F3). Null for the notarized document itself.
  final String? notice;

  /// The app-private file written by the downloader.
  final String path;

  /// The document's own title, shown as the heading — a viewer that says "Document" gives
  /// a user with several notarized instruments no way to tell which one they opened.
  final String title;

  /// The sealed PDF's password, where the roster says it has one (`WN-262`).
  ///
  /// **Not optional in practice, and the reason this screen needed a second engine.** The
  /// notarized instrument is AES-256 encrypted with a real user password — `/V 5 /R 6` in
  /// its trailer — so a renderer handed only a path gets "incorrect password" and the
  /// screen can only report that the copy would not open. That is what it did: `pdfx`
  /// forwards a password on web and drops it on Android, where it borrows the platform's
  /// own PDF stack. `pdfrx` carries its own PDFium and takes one everywhere.
  ///
  /// Null for a document the roster reports as unprotected; the viewer then tries the
  /// empty password first, which is what `firstAttemptByEmptyPassword` already does.
  final String? password;

  final VoidCallback onBack;

  @override
  State<NotarizedPdfViewerScreen> createState() =>
      _NotarizedPdfViewerScreenState();
}

class _NotarizedPdfViewerScreenState extends State<NotarizedPdfViewerScreen> {
  /// Set when the renderer rejects the file. Nothing else sets it: a failed *fetch* never
  /// reaches this screen.
  bool _unreadable = false;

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
                    // **Stretched, so Back starts at the gutter** (MQA-13, `1109-04`).
                    // With `start` the column was as wide as its title, and the readable
                    // width centres it: Back sat wherever a centred title began.
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        QBackControl(
                          label: l10n.commonBack,
                          onPressed: widget.onBack,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Semantics(
                          header: true,
                          child: Text(
                            widget.title,
                            style: theme.textTheme.titleLarge,
                          ),
                        ),
                        if (widget.notice case final String notice) ...<Widget>[
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            notice,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ],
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
                      : PdfViewer.file(
                          widget.path,
                          key: const Key('notarized-pdf-canvas'),
                          // Asked for only after the empty password is tried, so an
                          // unprotected copy never needs one supplied.
                          passwordProvider: () => widget.password,
                          params: PdfViewerParams(
                            // Reported, never swallowed: a blank grey rectangle is the one
                            // outcome a user cannot act on. Deferred a frame because the
                            // builder runs during layout.
                            errorBannerBuilder:
                                (
                                  BuildContext context,
                                  Object error,
                                  StackTrace? stackTrace,
                                  PdfDocumentRef documentRef,
                                ) {
                                  WidgetsBinding.instance.addPostFrameCallback((
                                    _,
                                  ) {
                                    if (mounted) {
                                      setState(() => _unreadable = true);
                                    }
                                  });
                                  return const SizedBox.shrink();
                                },
                          ),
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
