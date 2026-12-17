import 'package:mobile/features/home/presentation/screens/home_route.dart'
    show startRequest;
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/documents/presentation/widgets/appointment_documents_sheet.dart';
import 'package:mobile/features/documents/data/document_file_reader.dart';
import 'package:mobile/services/api/api_client.dart';
import 'dart:io';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/data/device_downloads.dart';
import 'package:mobile/features/documents/data/document_list_cache.dart';
import 'package:mobile/features/documents/data/saved_document_store.dart';
import 'package:mobile/features/documents/domain/document_file_name.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/data/resumable_uploader.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/client_requests_screen.dart';
import 'package:mobile/features/documents/presentation/screens/requests_history_screen.dart';
import 'package:mobile/features/home/data/client_directory.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart'
    show EnpRecordDetailScreen;
import 'package:mobile/features/session/data/ien_session_entry.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/session/data/pending_ien_signing_client.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/features/session/presentation/widgets/refresh_signings_on_resume.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

part 'document_list_route.g.dart';

/// The vault the cached list sits in. Its own provider so tests can substitute one and so
/// the namespace separation from AUTH-1's `auth_` keys stays visible (SEC-02).
@Riverpod(keepAlive: true)
SecureKeyValueStore documentCacheStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(qSecureStorage);

/// Where documents are read from (WIR-13). The union of appointments and quicksign
/// projects — neither route alone answers "what have I sent you?".
@Riverpod(keepAlive: true)
DocumentSource documentSource(Ref ref) => HttpDocumentSource(
  ref.watch(dioProvider),
  viewerId: () => ref.read(currentUserProvider)?.id,
);

/// Opening a pure in-person appointment, which has no meeting (NPR-3).
///
/// Composed from the two clients that already exist rather than a third transport: the
/// reader answers what the appointment is and which document it booked, and the QSIGN
/// page addresses turn that into the signer's page.
@Riverpod(keepAlive: true)
IenSessionEntry ienSessionEntry(Ref ref) => IenSessionEntry(
  reader: ref.watch(ienSigningReaderProvider),
  pages: ref.watch(qsignPagesProvider),
);

/// The upload transport (WIR-12, then BEN-5).
///
/// **Resumable now.** WIR-12 wired the single-shot route because that was the only one
/// there was, and DOC-1's manager passed an offset that was ignored (`WN-042`). BEN-5
/// added the chunked route set, so an interrupted upload continues from what the server
/// actually holds rather than starting again.
@Riverpod(keepAlive: true)
DocumentUploader documentUploader(Ref ref) =>
    ResumableDocumentUploader(ref.watch(dioProvider));

/// DOC-1's upload manager, finally constructed.
///
/// It was built at DOC-1 and never wired, because the uploader it needs refused — the same
/// shape as WIR-1's notary directory: a screen whose other states had never rendered. One
/// manager app-wide, so a queued upload survives leaving the screen that started it.
@Riverpod(keepAlive: true)
UploadManager uploadManager(Ref ref) {
  final UploadManager manager = UploadManager(
    uploader: ref.watch(documentUploaderProvider),
    connectivity: ref.watch(connectivityMonitorProvider),
  );
  ref.onDispose(manager.dispose);
  return manager;
}

@Riverpod(keepAlive: true)
DocumentListCache documentListCache(Ref ref) =>
    DocumentListCache(ref.watch(documentCacheStorageProvider));

/// Which documents are already on the phone, so they open offline (MQA-6 F1). The same
/// vault drawer as the list, under its own prefix.
@Riverpod(keepAlive: true)
SavedDocumentStore savedDocumentStore(Ref ref) =>
    SavedDocumentStore(ref.watch(documentCacheStorageProvider));

/// The list, from the server when it can be reached and from the cache otherwise
/// (FR-DOC-09, NFR-OFF-04).
///
/// **The cache is read first, always.** Waiting for a network round trip before showing
/// anything means a spinner on every launch, and on a slow connection that spinner *is*
/// the offline experience. The cached rows appear immediately, marked stale; the server's
/// answer replaces them when it arrives.
@Riverpod(keepAlive: true)
class DocumentListController extends _$DocumentListController {
  @override
  Future<DocumentList> build() async {
    final DocumentList? cached = await ref
        .read(documentListCacheProvider)
        .read();

    // No cache and no transport: an empty list is *not* the answer. "No documents yet"
    // shown to someone who has simply never been online is a confident lie, so the list
    // is empty-and-stale, which renders the offline notice rather than the empty state.
    // WIR-13 — the server's list replaces the cache when it produces something, and is
    // fetched **after** the cache is returned so the screen never waits on a round trip
    // (FR-DOC-09). A failed fetch leaves the cached rows exactly as they were.
    unawaited(refresh());

    // **The connection coming back is a reason to ask again** (MQA-3, 10/29). Otherwise a
    // list that went stale while offline kept its "You're offline" card on a phone that
    // was online again, until the user found Try again. Only a stale list asks: a fresh
    // one has nothing the server would change because the banner blinked.
    ref.listen<ConnectivityStatus>(connectivityStatusControllerProvider, (
      ConnectivityStatus? previous,
      ConnectivityStatus next,
    ) {
      final bool returned = (previous?.isOffline ?? false) && !next.isOffline;
      if (returned && (state.value?.isStale ?? false)) unawaited(refresh());
    });

    return cached ??
        const DocumentList(documents: <DocumentSummary>[], isStale: true);
  }

