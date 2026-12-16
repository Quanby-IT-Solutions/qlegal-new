import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:path_provider/path_provider.dart';

import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/data/http_notarized_downloader.dart';
import 'package:mobile/features/delivery/data/delivery_store.dart';
import 'package:mobile/features/delivery/data/document_verifier.dart';
import 'package:mobile/features/delivery/data/enp_commission_verifier.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/presentation/create/enp_system_downloads.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

part 'delivery_route.g.dart';

/// The vault the delivery drawer sits in (SEC-05).
@Riverpod(keepAlive: true)
SecureKeyValueStore deliveryStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(qSecureStorage);

@Riverpod(keepAlive: true)
DeliveryStore deliveryStore(Ref ref) =>
    DeliveryStore(ref.watch(deliveryStorageProvider));

/// The registry check (FR-DEL-04). **A real client** — `POST /verify/document` is
/// anonymous, so `R-01` does not reach it.
@Riverpod(keepAlive: true)
DocumentVerifier documentVerifier(Ref ref) =>
    HttpDocumentVerifier(ref.watch(dioProvider));

/// The commission check behind the seal's own QR. Anonymous for the same reason the
/// document check is: the person holding a printed instrument is not signed in.
@Riverpod(keepAlive: true)
EnpCommissionVerifier enpCommissionVerifier(Ref ref) =>
    HttpEnpCommissionVerifier(ref.watch(dioProvider));

/// Saving the sealed PDF (WIR-20). Reachable because of BEN-1.
///
/// Writes into the **application support** directory rather than documents: on iOS the
/// documents directory is exposed to the Files app and included in iCloud backups, and a
/// notarised instrument belongs in neither (SEC-05).
@Riverpod(keepAlive: true)
NotarizedDocumentDownloader notarizedDocumentDownloader(Ref ref) =>
    HttpNotarizedDocumentDownloader(
      ref.watch(dioProvider),
      getApplicationSupportDirectory,
    );

/// The OS share sheet (WIR-20).
@Riverpod(keepAlive: true)
ShareSheet shareSheet(Ref ref) => const PlatformShareSheet();

/// The system clipboard (FR-DEL-04).
///
/// Unlike the other seams this one is genuinely available: `Clipboard` is in the Flutter
/// SDK and needs no plugin, no configuration and no session. Copying the verification code
/// therefore works today, which matters — with download and share unreachable, the code is
/// the only thing a user can actually pass to someone else.
@Riverpod(keepAlive: true)
ClipboardWriter clipboardWriter(Ref ref) => const SystemClipboardWriter();

/// The system clipboard, marked sensitive on Android (MQA-6, 10/29).
///
/// **Every copy, not only passwords.** Ten places copy a sealed document's password and
/// one copies a verification reference; Android 13 and up print a plain clip in the
/// keyboard's clipboard strip, so after "Copy password" the password sat in the next field
/// the user tapped, readable over their shoulder. Marking the clip sensitive hides that
/// preview; the paste itself still works. Doing it here covers all eleven and any later
/// one. Hiding a reference's preview costs nothing.
///
/// Falls back to Flutter's own clipboard where the channel is not there (iOS, an older
/// build): the copy must still happen.
class SystemClipboardWriter implements ClipboardWriter {
  const SystemClipboardWriter();

  static const MethodChannel _channel = MethodChannel(
    'ph.qlegal.mobile/clipboard',
  );

  @override
  Future<void> copy(String text) async {
    if (defaultTargetPlatform == TargetPlatform.android) {
      try {
        await _channel.invokeMethod<void>('copySensitive', <String, Object?>{
          'text': text,
        });
        return;
      } on MissingPluginException {
        // An older build: fall through to the plain copy.
      } on PlatformException {
        // The platform refused: fall through to the plain copy.
      }
    }
    await Clipboard.setData(ClipboardData(text: text));
  }
}

/// The delivered documents, readable offline (FR-DEL-05, NFR-OFF-04).
@Riverpod(keepAlive: true)
class DeliveredDocuments extends _$DeliveredDocuments {
  @override
  Future<List<NotarizedDocument>> build() async {
    final DeliveryStore store = ref.read(deliveryStoreProvider);
    // Expiry is applied before the list is served, not only when something is written —
    // a document that aged out while the app was closed must not reappear (SEC-05).
    await store.purgeExpired();
    return store.read();
  }

  Future<void> remember(NotarizedDocument document) async {
    final List<NotarizedDocument> current =
        state.value ?? const <NotarizedDocument>[];
    final List<NotarizedDocument> next = <NotarizedDocument>[
      for (final NotarizedDocument existing in current)
        if (existing.id != document.id) existing,
      document,
    ];
    state = AsyncValue<List<NotarizedDocument>>.data(next);
    await ref.read(deliveryStoreProvider).save(next);
  }
}

