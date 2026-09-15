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
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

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

/// Flutter's own clipboard.
class SystemClipboardWriter implements ClipboardWriter {
  const SystemClipboardWriter();

  @override
  Future<void> copy(String text) =>
      Clipboard.setData(ClipboardData(text: text));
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
    // Both report themselves unavailable rather than failing on tap. A control that
    // accepts a tap and then explains it cannot work is how a user decides the app is
    // broken; SF-08 asks for the reason up front instead.
    isDownloadAvailable: false,
    isShareAvailable: false,
    onDownload: () {},
    onShare: () {},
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

  @override
  Widget build(BuildContext context) {
    final ConnectivityMonitor connectivity = ref.watch(
      connectivityMonitorProvider,
    );
    final String? code = widget.document.verificationCode;

    return NotarizedDocumentScreen(
      document: widget.document,
      onBack: widget.onBack,
      isOffline: connectivity.isOffline,
      isDownloadAvailable: false,
      isShareAvailable: false,
      onDownload: () {},
      onShare: () {},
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