  /// Fetches from the server and replaces the cache.
  ///
  /// **A fetch that produced nothing does not replace anything.** Both halves of the source
  /// fail independently, so an empty result can mean "you have no documents" or "both
  /// requests failed" — and overwriting a good cache with the second would delete the
  /// user's list from the screen they are looking at.
  ///
  /// **Keeping the rows is not the same as keeping the claim** (QA-DOC-2 F2). Guarding the
  /// rows was right and stays; what went with them was `isStale`, the one field whose job
  /// is to say the list may be out of date. `isStale` is set in exactly four places, and
  /// the only one that can fire while the app is open is `HttpDocumentSource` reporting
  /// that every source failed — which is precisely the answer this branch discarded. So a
  /// connection lost with the list on screen left it looking freshly fetched: no "last
  /// updated" anywhere, on the Documents tab or on Home, which reads the same flag
  /// (`home_route.dart`, QA-HOME-1 AC3). Watched on a real phone at 14:55, pulling to
  /// refresh in airplane mode.
  Future<void> refresh() async {
    // PAL-111: an unconfirmed address is refused every document route with a 403, so the
    // fetch is not made. The cached rows (none, for an account that has never been
    // allowed to list) stay as they are, and the next refresh after the address is
    // confirmed asks as normal. Read, not watched: this is an action, and the profile
    // arriving later must not rebuild the controller mid-fetch.
    if (ref.read(isEmailUnconfirmedProvider)) return;
    final DocumentList fresh = await ref.read(documentSourceProvider).fetch();
    if (fresh.documents.isEmpty &&
        (state.value?.documents.isNotEmpty ?? false)) {
      // **Only the source gets to say the fetch failed.** An empty result is ambiguous on
      // the rows alone, which is why `_safely` reports it: `isStale` distinguishes "every
      // route failed" from "the server says you have none". Marking the list stale on the
      // second would put a "saved earlier" notice over a list the server had just
      // confirmed.
      final DocumentList current = state.value!;
      // **Rows the server says are not this viewer's do go**, or a notary whose whole
      // cached list was the open pool would keep it.
      final List<DocumentSummary> held = <DocumentSummary>[
        for (final DocumentSummary d in current.documents)
          if (!fresh.withheldIds.contains(d.id)) d,
      ];
      if (held.length != current.documents.length) {
        final DocumentList next = held.isEmpty
            ? fresh
            : DocumentList(
                documents: held,
                retrievedAt: current.retrievedAt,
                isStale: fresh.isStale,
              );
        state = AsyncData<DocumentList>(next);
        await ref.read(documentListCacheProvider).save(next);
        return;
      }
      if (fresh.isStale && !current.isStale) {
        state = AsyncData<DocumentList>(
          DocumentList(
            documents: current.documents,
            // The last time the server actually answered, which is what the notice reads
            // to say how old these rows are. `fresh.retrievedAt` is null here by design.
            retrievedAt: current.retrievedAt,
            isStale: true,
          ),
        );
      }
      return;
    }
    state = AsyncValue<DocumentList>.data(fresh);
    await ref.read(documentListCacheProvider).save(fresh);
  }

  /// Removes a document from the list. Called **only** after SF-24's confirmation.
  Future<void> remove(String id) async {
    final DocumentList? current = state.value;
    if (current == null) return;

    final DocumentList next = DocumentList(
      documents: current.documents
          .where((DocumentSummary d) => d.id != id)
          .toList(),
      retrievedAt: current.retrievedAt,
      isStale: current.isStale,
    );
    state = AsyncData(next);
    await ref.read(documentListCacheProvider).save(next);
  }

  /// Records what the server said, and caches it for the next launch.
  Future<void> accept(List<DocumentSummary> documents) async {
    final DocumentList list = DocumentList(
      documents: documents,
      retrievedAt: DateTime.now(),
    );
    await ref.read(documentListCacheProvider).save(list);
    state = AsyncData(list);
  }
}

/// The Documents tab (NAV-1's second destination).
class DocumentListRoute extends ConsumerWidget {
  const DocumentListRoute({super.key, required this.onGetHelp});

  final VoidCallback onGetHelp;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<DocumentList> list = ref.watch(
      documentListControllerProvider,
    );

    // Client redesign: a client's Requests tab is its own page. An ENP keeps the list
    // below, which carries the notary's rows and upload action.
    if (ref.watch(currentProfileProvider).value?.isEnp != true) {
      return _clientRequests(context, ref, list);
    }