/// One document's verification state (FR-DEL-04).
@Riverpod(keepAlive: true)
class DocumentVerification extends _$DocumentVerification {
  @override
  VerificationResult? build(String code) => null;

  Future<void> check() async {
    state = null;
    state = await ref.read(documentVerifierProvider).verifyByCode(code);
  }
}

/// Annex A-2 screen 9, wired (DEL-1).
class CompletionRoute extends ConsumerWidget {
  const CompletionRoute({
    super.key,
    required this.onViewDocument,
    required this.onBackToHome,
  });

  final VoidCallback onViewDocument;
  final VoidCallback onBackToHome;

  @override
  Widget build(BuildContext context, WidgetRef ref) => CompletionScreen(
    onViewDocument: onViewDocument,
    onBackToHome: onBackToHome,
    // No Download or Share here: this direct-link route holds no document bytes, and the
    // pair used to be drawn permanently disabled. The in-session completion and the
    // ended-session lobby wire both for real.
  );
}

/// The notarized-document view, wired (DEL-1).
class NotarizedDocumentRoute extends ConsumerStatefulWidget {
  const NotarizedDocumentRoute({
    super.key,
    required this.document,
    required this.onBack,
  });

  final NotarizedDocument document;
  final VoidCallback onBack;

  @override
  ConsumerState<NotarizedDocumentRoute> createState() =>
      _NotarizedDocumentRouteState();
}