    return list.when(
      // FR-GEN-09 — never an unexplained blank, even for the moment a vault read takes.
      loading: () => QLoadingView.standard(context),
      error: (Object _, StackTrace _) => const DocumentListScreen(
        // A failed cache read is not a failed list: the user has no documents *that we
        // know of*, which is the stale-empty state rather than an error surface.
        list: DocumentList(documents: <DocumentSummary>[], isStale: true),
        onOpen: _ignore,
        onGetHelp: _ignore,
      ),
      data: (DocumentList value) {
        final bool isEnp =
            ref.watch(currentProfileProvider).value?.isEnp == true;
        // R-20: ENP opens Transactions from More — Back + "Transactions" title.
        // N-14: Navigator.pop covers root-pushed Transactions from ENP More.
        final VoidCallback? onBack = isEnp
            ? () {
                final NavigatorState nav = Navigator.of(context);
                if (nav.canPop()) {
                  nav.pop();
                  return;
                }
                context.go(AppRoutes.others);
              }
            : null;
        return RefreshSigningsOnResume(
          child: DocumentListScreen(
            list: value,
            connectionNoticeShown: ref
                .watch(connectivityStatusControllerProvider)
                .isOffline,
            viewerUserId: ref.watch(currentUserProvider)?.id,
            pendingSignings:
                ref.watch(pendingIenSigningsProvider).value ??
                const <PendingIenSigning>[],
            // Returned, not `unawaited`: see Home's copy of this row. The `Future` is what
            // keeps a second tap from pushing a second signing screen.
            onSignPending: (PendingIenSigning item) => openAppointmentSigning(
              context,
              ref,
              item.appointmentId,
              documentFileId: item.documentFileId,
              role: item.role.wireName,
            ),
            // The code on the notary's screen is the client's main way in (IEN-5).
            onScanNotaryCode: () => context.push(AppRoutes.scan),
            onStartRequest: () => startRequest(
              context,
              ref,
              isVerified:
                  ref
                      .read(currentProfileProvider)
                      .value
                      ?.identityStatus
                      .isVerified ??
                  false,
            ),
            uploadForYourself: isEnp,
            onBack: onBack,
            pageTitle: isEnp ? context.l10n.enpMoreTransactions : null,
            // The header the reference sheet draws. **Settings, not a fifth tab** — Annex A-2's
            // four-destination bar is binding under DES-01 and has no Profile destination, so
            // the avatar reaches SET-1 the same way the home dashboard's gear does (`WN-059`).
            // No bell (`NPH-UI-5`): Notifications is a tab of its own one thumb away, and
            // the other tabs' headers carry only the avatar.
            onOpenProfile: onBack == null
                ? () => context.push(AppRoutes.settings)
                : null,
            initials: onBack == null
                ? QScreenHeader.initialsFrom(
                    ref.watch(currentProfileProvider).value?.name,
                  )
                : null,
            // **The refetch the tabs used to get by accident** (`WN-183`). `WN-161` keeps each
            // tab alive, which removed the rebuild that happened to refetch on every switch;
            // this is the deliberate replacement.
            onRefresh: () async {
              ref.invalidate(pendingIenSigningsProvider);
              await ref.read(documentListControllerProvider.notifier).refresh();
            },
            // **`async`, and every branch awaited** — reported from a device: "i clicked
            // many times the documents". The rows are `QCard`s and so run through
            // `QSingleTap`, but this handler was a block body that dropped all four of its
            // futures (two bare `context.push` calls and an `unawaited`), and a void body
            // gives the guard nothing to wait on. Each tap pushed another screen, each
            // needing its own Back. Awaiting `push` holds the row for exactly as long as
            // the screen it opened is on top, which is the window a second tap lands in.
            onOpen: (DocumentSummary document) =>
                openRow(context, ref, document),
            onGetHelp: (DocumentSummary _) => onGetHelp(),
          ),
        );
      },
    );
  }

  /// The client's Requests page (client redesign): the shared top bar, search, the
  /// filter sheet, the Notarization | Consultation tab and compact cards. A row opens
  /// exactly as the old list's did.
  Widget _clientRequests(
    BuildContext context,
    WidgetRef ref,
    AsyncValue<DocumentList> list,
  ) {
    // The notary's photo comes from the directory; the appointment list sends only
    // their name.
    final List<NotaryOption> people =
        ref.watch(homeDirectoryProvider).value ?? const <NotaryOption>[];
    return RefreshSigningsOnResume(
      child: ClientRequestsScreen(
        list:
            list.value ??
            // A failed cache read is not a failed list: the stale-empty state.
            (list.hasError
                ? const DocumentList(
                    documents: <DocumentSummary>[],
                    isStale: true,
                  )
                : const DocumentList.empty()),
        loading: list.isLoading && !list.hasValue,
        connectionNoticeShown: ref
            .watch(connectivityStatusControllerProvider)
            .isOffline,
        notaries: <String, NotaryOption>{
          for (final NotaryOption p in people) p.id: p,
        },
        onScanQr: () => context.push(AppRoutes.scan),
        onOpenNotifications: () async => context.go(AppRoutes.notifications),
        unreadNotifications: ref.watch(
          notificationCentreProvider.select(
            (AsyncValue<NotificationInbox> inbox) =>
                inbox.value?.unreadCount ?? 0,
          ),
        ),
        onRefresh: () async {
          ref.invalidate(pendingIenSigningsProvider);
          ref.invalidate(homeDirectoryProvider);
          await ref.read(documentListControllerProvider.notifier).refresh();
        },
        onOpen: (DocumentSummary document) => openRow(context, ref, document),
        onGetHelp: (DocumentSummary _) => onGetHelp(),
        onOpenHistory: () => Navigator.of(context).push<void>(
          QPage.imperative<void>(
            builder: (_) => _RequestsHistoryRoute(
              onOpen: (DocumentSummary document) =>
                  openRow(context, ref, document),
              onGetHelp: () => onGetHelp(),
            ),
          ),
        ),
      ),
    );
  }


  /// Opens what a request row is about: its quote, its offers, its live session or
  /// the document itself.
  ///
  /// **Shared with Home's cards** (2026-11-02). Home's "Join now" card used to drop the
  /// request it showed and switch to this tab, landing on whatever screen the tab last
  /// had open, once the Verify screen of a different document. Both now open the same
  /// place for the same request.
  Future<void> openRow(
    BuildContext context,
    WidgetRef ref,
    DocumentSummary document,
  ) async {
    if (document.notaryStatus != null) {
      await _openAsNotary(context, ref, document);
      return;
    }
    // **A quote is not a preview** (`WN-179`). Every other row opens DOC-3's viewer;
    // a quoted row opens the price, because that is the thing the row is telling the
    // user about and the only reason it asked to be tapped.
    if (document.status == PlainStatus.quoteReady) {
      await context.push(AppRoutes.requestQuoteFor(document.id));
      return;
    }
    // **Offers are compared before a price exists.** The same reasoning as the line
    // above — the row is telling the user about a decision, so it opens that
    // decision — but the pool has several prices and no quote yet, so the
    // destination is the list rather than the quote screen.
    if (document.status == PlainStatus.offersReady) {
      await context.push(AppRoutes.requestOffersFor(document.id));
      return;
    }
    // **The session is running now** (`WN-190`). Opening DOC-3's viewer here shows
    // the user their own document while the notary sits in an empty room.
    //
    // **Which destination is the server's to decide** (NPR-3). This sent every live
    // row to the LiveKit lobby, including a pure in-person notarisation that has no
    // room to open — so the client stood in an empty video call while their notary
    // waited in an office. `AppointmentEntry` applies the contract's own branch:
    // `sessionUsesVideoMeeting` goes to the lobby, `sessionIsInPersonOnly` goes to
    // IEN signing, and an unstated mode opens neither.
    if (document.status == PlainStatus.sessionLive) {
      await _openLiveSession(context, ref, document);
      return;
    }
    await _openDocument(context, ref, document);
  }

  /// A row the viewer notarizes opens the ENP's screens: the review or appointment
  /// detail, never the client's quote, offers, signing or withdraw. A notarized one
  /// keeps the preview, which is where its sealed file is read and saved.
  Future<void> _openAsNotary(
    BuildContext context,
    WidgetRef ref,
    DocumentSummary document,
  ) async {
    final bool review = document.kind == DocumentRowKind.reviewRequest;
    if (!review &&
        (document.status == PlainStatus.notarized ||
            document.status == PlainStatus.sessionEndedUnnotarized)) {
      await _openDocument(context, ref, document);
      return;
    }
    await Navigator.of(context, rootNavigator: true).push<void>(
      QPage.imperative<void>(
        builder: (_) => EnpRecordDetailScreen(id: document.id, review: review),
      ),
    );
    if (!context.mounted) return;
    await ref.read(documentListControllerProvider.notifier).refresh();
  }

  /// Takes a live row to the session it actually belongs to (NPR-3).
  ///
  /// **Three destinations, not one.** A video session goes to the lobby, where liveness and
  /// readiness are checked before a room is joined. A pure in-person session has no room:
  /// it goes to the authorized IEN signing page, with the document and the signer role the
  /// server resolved. And a session the app cannot place — an unstated mode, or a split
  /// multi-signer booking whose parent is a billing shell with no child resolved for this
  /// client — goes nowhere at all, because joining a record is not joining a meeting.
  Future<void> _openLiveSession(
    BuildContext context,
    WidgetRef ref,
    DocumentSummary document,
  ) async {
    final AppL10n l10n = context.l10n;
    final AppointmentEntry entry = document.sessionEntryFor(
      ref.read(currentUserProvider)?.id,
    );

    if (entry.entry == SessionEntry.unknown) {
      _say(context, l10n.apptEntryUnknown);
      return;
    }
    if (entry.isParentShell) {
      // The billing/registry parent of a split REN. Never joined as if it were a room.
      _say(context, l10n.apptEntryChildMissing);
      return;
    }

    if (entry.entry == SessionEntry.videoLobby) {
      // The resolved appointment, which for a split REN is this client's own child
      // meeting rather than the parent.
      context.push(AppRoutes.sessionLobbyFor(entry.appointmentId));
      return;
    }

    // `WN-272` — one path, shared with a signing link followed from a message, so the
    // gating and the copy cannot differ by how the user got here.
    // The pending list names the document and the capacity this client signs in (IEN-5);
    // without it the sign page falls back to the appointment's first document.
    PendingIenSigning? pending;
    for (final PendingIenSigning item
        in ref.read(pendingIenSigningsProvider).value ??
            const <PendingIenSigning>[]) {
      if (item.appointmentId == entry.appointmentId) {
        pending = item;
        break;
      }
    }
    if (!context.mounted) return;
    await openAppointmentSigning(
      context,
      ref,
      entry.appointmentId,
      documentFileId: pending?.documentFileId,
      role: pending?.role.wireName,
    );
  }

  static void _say(BuildContext context, String message) {
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(message)));
  }

  /// Fetches the stored file and reads it **in the app** (`WN-241`, `WN-265`).
  ///
  /// **The bytes have to come through the app**, which is why this exists at all: the file
  /// route is bearer-guarded, so an address handed to the operating system arrives without
  /// the token and is refused.
  ///
  /// It used to hand the downloaded file to the system share sheet as well, under an "Open
  /// document" control beside this one. That control is gone: it took a notarial instrument
  /// outside the `document_preview` screenshot protection this surface claims, and it sent
  /// the client to a third-party password prompt to read a document the app can now render
  /// itself. The sealed PDF is read here or saved by [_downloadDocumentFile]; nothing hands
  /// it away.
  ///
  /// Throws on failure rather than reporting it. The preview screen owns the control that
  /// started this and is where the sentence belongs; swallowing it here would leave a
  /// button that had plainly done nothing.
  static Future<String?> _viewDocumentFile(
    BuildContext context,
    WidgetRef ref,
    DocumentSummary document, {
    String? documentFileId,
    String? title,
  }) async {
    _FetchedDocument fetched;
    try {
      fetched = await _fetchDocumentFile(
        ref,
        document,
        documentFileId: documentFileId,
        title: title,
      );
    } on Object catch (error) {
      // **Offline, the saved original rather than nothing** (MQA-6 F3). Only when the
      // server could not be reached: a refusal carries its own remedy and still surfaces.
      final FailureKind kind = FailureMapper.map(error).kind;
      if (kind != FailureKind.offline && kind != FailureKind.timeout) rethrow;
      final File? original = await ref
          .read(savedDocumentStoreProvider)
          .original(document.id, documentFileId);
      if (original == null) rethrow;
      fetched = _FetchedDocument(file: original, password: null, sealed: false);
    }
    if (!context.mounted) return fetched.password;
    await Navigator.of(context).push(
      QPage.imperative<void>(
        builder: (BuildContext context) => NotarizedPdfViewerScreen(
          path: fetched.file.path,
          title: title ?? document.title,
          // Said whenever the file is not the sealed copy, online or off: the viewer is
          // named for notarized documents, and this one is not one yet.
          notice: fetched.sealed ? null : context.l10n.delViewerOriginalNotice,
          // **The same password the fetch already resolved** (`WN-262`). It was read from
          // the roster and returned to the caller — and then not given to the one viewer that renders the file
          // itself, which is why every notarized instrument reported itself unreadable.
          password: fetched.password,
          onBack: () => Navigator.of(context).pop(),
        ),
      ),
    );
    return fetched.password;
  }

  /// Keeps the file on the phone, and answers with the password that opens it.
  ///
  /// **Download is not Share, and DEL-1 already said so**: `delDownloadUnavailableTitle`
  /// reads "We can't save it to your phone yet", so the word means saved-and-kept, with
  /// the sheet as the separate errand of sending it somewhere. The same bytes and the same
  /// app-private folder as [_viewDocumentFile] — the difference is that the copy outlives
  /// the screen, readable with no connection (NFR-OFF-04).
  static Future<String?> _downloadDocumentFile(
    WidgetRef ref,
    DocumentSummary document, {
    String? documentFileId,
    String? title,
  }) async {
    final _FetchedDocument fetched = await _fetchDocumentFile(
      ref,
      document,
      documentFileId: documentFileId,
      title: title,
    );
    // A legacy encrypted copy asks for its password outside the app. Nothing shows it
    // (web `484e21f4a`), so it goes to the clipboard as the session screens do.
    if (fetched.password case final String password?) {
      await ref.read(clipboardWriterProvider).copy(password);
    }
    // **And again, where the phone itself will list it.** The copy above is the one the
    // reader opens offline, in the app's own folder — browsable on iOS, private on
    // Android, which is why a download there was on the device and unreachable. This
    // publishes it to the system Downloads folder; `DeviceDownloads` answers null where
    // there is nowhere to publish to, which is not a failure.
    await ref
        .read(deviceDownloadsProvider)
        .publish(
          // The name the app's own copy already carries (SHIP-1), so the two places the
          // user meets this file agree — and the extension is added exactly once.
          fileName: fetched.file.path.split(Platform.pathSeparator).last,
          bytes: await fetched.file.readAsBytes(),
        );
    // What lets the page say "Saved" on its next visit, and the document open offline.
    await ref
        .read(savedDocumentStoreProvider)
        .remember(
          document.id,
          documentFileId,
          SavedDocument(
            fileName: fetched.file.path.split(Platform.pathSeparator).last,
            sealed: fetched.sealed,
            password: fetched.password,
            downloaded: true,
          ),
        );
    return fetched.password;
  }

  /// The bytes, saved. Shared by read and download so the two cannot disagree about which
  /// document they fetched, where it was written, or whether a password came with it.
  ///
  /// [documentFileId] names one document of a several-document appointment (MUL-5);
  /// without it, the appointment's first document, as before.
  static Future<_FetchedDocument> _fetchDocumentFile(
    WidgetRef ref,
    DocumentSummary document, {
    String? documentFileId,
    String? title,
  }) async {
    // **Named for the user, not the database** (SHIP-1). The id is appended only when
    // another row on the list shares the title, so two documents never share one file.
    String nameFor({required bool sealed, required String id}) =>
        documentFileName(
          title ?? document.title,
          sealed: sealed,
          disambiguator:
              documentTitleIsShared(
                title ?? document.title,
                (ref.read(documentListControllerProvider).value?.documents ??
                        const <DocumentSummary>[])
                    .map((DocumentSummary d) => d.title),
              )
              ? id
              : null,
        );

    // **A sealed copy already on the phone is opened without asking** (MQA-6 F1,
    // NFR-OFF-04). The page promised "Already saved... even without a connection", and every
    // read still went to the server, so offline it failed. Only a sealed copy is final;
    // an unsealed one may have been notarized since, so that still asks.
    final SavedDocumentStore saved = ref.read(savedDocumentStoreProvider);
    final ({File file, String? password})? onPhone = await saved.openable(
      document.id,
      documentFileId,
    );
    if (onPhone != null) {
      return _FetchedDocument(
        file: onPhone.file,
        password: onPhone.password,
        sealed: true,
      );
    }

    // **A quicksign project is asked for directly.** Its row id *is* the project id, and
    // the notarized route resolves the sealed PDF from the vault itself — including the
    // `425` wait while DocOnChain is still publishing it. Routing it through the
    // appointment reader below would look up an appointment that does not exist.
    if (document.kind == DocumentRowKind.quicksign) {
      final List<int> sealed = await ref
          .read(notarizedDocumentDownloaderProvider)
          .sealedBytes(document.id);
      final File file = await _writeDocumentFile(
        nameFor(sealed: true, id: document.id),
        sealed,
      );
      await saved.remember(
        document.id,
        documentFileId,
        SavedDocument(
          fileName: file.path.split(Platform.pathSeparator).last,
          sealed: true,
        ),
      );
      // No password here: the roster that carries one is an appointment's, and a quicksign
      // project has no such row. Claiming otherwise would put an empty string on the
      // clipboard and send the user to a prompt with nothing to type.
      return _FetchedDocument(file: file, password: null, sealed: true);
    }

    final String? fileId =
        documentFileId ??
        (await ref.read(ienSigningReaderProvider).read(document.id))
            .documentFileId;
    if (fileId == null || fileId.isEmpty) {
      // Nothing stored against the appointment yet. Refusing here means the screen says
      // "not available" rather than showing a failed request the user cannot act on.
      throw FailureMapper.of(FailureKind.notFound);
    }

    // **The sealed PDF once it exists, never the file that went in** (`WN-243`). This
    // always fetched `/files/{id}` — the document as uploaded — so a row reading
    // "Notarized" opened an instrument with no seal, no stamp and no signatures on it,
    // which for a notarisation product is showing the user the wrong document. The roster
    // is the authority on whether the sealed copy exists; while it does not, the original
    // is the honest thing to show.
    //
    // **No silent fallback the other way.** The sealed fetch is gated — a client may owe a
    // certified-true-copy approval (`WN-232`) — and swapping in the unsealed file under a
    // refusal would tell them they are looking at the notarized document when they are
    // not. The refusal carries its own remedy and is allowed to surface.
    final MeetingDocumentSigners roster = await ref
        .read(ienSigningClientProvider)
        .signers(meetingId: document.id, documentId: fileId);

    final bool sealed = roster.notarizedPdfReady;
    final List<int> bytes = sealed
        ? await ref
              .read(ienSigningClientProvider)
              .notarizedPdf(meetingId: document.id, documentId: fileId)
        : await DocumentFileReader(ref.read(dioProvider)).bytes(fileId);

    final File file = await _writeDocumentFile(
      // Distinct names: a sealed copy arriving after an unsealed view must not be hidden
      // behind a cached file of the same name. `(notarized)` keeps them apart.
      nameFor(sealed: sealed, id: fileId),
      bytes,
    );

    // Only a sealed document has a password, and only the sealed fetch proves we hold it.
    final String? password = sealed && roster.isPasswordProtected
        ? roster.documentPassword!.trim()
        : null;
    // Handed to the in-app viewer only, to unlock a legacy encrypted PDF silently.
    await saved.remember(
      document.id,
      documentFileId,
      SavedDocument(
        fileName: file.path.split(Platform.pathSeparator).last,
        sealed: sealed,
        password: password,
      ),
    );

    return _FetchedDocument(file: file, password: password, sealed: sealed);
  }

  /// Writes document bytes where the person who downloaded them can find them.
  ///
  /// **Their own device, not a shared folder.** The rule
  /// `HttpNotarizedDocumentDownloader` keeps is that a notarised instrument is not left
  /// somewhere every app can read — and the app's own container is exactly that place: no
  /// other app reaches it unless the user picks the file themselves. What the container
  /// was *not*, until `UIFileSharingEnabled` was declared, is visible to the user either —
  /// reported twice, "i downloaded it says saved to the phone but i dont see it".
  ///
  /// So it is the same folder, now browsable on iOS under Files → On My iPhone →
  /// NotarioPH → Notarized documents. Named for the user rather than for the code
  /// ([documentFileName]), because they are the one who has to recognise it there.
  ///
  /// Android has no equivalent flag: its app storage stays private, and putting a file in
  /// the system Downloads folder needs `MediaStore`, which is a separate piece of work.
  static Future<File> _writeDocumentFile(String name, List<int> bytes) async {
    // Shared with [SavedDocumentStore], which has to find the same files again.
    final Directory folder = await notarizedDocumentsFolder();
    final File file = File('${folder.path}/$name.pdf');
    await file.writeAsBytes(bytes, flush: true);
    return file;
  }

  static void _ignore(DocumentSummary _) {}

  /// Withdraws a request, then shows the user what the server now says (QA-DOC-2 F4).
  ///
  /// **The list is refreshed rather than edited.** Cancelling does not remove the row, it
  /// sets its status to `cancelled` — so the honest outcome is the row still there, reading
  /// "Cancelled", which is what the confirmation now promises. Removing it locally first
  /// would show the user the old lie for as long as the round trip took, and then put the
  /// row back.
  static Future<void> _withdraw(
    BuildContext context,
    WidgetRef ref,
    DocumentSummary document,
  ) async {
    final NavigatorState navigator = Navigator.of(context);
    final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(
      context,
    );
    final String failed = context.l10n.docWithdrawFailed;

    try {
      await ref.read(requestClientProvider).cancelReviewRequest(document.id);
    } on Object {
      // **Says so, and stays put.** The endpoint refuses a request that has already moved
      // on — an ENP may have claimed it between the list being fetched and the button
      // being pressed — and popping back to a list that still shows the document with no
      // explanation is how a user concludes the app ignored them.
      messenger?.showSnackBar(SnackBar(content: Text(failed)));
      return;
    }

    await ref.read(documentListControllerProvider.notifier).refresh();
    navigator.pop();
  }

  /// DOC-3's preview, over the list rather than as a tab.
  ///
  /// A pushed route, so Back returns to the list with the scroll position and the search
  /// query intact — a user who opens the wrong document out of twelve should not have to
  /// find their place again.
  /// Opens a row: its preview, and a choice over it when it carries several (MUL-5).
  ///
  /// **Nothing is read before setting off.** This used to ask `/attachments` how many
  /// documents the appointment has *before* pushing anything, so a press on a card sat
  /// there for the length of a network call and only then began to slide — reported as a
  /// transition that "is not smooth ... like the content is being delayed", against the
  /// Help tab, which is a kept-alive branch and answers instantly.
  ///
  /// The preview needs none of that: it draws from what the row already carries. So the
  /// screen is pushed at once and `_AppointmentPreview` asks the question on arrival.
  Future<void> _openDocument(
    BuildContext context,
    WidgetRef ref,
    DocumentSummary document,
  ) => _openPreview(context, ref, document);

  /// **Answers the push, rather than starting one and returning.**
  ///
  /// This was `void`, so `_openDocument` finished the moment the preview *began* opening
  /// — and `QSingleTap` releases a control when its action's `Future` completes. The row
  /// therefore went live again immediately and a second press pushed a second preview:
  /// reported on a Waiting-for-notary row, "i can still press many waiting for notary".
  ///
  /// `Navigator.push` answers a `Future` that completes when the pushed route is popped,
  /// which is exactly the window the repeated press lands in.
  Future<void> _openPreview(
    BuildContext context,
    WidgetRef ref,
    DocumentSummary document, {
    String? documentFileId,
    String? title,
  }) {
    // VD-29 job A: a notarization review request opens the redesigned request
    // detail page, on the root navigator so the bottom nav is covered.
    if (document.kind == DocumentRowKind.reviewRequest &&
        !document.isConsultation) {
      return Navigator.of(context, rootNavigator: true).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => RequestDetailScreen(
            requestId: document.id,
            fallbackTitle: document.title,
          ),
        ),
      );
    }
    return Navigator.of(context).push<void>(
    QPage.imperative<void>(
      builder: (BuildContext context) =>
          // **Asked on the way in, not before setting off** (MUL-5).
          //
          // The several-documents question used to be answered *before* anything was
          // pushed: the row read `/attachments` while the list sat there, so a press on a
          // notarized card did nothing at all until the network came back and only then
          // began to slide — "its not smooth it just like the content is being delayed".
          // The preview needs none of that read to draw itself; it has the title, the
          // status and the date from the row. So the screen leaves at once and asks once
          // it is there.
          //
          // An appointment is the only kind that can carry several documents; the others
          // go straight to their one.
          document.kind == DocumentRowKind.appointment && documentFileId == null
          ? _AppointmentPreview(
              appointmentId: document.id,
              contentFor: ({String? documentFileId, String? title}) =>
                  _previewContent(
                    ref,
                    document,
                    documentFileId: documentFileId,
                    title: title,
                  ),
            )
          : _previewContent(
              ref,
              document,
              documentFileId: documentFileId,
              title: title,
            ),
    ),
  );
  }

  /// The preview for **one** document.
  ///
  /// **A `Consumer`, because the file is gated on state the list does not carry**
  /// (`WN-247`). The signed-documents row decides whether the sealed PDF may be opened at
  /// all, and it is read here — once — so the lock and the lifecycle card below it cannot
  /// disagree about which document they are describing.
  Widget _previewContent(
    WidgetRef ref,
    DocumentSummary document, {
    String? documentFileId,
    String? title,
  }) {
    return Consumer(
      builder: (BuildContext context, WidgetRef ref, Widget? _) {
        final List<SignedDocumentRecord>? rows = ref
            .watch(signedDocumentsProvider)
            .value;
        // Null until the list has been read. A document is **not** locked while we
        // are still finding out: withholding a file on a request we have not made
        // yet would lock every document for the first second of every visit.
        final SignedDocumentRecord? signed = rows == null
            ? null
            : matchSignedRow(
                rows,
                appointmentId: document.id,
                documentTitle: title ?? document.title,
                documentFileId: documentFileId,
              );

        // **Voided, and nothing else** (`WN-264`).
        //
        // This read `!signed.allowsCtcAccess`, under a comment claiming it was the rule
        // web's Signed row applies. It is not. Web gates View and Download on
        // `!isVoided` alone — the certified-true-copy lifecycle governs a *separate*
        // certified artefact, not the client's access to their own sealed PDF — and the
        // server agrees: the only gate on the notarized stream is
        // `assertMeetingNotarizedPdfViewAllowed`, which asks whether the **session fee**
        // is settled and says nothing about certified copies.
        //
        // So a client who had simply never asked for a certified true copy was told
        // "you can open and download this once your notary grants your certified true
        // copy" — an instruction to request something they do not need, for a document
        // that was already theirs to read.
        final bool locked = signed?.isVoided ?? false;
        // **A quicksign row is a notarized document, and its id is the project's**
        // (`WN-263`). `WN-241` excluded it because the three lists' ids are not
        // interchangeable and only an appointment's file was reachable — but
        // `/quicksign/{projectId}/notarized-pdf` takes exactly this id, so the only
        // thing still stopping it was the gate. A review request is genuinely
        // different: it is pre-notarisation, and there is no sealed PDF to fetch yet.
        final bool hasFile =
            !locked &&
            (document.kind == DocumentRowKind.appointment ||
                document.kind == DocumentRowKind.quicksign);

        return DocumentPreviewScreen(
          document: PreviewDocument(
            id: document.id,
            title: title ?? document.title,
            // Still none: rasterising a PDF's pages for this carousel is a separate
            // job. The screen no longer stops there, though — see `onView`.
            pageCount: 1,
            // What the list already knows, so the preview's summary card does not
            // have to ask for it again — or invent it. Kept on this branch: the
            // Notario preview leads with a status and a last-changed date, and the
            // list is the only place that has them without a second request.
            status: document.status,
            updatedAt: document.updatedAt,
            isConsultation: document.isConsultation,
          ),
          // **Only where the file can be found, and only where it may be opened.**
          // The list is three lists — appointments, review requests and quicksign
          // projects — and their ids are not interchangeable. An appointment's
          // document is reachable through its attachments; the others are not
          // (`WN-241`). A notarized document awaiting its certified true copy is
          // reachable and still withheld, which `fileLockedReason` explains rather
          // than leaving the "we can't show this yet" panel to imply a fault.
          onView: hasFile
              ? () => _viewDocumentFile(
                  context,
                  ref,
                  document,
                  documentFileId: documentFileId,
                  title: title,
                )
              : null,
          onDownload: hasFile
              ? () => _downloadDocumentFile(
                  ref,
                  document,
                  documentFileId: documentFileId,
                  title: title,
                )
              : null,
          isDownloaded: hasFile
              ? () => ref
                    .read(savedDocumentStoreProvider)
                    .isDownloaded(document.id, documentFileId)
              : null,
          fileLockedReason: locked ? context.l10n.docFileVoided : null,
          onBack: () => Navigator.of(context).pop(),
          // **Told to the server, not only to the list** (QA-DOC-2 F4).
          //
          // This removed the row locally and wrote the shortened list to the cache, and
          // nothing else. The app makes no DELETE request anywhere, so the document stayed
          // exactly where it was and came back on the next refresh — under a confirmation
          // that had just said "This cannot be undone". Watched on a real phone: five
          // rows, withdraw one, four rows, pull, five rows.
          //
          // Only a review request can be withdrawn, and only by its own client: `cancel`
          // refuses anyone else and refuses a request past `open`, `pending` or
          // `quote_sent`. An appointment or quicksign row gets no control at all.
          onDelete:
              document.kind == DocumentRowKind.reviewRequest &&
                  document.notaryStatus == null
              ? () => _withdraw(context, ref, document)
              : null,
          // **The lifecycle web's Signed page has always had** (`WN-246`): request a
          // certified true copy, verify the document against the registry, ask for
          // the registry entry to be voided. Mounted on every row rather than gated
          // by `kind` or by the row's status — the section reads the same
          // signed-documents list resolved above and draws nothing unless the server
          // has a row for this document, which is a better answer than any guess
          // this screen could make about whether a certified copy may be asked for.
          lifecycle: NotarizedDocumentSection(
            appointmentId: document.id,
            documentTitle: document.title,
            onGetHelp: onGetHelp,
          ),
          onGetHelp: onGetHelp,
        );
      },
    );
  }
}