class _NotarizedDocumentRouteState
    extends ConsumerState<NotarizedDocumentRoute> {
  bool _justCopied = false;
  bool _isChecking = false;
  VerificationResult? _result;

  bool _isViewLoading = false;
  bool _isDownloadLoading = false;
  ({String title, String body})? _notice;

  /// The document as this route currently knows it — gains a `localPath` once fetched.
  late NotarizedDocument _document = widget.document;

  /// Fetches the sealed PDF unless a copy is already on disk.
  ///
  /// **One fetch behind all three controls.** View, Download and Share each need the same
  /// bytes, and the `425` wait is long enough that doing it once per button would have a
  /// user wait through it twice to read and then keep the same document.
  Future<NotarizedDocument?> _ensureSaved(AppL10n l10n) async {
    final String? existing = _document.localPath;
    if (existing != null && File(existing).existsSync()) return _document;

    try {
      final NotarizedDocument saved = await ref
          .read(notarizedDocumentDownloaderProvider)
          .download(_document);
      // Remembered so the copy survives leaving the screen, which is what makes it
      // readable offline (NFR-OFF-04).
      await ref.read(deliveredDocumentsProvider.notifier).remember(saved);
      if (mounted) setState(() => _document = saved);
      return saved;
    } on NotarizedPdfNotReady {
      // Not a failure: the act is done and the vault is still writing.
      if (mounted) {
        setState(
          () => _notice = (
            title: l10n.delNotReadyTitle,
            body: l10n.delNotReadyBody,
          ),
        );
      }
      return null;
    } on Object catch (error) {
      // `on Object`, then mapped — the shell rejects with a `DioException` carrying the
      // typed failure, so catching `QFailure` directly would catch nothing at all.
      // The shell's approved words, never the server's (FR-GEN-05).
      final FailureCopy copy = FailureCopy.of(l10n, FailureMapper.map(error));
      if (mounted) {
        setState(() => _notice = (title: copy.title, body: copy.body));
      }
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final ConnectivityMonitor connectivity = ref.watch(
      connectivityMonitorProvider,
    );
    final String? code = widget.document.verificationCode;

    return NotarizedDocumentScreen(
      document: _document,
      onBack: widget.onBack,
      isOffline: connectivity.isOffline,
      // **Both reachable now** (`WN-262`). These were false because `R-01` read the sealed
      // PDF as cookie-authenticated; the shell sends a bearer token, and the route answers
      // it. A seal that has not published yet is handled by waiting, not by refusing here.
      isDownloadAvailable: true,
      isShareAvailable: true,
      isViewLoading: _isViewLoading,
      isDownloadLoading: _isDownloadLoading,
      notice: _notice,
      onView: () async {
        final AppL10n l10n = context.l10n;
        setState(() {
          _isViewLoading = true;
          // The previous notice is cleared on a fresh attempt: "still being prepared" left
          // on screen beside a document that just opened is stale by one press.
          _notice = null;
        });
        final NotarizedDocument? saved = await _ensureSaved(l10n);
        if (!mounted) return;
        setState(() => _isViewLoading = false);
        final String? path = saved?.localPath;
        if (path == null) return;
        if (!context.mounted) return;
        await Navigator.of(context).push(
          QPage.imperative<void>(
            builder: (BuildContext context) => NotarizedPdfViewerScreen(
              path: path,
              title: saved!.title,
              onBack: () => Navigator.of(context).pop(),
            ),
          ),
        );
      },
      onDownload: () async {
        final AppL10n l10n = context.l10n;
        setState(() {
          _isDownloadLoading = true;
          _notice = null;
        });
        final NotarizedDocument? saved = await _ensureSaved(l10n);
        if (!mounted) return;
        if (saved?.localPath == null) {
          setState(() => _isDownloadLoading = false);
          return;
        }
        // Also publish to the system Downloads folder (Android MediaStore) and say
        // where it landed — app-private storage alone is not browsable on Android.
        try {
          final List<int> bytes = await File(saved!.localPath!).readAsBytes();
          final String fileName =
              saved.localPath!.split(Platform.pathSeparator).last;
          final EnpSavedDownload published = await enpSaveToSystemDownloads(
            bytes: bytes,
            fileName: fileName.isEmpty ? '${saved.title}.pdf' : fileName,
            l10n: l10n,
          );
          if (!mounted) return;
          setState(() {
            _isDownloadLoading = false;
            _notice = (
              title: l10n.delSavedConfirmation,
              body: published.message,
            );
          });
        } on Object {
          if (!mounted) return;
          setState(() {
            _isDownloadLoading = false;
            _notice = (
              title: l10n.delSavedConfirmation,
              body: l10n.delSavedBody,
            );
          });
        }
      },
      onShare: () async {
        final AppL10n l10n = context.l10n;
        setState(() => _notice = null);
        final NotarizedDocument? saved = await _ensureSaved(l10n);
        final String? path = saved?.localPath;
        if (path == null) return;
        // The sheet's own outcome is deliberately not reported: a user who dismissed it has
        // not shared anything, and saying otherwise would claim an outcome we did not see.
        await ref.read(shareSheetProvider).shareFile(path, title: saved!.title);
      },
      justCopied: _justCopied,
      isChecking: _isChecking,
      verification: _result,
      onCopyCode: () async {
        if (code == null) return;
        await ref.read(clipboardWriterProvider).copy(code);
        if (!mounted) return;
        setState(() => _justCopied = true);
      },
      onCheckNow: () async {
        if (code == null) return;
        setState(() {
          _isChecking = true;
          // The previous verdict is cleared before the new check. Leaving "Confirmed
          // notarized" on screen while a re-check runs would show an answer that is no
          // longer being claimed.
          _result = null;
        });
        final VerificationResult result = await ref
            .read(documentVerifierProvider)
            .verifyByCode(code);
        if (!mounted) return;
        setState(() {
          _isChecking = false;
          _result = result;
        });
      },
    );
  }
}

/// Resolves which document to show when the route was entered without one (FR-NOT-03).
///
/// A tapped notification cannot carry an object across a cold start, so the deep link
/// names the screen and this resolves the subject: the most recently delivered document.
/// **Never invents one** — with nothing delivered it hands control back rather than drawing
/// an empty notarial record, which would be a document that does not exist.
class NotarizedDocumentLanding extends ConsumerWidget {
  const NotarizedDocumentLanding({
    super.key,
    required this.onBack,
    this.document,
  });

  /// Supplied when the user came from the completion screen; absent on a deep link.
  final NotarizedDocument? document;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final NotarizedDocument? direct = document;
    if (direct != null) {
      return NotarizedDocumentRoute(document: direct, onBack: onBack);
    }

    return ref
        .watch(deliveredDocumentsProvider)
        .when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (Object error, StackTrace stack) => QErrorView(
            failure: FailureMapper.map(error),
            onRetry: () => ref.invalidate(deliveredDocumentsProvider),
            // SF-26: without an alternative this asserts on every `alternative` recovery,
            // which includes a plain offline load.
            alternativeLabel: context.l10n.commonBack,
            onAlternative: onBack,
          ),
          data: (List<NotarizedDocument> documents) => documents.isEmpty
              ? _NothingDelivered(onBack: onBack)
              : NotarizedDocumentRoute(
                  document: documents.last,
                  onBack: onBack,
                ),
        );
  }
}

class _NothingDelivered extends StatelessWidget {
  const _NothingDelivered({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Material(
      type: MaterialType.transparency,
      child: SafeArea(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              QBackControl(label: l10n.commonBack, onPressed: onBack),
              const SizedBox(height: AppSpacing.md),
              // Reuses DOC-2's empty-list copy rather than authoring a second sentence for
              // the same situation: the user has no finished documents yet.
              QGuidanceSlot(
                title: l10n.docListEmptyTitle,
                message: l10n.docListEmptyBody,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