/// The preview, while it finds out whether the appointment carries more than one
/// document (MUL-5).
///
/// **The question moved here so the press could leave at once.** It used to be answered on
/// the list, which meant a press on a card read `/attachments` and navigated nowhere until
/// the network came back — the transition started late and the screen looked like it was
/// struggling to catch up. Nothing in the preview depends on that read, so the preview is
/// drawn immediately and the question is asked over it.
///
/// A single-document appointment — the common one — is never asked anything and never
/// sees this at all beyond the one frame it takes to find out.
class _AppointmentPreview extends ConsumerStatefulWidget {
  const _AppointmentPreview({
    required this.appointmentId,
    required this.contentFor,
  });

  final String appointmentId;

  /// The preview for one document, or for the appointment's own when told nothing.
  final Widget Function({String? documentFileId, String? title}) contentFor;

  @override
  ConsumerState<_AppointmentPreview> createState() =>
      _AppointmentPreviewState();
}

class _AppointmentPreviewState extends ConsumerState<_AppointmentPreview> {
  String? _documentFileId;
  String? _title;

  @override
  void initState() {
    super.initState();
    // After the first frame, so the preview is on screen before anything is asked — and
    // so showing a sheet cannot land during a build.
    WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_ask()));
  }

  Future<void> _ask() async {
    List<SigningDocument> documents = const <SigningDocument>[];
    try {
      documents =
          (await ref.read(ienSigningReaderProvider).read(widget.appointmentId))
              .documents;
    } on Object catch (error) {
      // A read that fails leaves the preview as it is: the file controls there fetch for
      // themselves and carry their own failure sentence.
      QDiagnostics.debugPrint('[documents] could not count documents: $error');
      return;
    }
    if (!mounted || documents.length < 2) return;

    final ({SigningDocument document, String title})? chosen =
        await AppointmentDocumentsSheet.show(context, documents: documents);
    if (!mounted) return;
    // Dismissed without choosing. Nothing was asked for, so nothing stays open — which is
    // what cancelling meant when the sheet came before the preview.
    if (chosen == null) {
      Navigator.of(context).pop();
      return;
    }
    setState(() {
      _documentFileId = chosen.document.fileObjectId;
      _title = chosen.title;
    });
  }

  @override
  Widget build(BuildContext context) =>
      widget.contentFor(documentFileId: _documentFileId, title: _title);
}

/// A fetched document and the password that opens it, if it has one.
class _FetchedDocument {
  const _FetchedDocument({
    required this.file,
    required this.password,
    required this.sealed,
  });

  final File file;
  final String? password;
  final bool sealed;
}

/// The History page, pushed from the Requests History button. It watches the same
/// document list the Requests page shows, so a refresh reaches it too.
class _RequestsHistoryRoute extends ConsumerWidget {
  const _RequestsHistoryRoute({required this.onOpen, required this.onGetHelp});

  final Future<void> Function(DocumentSummary document) onOpen;
  final VoidCallback onGetHelp;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<DocumentList> list = ref.watch(
      documentListControllerProvider,
    );
    return RequestsHistoryScreen(
      list:
          list.value ??
          (list.hasError
              ? const DocumentList(
                  documents: <DocumentSummary>[],
                  isStale: true,
                )
              : const DocumentList.empty()),
      loading: list.isLoading && !list.hasValue,
      onRefresh: () async {
        await ref.read(documentListControllerProvider.notifier).refresh();
      },
      onBack: () {
        final NavigatorState nav = Navigator.of(context);
        if (nav.canPop()) nav.pop();
      },
      onOpen: onOpen,
      onGetHelp: (_) => onGetHelp(),
    );
  }
}
