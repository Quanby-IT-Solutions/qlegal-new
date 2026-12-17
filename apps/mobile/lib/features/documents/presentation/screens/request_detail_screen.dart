import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:pdfrx/pdfrx.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/presentation/sheet_uploads.dart';
import 'package:mobile/features/request/presentation/widgets/upload_options_sheet.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/support/support_scope.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/documents/data/device_downloads.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/documents/data/document_file_reader.dart';
import 'package:mobile/features/documents/data/saved_document_store.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// VD-29 job A — one document of a submitted review request.
class RequestDetailFile {
  const RequestDetailFile({
    required this.fileObjectId,
    required this.name,
    required this.mimeType,
    required this.sizeBytes,
  });

  final String fileObjectId;
  final String name;
  final String mimeType;
  final int sizeBytes;

  bool get isWord =>
      mimeType.contains('word') ||
      RegExp(r'\.docx?$', caseSensitive: false).hasMatch(name.trim());
}

/// VD-29 round 3 — the assigned ENP's public details, from
/// GET /public-profile/{enpId} (PublicProfileSchema).
class RequestEnpProfile {
  const RequestEnpProfile({
    required this.displayName,
    required this.photoUrl,
    required this.city,
    required this.commissionValidUntil,
  });

  factory RequestEnpProfile.fromJson(Map<String, Object?> json) {
    String? text(Object? v) =>
        v is String && v.trim().isNotEmpty ? v.trim() : null;
    final Object? commission = json['commission'];
    return RequestEnpProfile(
      displayName: text(json['displayName']),
      photoUrl: text(json['photoUrl']),
      city: text(json['city']),
      commissionValidUntil: commission is Map<String, Object?>
          ? DateTime.tryParse(text(commission['validUntil']) ?? '')?.toUtc()
          : null,
    );
  }

  final String? displayName;

  /// `/api/v1/profile-photos/<uuid>` on this API, or an https URL.
  final String? photoUrl;
  final String? city;
  final DateTime? commissionValidUntil;

  /// The photo as an absolute URL the app can load.
  String? get photoUri {
    final String? url = photoUrl;
    if (url == null) return null;
    if (url.startsWith('https://')) return url;
    if (url.startsWith('/')) {
      return '${Uri.parse(ApiConstants.baseUrl).origin}$url';
    }
    return null;
  }
}

Future<RequestEnpProfile?> fetchRequestEnpProfile(Dio dio, String enpId) async {
  try {
    final Response<Object?> response = await dio.get<Object?>(
      '${ApiConstants.versionedUrl}/public-profile/${Uri.encodeComponent(enpId)}',
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) return null;
    final Object? data = body['data'];
    return RequestEnpProfile.fromJson(
      data is Map<String, Object?> ? data : body,
    );
  } on Object {
    // No public page (not listed, firm ENP): the card shows the name alone.
    return null;
  }
}

/// VD-29 job A — the server's view of a submitted review request, read from
/// GET /document-review-requests/{id}.
class RequestDetail {
  RequestDetail({
    required this.id,
    required this.status,
    required this.createdAt,
    required this.offersOpenUntil,
    required this.enpName,
    required this.enpId,
    required this.title,
    required this.files,
    this.quoteSentAt,
    this.quoteAppointmentId,
    this.approvedAppointmentId,
    this.initiatedBy = 'client',
    this.directEnpUserId,
  });

  factory RequestDetail.fromJson(Map<String, Object?> json) {
    DateTime? time(Object? v) =>
        v is String ? DateTime.tryParse(v)?.toUtc() : null;
    final List<RequestDetailFile> files = <RequestDetailFile>[
      if (json['files'] case final List<Object?> rows)
        for (final Object? row in rows)
          if (row is Map<String, Object?> &&
              row['fileObjectId'] is String &&
              row['removedAt'] == null)
            RequestDetailFile(
              fileObjectId: row['fileObjectId']! as String,
              name: ((row['displayName'] as String?) ?? '').trim().isNotEmpty
                  ? (row['displayName']! as String).trim()
                  : (json['title'] as String? ?? ''),
              mimeType: row['mimeType'] as String? ?? '',
              sizeBytes: (row['sizeBytes'] as num?)?.toInt() ?? 0,
            ),
    ];
    return RequestDetail(
      id: json['id'] as String? ?? '',
      status: json['status'] as String? ?? '',
      createdAt: time(json['createdAt']),
      offersOpenUntil: time(json['offersOpenUntil']),
      enpName: (json['enpName'] as String?)?.trim(),
      enpId: (json['enpId'] as String?)?.trim(),
      title: (json['title'] as String?)?.trim() ?? '',
      files: files,
      quoteSentAt: time(json['quoteSentAt']),
      quoteAppointmentId: _nonEmpty(json['quoteAppointmentId']),
      approvedAppointmentId: _nonEmpty(json['approvedAppointmentId']),
      initiatedBy: (json['initiatedBy'] as String?) ?? 'client',
      directEnpUserId: _nonEmpty(json['directEnpUserId']),
    );
  }

  /// The open-pool retention window (DOCUMENT_REVIEW_OPEN_POOL_RETENTION_MS).
  static const Duration openPoolRetention = Duration(hours: 24);

  final String id;

  /// Server status: open, pending, quote_sent, approved, cancelled, ...
  final String status;
  final DateTime? createdAt;

  /// Server deadline (offersOpenUntil): createdAt + 24h for an unclaimed upload.
  final DateTime? offersOpenUntil;
  final String? enpName;

  /// The assigned ENP's user id, which keys GET /public-profile/{id}.
  final String? enpId;
  final String title;
  final List<RequestDetailFile> files;

  /// When the ENP sent the quote (contract `quoteSentAt`).
  final DateTime? quoteSentAt;

  /// The quote's payment appointment (contract `quoteAppointmentId`).
  final String? quoteAppointmentId;
  final String? approvedAppointmentId;

  /// 'enp' when the notary uploaded the document for the client; otherwise 'client'.
  final String initiatedBy;

  /// The notary the client booked directly; null for open-pool uploads.
  final String? directEnpUserId;

  /// An open-pool upload a notary has claimed (pending or quote sent): cancelling can
  /// either return it to the pool or cancel it completely.
  bool get isClaimedOpenPool =>
      initiatedBy != 'enp' &&
      directEnpUserId == null &&
      (status == 'pending' || status == 'quote_sent');

  /// Statuses this build knows (DocumentReviewRequestStatusEnum).
  static const Set<String> knownStatuses = <String>{
    'open',
    'pending',
    'quote_sent',
    'awaiting_enp_approval',
    'approved',
    'rejected',
    'declined',
    'cancelled',
  };

  bool get knownStatus => knownStatuses.contains(status);

  /// Real cancelled / declined / rejected only.
  bool get closed =>
      status == 'cancelled' || status == 'rejected' || status == 'declined';

  /// The server says a quote was sent.
  bool get quoteSent => status == 'quote_sent';

  /// A quote exists on the payload even if the status word is not quote_sent.
  bool get quoteOnPayload => quoteSentAt != null || quoteAppointmentId != null;

  /// Set by the page when the quote's payment appointment is still open
  /// (GET .../booking-quote/payment answers only while it is quote_sent or
  /// confirmed).
  bool quoteAppointmentOpen = false;

  /// Review quote is offered when the quote is the client's to answer.
  bool get hasQuote =>
      quoteSent ||
      (quoteOnPayload && !closed && status != 'approved') ||
      (closed && quoteAppointmentOpen);

  /// Nobody has taken the request yet.
  bool get waitingForNotary => status == 'open';

  /// A notary approved (claimed) it: pending until the quote, then quote_sent.
  bool get approvedByNotary =>
      status == 'pending' ||
      status == 'approved' ||
      hasQuote ||
      status == 'awaiting_enp_approval';

  /// The 24h deadline to find a notary, from server data: the server's own
  /// offersOpenUntil when it sent one while the request is still open, otherwise
  /// the server's createdAt plus the contract's 24h open-pool retention.
  DateTime? get notaryDeadline {
    if (offersOpenUntil != null && waitingForNotary) return offersOpenUntil;
    return createdAt?.add(openPoolRetention);
  }

  /// The client may cancel while open, pending or quote_sent, as the server allows.
  bool get canCancel =>
      status == 'open' || status == 'pending' || status == 'quote_sent';
}

String? _nonEmpty(Object? v) =>
    v is String && v.trim().isNotEmpty ? v.trim() : null;

/// True when the quote's payment appointment is still open for payment.
Future<bool> quoteAppointmentStillOpen(Dio dio, String appointmentId) async {
  try {
    await dio.get<Object?>(
      '${ApiConstants.versionedUrl}/appointments/'
      '${Uri.encodeComponent(appointmentId)}/booking-quote/payment',
    );
    return true;
  } on Object {
    return false;
  }
}

Future<RequestDetail> fetchRequestDetail(Dio dio, String id) async {
  final Response<Object?> response = await dio.get<Object?>(
    HttpRequestClient.reviewRequestEndpoint(id),
  );
  final Object? body = response.data;
  if (body is! Map<String, Object?>) {
    throw StateError('review request: unexpected body');
  }
  final Object? data = body['data'];
  return RequestDetail.fromJson(data is Map<String, Object?> ? data : body);
}

/// Clock for the countdown; tests override it.
final Provider<DateTime Function()> requestDetailClockProvider =
    Provider<DateTime Function()>((Ref ref) => DateTime.now);

bool _isPdf(Uint8List data) =>
    data.length >= 4 &&
    data[0] == 0x25 &&
    data[1] == 0x50 &&
    data[2] == 0x44 &&
    data[3] == 0x46;

/// VD-29 job A — the redesigned request detail page.
class RequestDetailScreen extends ConsumerStatefulWidget {
  const RequestDetailScreen({
    super.key,
    required this.requestId,
    this.fallbackTitle,
  });

  final String requestId;
  final String? fallbackTitle;

  @override
  ConsumerState<RequestDetailScreen> createState() =>
      _RequestDetailScreenState();
}

class _RequestDetailScreenState extends ConsumerState<RequestDetailScreen>
    with WidgetsBindingObserver {
  static const Color background = Color(0xFFF7F8FA);
  static const Color green = Color(0xFF1E9E5A);
  static const Color red = Color(0xFFD71920);

  RequestDetail? _detail;
  bool _failed = false;
  bool _expanded = true;
  bool _cancelling = false;
  Timer? _tick;

  /// VD-29 round 3: fallback refresh while the page is visible.
  Timer? _poll;
  static const Duration pollInterval = Duration(seconds: 10);
  bool _foreground = true;
  bool _loading = false;
  bool _loadAgain = false;

  /// VD-29: the booked appointment's status (GET /appointments/{id}); `in_session`
  /// means the notary started the REN. Re-read with the request, on socket events and
  /// by the 10 s foreground poll.
  String? _bookingStatus;

  bool get _sessionStarted => _bookingStatus == 'in_session';

  /// VD-29: payment is confirmed (request `approved`), whether or not the
  /// notary has started the REN. The action is Join REN (disabled until
  /// `in_session`), with no quote-locked helper.
  bool _paidApproved(RequestDetail detail) => detail.status == 'approved';

  Future<void> _loadBookingStatus(RequestDetail detail) async {
    final String? id =
        detail.approvedAppointmentId ?? detail.quoteAppointmentId;
    if (id == null || !(detail.status == 'approved' || detail.hasQuote)) return;
    try {
      final Response<Object?> r = await ref
          .read(dioProvider)
          .get<Object?>(
            '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(id)}',
          );
      final Object? body = r.data;
      final String? status = body is Map<String, Object?>
          ? body['status'] as String?
          : null;
      if (!mounted || status == _bookingStatus) return;
      setState(() => _bookingStatus = status);
    } on Object {
      // Best-effort: the next refresh asks again.
    }
  }

  RequestEnpProfile? _enpProfile;
  String? _enpProfileFor;

  /// The floating "Get help" pill steps aside while this page is on top.
  bool _hidSupport = false;
  SupportAffordanceHiders? _supportHiders;
  final Map<String, int> _pages = <String, int>{};
  final Map<String, Uint8List> _bytes = <String, Uint8List>{};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final AppLifecycleState? life = WidgetsBinding.instance.lifecycleState;
    _foreground = life == null || life == AppLifecycleState.resumed;
    unawaited(_load());
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
    _syncPolling();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final bool current = ModalRoute.of(context)?.isCurrent ?? true;
    if (current == _hidSupport) return;
    _hidSupport = current;
    final SupportAffordanceHiders hiders = ref.read(
      supportAffordanceHidersProvider.notifier,
    );
    _supportHiders = hiders;
    // Provider writes are not allowed while the tree builds.
    scheduleMicrotask(() {
      try {
        if (current) {
          hiders.add();
        } else {
          hiders.remove();
        }
      } on Object {
        // The scope is gone.
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final bool foreground = state == AppLifecycleState.resumed;
    if (foreground == _foreground) return;
    _foreground = foreground;
    _syncPolling();
    // Back in the foreground: catch up on anything missed meanwhile.
    if (foreground && mounted) unawaited(_load());
  }

  /// Polls every [pollInterval] only while the page is mounted and the app is
  /// in the foreground; the socket events refresh it sooner when they arrive.
  void _syncPolling() {
    if (_foreground) {
      _poll ??= Timer.periodic(pollInterval, (_) {
        if (mounted) unawaited(_load());
      });
    } else {
      _poll?.cancel();
      _poll = null;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _tick?.cancel();
    _poll?.cancel();
    _poll = null;
    if (_hidSupport) {
      _hidSupport = false;
      final SupportAffordanceHiders? hiders = _supportHiders;
      scheduleMicrotask(() {
        try {
          hiders?.remove();
        } on Object {
          // The scope is gone.
        }
      });
    }
    super.dispose();
  }

  Future<void> _load() async {
    if (_loading) {
      _loadAgain = true;
      return;
    }
    _loading = true;
    try {
      final RequestDetail detail = await fetchRequestDetail(
        ref.read(dioProvider),
        widget.requestId,
      );
      if (!mounted) return;
      setState(() {
        _detail = detail;
        _failed = false;
      });
      if (detail.closed &&
          detail.quoteOnPayload &&
          detail.quoteAppointmentId != null) {
        detail.quoteAppointmentOpen = await quoteAppointmentStillOpen(
          ref.read(dioProvider),
          detail.quoteAppointmentId!,
        );
        if (!mounted) return;
        setState(() {});
      }
      unawaited(_countPages(detail));
      unawaited(_loadEnpProfile(detail));
      unawaited(_loadBookingStatus(detail));
    } on Object {
      if (mounted && _detail == null) setState(() => _failed = true);
    } finally {
      _loading = false;
      if (_loadAgain && mounted) {
        _loadAgain = false;
        unawaited(_load());
      }
    }
  }

  Future<void> _loadEnpProfile(RequestDetail detail) async {
    final String? enpId = detail.enpId;
    if (!detail.approvedByNotary || enpId == null || enpId.isEmpty) return;
    if (_enpProfileFor == enpId && _enpProfile != null) return;
    _enpProfileFor = enpId;
    final RequestEnpProfile? profile = await fetchRequestEnpProfile(
      ref.read(dioProvider),
      enpId,
    );
    if (!mounted || profile == null) return;
    setState(() => _enpProfile = profile);
  }

  /// Pull-to-refresh: status, documents and quote all come from the request.
  Future<void> _refresh() async {
    await _load();
    ref.invalidate(documentListControllerProvider);
  }

  Future<Uint8List> _fileBytes(String fileObjectId) async {
    final Uint8List? cached = _bytes[fileObjectId];
    if (cached != null) return cached;
    final Uint8List data = Uint8List.fromList(
      await DocumentFileReader(ref.read(dioProvider)).bytes(fileObjectId),
    );
    _bytes[fileObjectId] = data;
    return data;
  }

  Future<void> _countPages(RequestDetail detail) async {
    for (final RequestDetailFile file in detail.files) {
      if (_pages.containsKey(file.fileObjectId)) continue;
      try {
        final Uint8List data = await _fileBytes(file.fileObjectId);
        if (!_isPdf(data)) continue;
        final PdfDocument doc = await PdfDocument.openData(data);
        final int count = doc.pages.length;
        await doc.dispose();
        if (!mounted) return;
        setState(() => _pages[file.fileObjectId] = count);
      } on Object {
        // Page count unknown: the row shows the size alone.
      }
    }
  }

  void _back() {
    // Back goes to Home.
    final NavigatorState navigator = Navigator.of(context);
    if (navigator.canPop()) {
      navigator.popUntil((Route<dynamic> r) => r.isFirst);
    }
    // A lawyer's own uploads are listed under Documents, as mt does when the
    // + flow closes for a lawyer.
    final bool isEnp = ref.read(currentProfileProvider).value?.isEnp == true;
    context.go(isEnp ? AppRoutes.documents : AppRoutes.home);
  }

  String _fileDetail(RequestDetailFile file) {
    final AppL10n l10n = context.l10n;
    final int? pages = _pages[file.fileObjectId];
    return <String>[
      if (file.sizeBytes > 0) PhFormats.fileSize(file.sizeBytes),
      if (file.isWord)
        l10n.addDocumentsConverted
      else if (pages != null)
        l10n.addDocumentsPages(pages),
    ].join(' • ');
  }

  Future<void> _view(RequestDetailFile file) async {
    final String detail = _fileDetail(file);
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => RequestFilePage(
          file: file,
          detail: detail,
          loadBytes: () => _fileBytes(file.fileObjectId),
        ),
      ),
    );
  }

  String? _sessionAppointment(RequestDetail detail) =>
      detail.approvedAppointmentId ?? detail.quoteAppointmentId;

  /// Replace is offered once the notary has approved (pending) and before the quote:
  /// POST /document-review-requests/{id}/replace-file takes the client then
  /// (document-review-requests.service.ts:6844, status open or pending only).
  bool _canReplace(RequestDetail detail) => detail.status == 'pending';

  Future<void> _replace(RequestDetailFile file) async {
    final AppL10n l10n = context.l10n;
    final DocumentSource? source = await showUploadOptionsSheet(context);
    if (source == null || !mounted) return;
    final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(
      context,
    );
    final SheetUploadOutcome outcome = await ref
        .read(sheetUploadsProvider.notifier)
        .add(source);
    if (!mounted) return;
    switch (outcome) {
      case SheetUploadDone(:final IntakeCompleted added)
          when added.fileObjectIds.isNotEmpty:
        try {
          await ref
              .read(dioProvider)
              .post<Object?>(
                '${HttpRequestClient.reviewRequestEndpoint(widget.requestId)}'
                '/replace-file',
                data: <String, Object?>{
                  'previousFileObjectId': file.fileObjectId,
                  'fileObjectId': added.fileObjectIds.first,
                  if (added.title.trim().isNotEmpty)
                    'displayName': added.title.trim(),
                },
              );
          _bytes.remove(file.fileObjectId);
          await _load();
          ref.invalidate(documentListControllerProvider);
        } on Object catch (error) {
          messenger?.showSnackBar(
            SnackBar(
              content: Text(
                FailureCopy.of(l10n, FailureMapper.map(error)).body,
              ),
            ),
          );
        }
      case SheetUploadDone():
      case SheetUploadFailed():
      case SheetUploadRejected():
        messenger?.showSnackBar(
          SnackBar(content: Text(l10n.docUploadFailedLabel)),
        );
      case SheetUploadCancelled():
        break;
      case SheetUploadSourceUnavailable():
        messenger?.showSnackBar(
          SnackBar(content: Text(l10n.docSourceUnavailable)),
        );
      case SheetUploadCameraDenied():
        messenger?.showSnackBar(
          SnackBar(
            content: Text(l10n.docCameraDeniedTitle),
            action: SnackBarAction(
              label: l10n.onbCameraOpenSettings,
              onPressed: () => unawaited(
                ref.read(sheetUploadsProvider.notifier).openCameraSettings(),
              ),
            ),
          ),
        );
    }
  }

  /// Same destination Home's card uses for a quote-ready row:
  /// DocumentListRoute.openRow pushes the quote route keyed by the review id.
  Future<void> _openQuoteLikeHome(RequestDetail detail) {
    // VD-29 redesign: the quote opens as a bottom sheet over this page.
    return BookingQuoteRoute.showSheet(context, detail.id);
  }

  Future<void> _cancel() async {
    final RequestDetail? detail = _detail;
    if (detail == null || _cancelling) return;
    final AppL10n l10n = context.l10n;
    final String title = widget.fallbackTitle?.trim().isNotEmpty ?? false
        ? widget.fallbackTitle!
        : (detail.files.isEmpty ? '' : detail.files.first.name);
    final String poolAction;
    bool returnedToPool = false;
    if (detail.isClaimedOpenPool) {
      final QActionSheetChoice choice = await showQActionSheet(
        context,
        title: l10n.reqCancelPoolTitle,
        message: l10n.reqCancelPoolMessage,
        keepLabel: l10n.reqCancelKeepRequest,
        alternativeLabel: l10n.reqCancelForCurrentEnp,
        confirmLabel: l10n.reqCancelCompletely,
        sheetKey: const Key('request-cancel-pool-sheet'),
        keepKey: const Key('request-cancel-keep'),
        alternativeKey: const Key('request-cancel-return-to-pool'),
        confirmKey: const Key('request-cancel-completely'),
      );
      if (choice == QActionSheetChoice.keep || !mounted) return;
      returnedToPool = choice == QActionSheetChoice.alternative;
      poolAction = returnedToPool ? 'return_to_pool' : 'cancel_completely';
    } else {
      final bool confirmed = await showQConfirmActionSheet(
        context,
        title: l10n.docDeleteTitle,
        message: l10n.docDeleteConsequence(title),
        keepLabel: l10n.reqCancelKeepRequest,
        confirmLabel: l10n.reqCancelRequest,
        sheetKey: const Key('request-cancel-sheet'),
        keepKey: const Key('request-cancel-keep'),
        confirmKey: const Key('request-cancel-confirm'),
      );
      if (!confirmed || !mounted) return;
      poolAction = 'cancel_completely';
    }
    setState(() => _cancelling = true);
    try {
      await ref
          .read(requestClientProvider)
          .cancelReviewRequest(detail.id, poolAction: poolAction);
    } on Object {
      if (!mounted) return;
      setState(() => _cancelling = false);
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(l10n.docWithdrawFailed)));
      return;
    }
    await ref.read(documentListControllerProvider.notifier).refresh();
    if (returnedToPool) {
      // The upload stays the client's and waits for another notary: reload this page.
      if (!mounted) return;
      setState(() => _cancelling = false);
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(l10n.reqCancelReturnedToPool)));
      await _load();
      return;
    }
    if (mounted) _back();
  }

  @override
  Widget build(BuildContext context) {
    // VD-29 round 3: the backend's user-scoped Socket.IO events on /events
    // (document-review:updated when an ENP approves or sends a quote), the same
    // channel web's review page subscribes to. Each event reloads the request.
    ref.listen<AsyncValue<int>>(enpAppointmentEventsProvider, (
      AsyncValue<int>? previous,
      AsyncValue<int> next,
    ) {
      if (next.hasValue && mounted) unawaited(_load());
    });
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final RequestDetail? detail = _detail;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? _) {
        if (!didPop) _back();
      },
      child: Scaffold(
        key: const Key('request-detail-page'),
        backgroundColor: background,
        body: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                child: Row(
                  children: <Widget>[
                    Material(
                      color: AppPalette.white,
                      shape: const CircleBorder(),
                      elevation: 1,
                      child: InkWell(
                        key: const Key('request-detail-back'),
                        customBorder: const CircleBorder(),
                        onTap: _back,
                        child: SizedBox(
                          width: 40,
                          height: 40,
                          child: Icon(
                            Icons.arrow_back,
                            color: AppPalette.navy,
                            semanticLabel: l10n.commonBack,
                          ),
                        ),
                      ),
                    ),
                    Expanded(
                      child: Text(
                        l10n.requestDetailTopTitle,
                        key: const Key('request-detail-top-title'),
                        textAlign: TextAlign.center,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(width: 40),
                  ],
                ),
              ),
              Expanded(
                child: detail == null
                    ? Center(
                        child: _failed
                            ? TextButton(
                                key: const Key('request-detail-retry'),
                                onPressed: () => unawaited(_load()),
                                child: Text(l10n.shellRetryAction),
                              )
                            : const CircularProgressIndicator(),
                      )
                    : RefreshIndicator(
                        key: const Key('request-detail-refresh'),
                        onRefresh: _refresh,
                        child: _content(detail),
                      ),
              ),
              if (detail != null) _bottom(theme, l10n, detail),
            ],
          ),
        ),
      ),
    );
  }

  Widget _content(RequestDetail detail) {
    final DateTime now = ref.read(requestDetailClockProvider)().toUtc();
    final DateTime? deadline = detail.notaryDeadline;
    final bool showTimer =
        detail.waitingForNotary && deadline != null && deadline.isAfter(now);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
      children: <Widget>[
        if (showTimer) ...<Widget>[
          _TimerCard(
            remaining: deadline.difference(now),
            total: RequestDetail.openPoolRetention,
            sentAt: detail.createdAt,
          ),
          const SizedBox(height: 16),
        ],
        _StatusCard(
          detail: detail,
          enpProfile: _enpProfile,
          sessionStarted: _sessionStarted,
        ),
      ],
    );
  }

  Widget _bottom(ThemeData theme, AppL10n l10n, RequestDetail detail) {
    final Color brand = theme.colorScheme.primary;
    // VD-29: no delete at any stage. Replace only after the notary approved.
    final bool canReplace = _canReplace(detail);
    final double bottomInset = MediaQuery.paddingOf(context).bottom;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Container(
          key: const Key('request-detail-documents-sheet'),
          decoration: BoxDecoration(
            color: AppPalette.white,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            boxShadow: <BoxShadow>[
              BoxShadow(
                color: AppPalette.navy.withValues(alpha: 0.10),
                blurRadius: 20,
                offset: const Offset(0, -4),
              ),
            ],
          ),
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => setState(() => _expanded = !_expanded),
                onVerticalDragEnd: (DragEndDetails d) {
                  final double v = d.primaryVelocity ?? 0;
                  if (v < -100) setState(() => _expanded = true);
                  if (v > 100) setState(() => _expanded = false);
                },
                child: Column(
                  children: <Widget>[
                    Container(
                      key: const Key('request-detail-handle'),
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: AppSemanticColors.borderSubtle,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: Row(
                        children: <Widget>[
                          Expanded(
                            child: Text(
                              l10n.documentDetailsDocuments,
                              style: theme.textTheme.titleMedium?.copyWith(
                                color: AppPalette.navy,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          Text(
                            '${detail.files.length}',
                            key: const Key('request-detail-documents-count'),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: AppPalette.darkGray.withValues(alpha: 0.7),
                            ),
                          ),
                          Icon(
                            _expanded
                                ? Icons.keyboard_arrow_down
                                : Icons.keyboard_arrow_up,
                            color: AppPalette.navy,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              if (_expanded) ...<Widget>[
                const SizedBox(height: 12),
                ConstrainedBox(
                  constraints: BoxConstraints(
                    maxHeight: MediaQuery.sizeOf(context).height * 0.32,
                  ),
                  child: ListView(
                    shrinkWrap: true,
                    padding: EdgeInsets.zero,
                    children: <Widget>[
                      for (final (int i, RequestDetailFile f)
                          in detail.files.indexed) ...<Widget>[
                        if (i > 0) const SizedBox(height: 10),
                        _FileRow(
                          index: i,
                          file: f,
                          detail: _fileDetail(f),
                          canReplace: canReplace,
                          onView: () => unawaited(_view(f)),
                          onReplace: () => unawaited(_replace(f)),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
        Container(
          color: AppPalette.white,
          padding: EdgeInsets.fromLTRB(16, 8, 16, bottomInset + 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              if (!detail.hasQuote && !_paidApproved(detail)) ...<Widget>[
                Text(
                  l10n.requestDetailQuoteLocked,
                  key: const Key('request-detail-quote-helper'),
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodySmall?.copyWith(fontSize: 11),
                ),
                const SizedBox(height: 6),
              ],
              Row(
                children: <Widget>[
                  Expanded(
                    child: SizedBox(
                      height: 52,
                      child: OutlinedButton(
                        key: const Key('request-detail-cancel'),
                        onPressed: detail.canCancel && !_cancelling
                            ? () => unawaited(_cancel())
                            : null,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: red,
                          side: BorderSide(
                            color: detail.canCancel
                                ? red
                                : red.withValues(alpha: 0.4),
                          ),
                          shape: const StadiumBorder(),
                        ),
                        child: Text(l10n.commonCancel),
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: SizedBox(
                      height: 52,
                      child: FilledButton(
                        key: const Key('request-detail-review-quote'),
                        onPressed:
                            _sessionStarted &&
                                _sessionAppointment(detail) != null
                            ? () => unawaited(
                                context.push(
                                  AppRoutes.sessionLobbyFor(
                                    _sessionAppointment(detail)!,
                                  ),
                                ),
                              )
                            : detail.hasQuote
                            ? () => unawaited(
                                _openQuoteLikeHome(detail).then((_) => _load()),
                              )
                            : null,
                        style: FilledButton.styleFrom(
                          backgroundColor: brand,
                          foregroundColor: AppPalette.white,
                          disabledBackgroundColor: const Color(0xFFD9DDE3),
                          disabledForegroundColor: AppPalette.white,
                          shape: const StadiumBorder(),
                        ),
                        child: Text(
                          _sessionStarted || _paidApproved(detail)
                              ? l10n.reqQuoteJoinSession
                              : l10n.requestDetailReviewQuote,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _TimerCard extends StatelessWidget {
  const _TimerCard({
    required this.remaining,
    required this.total,
    required this.sentAt,
  });

  final Duration remaining;
  final Duration total;
  final DateTime? sentAt;

  static String format(Duration d) {
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(d.inHours)}:${two(d.inMinutes % 60)}:${two(d.inSeconds % 60)}';
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final double progress = (remaining.inMilliseconds / total.inMilliseconds)
        .clamp(0.0, 1.0);
    return Container(
      key: const Key('request-detail-timer-card'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: const Color(0xFFEAF2FF),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(Icons.schedule, color: brand),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  l10n.requestDetailWaitingTitle,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              format(remaining),
              key: const Key('request-detail-countdown'),
              style: theme.textTheme.displaySmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w800,
                fontFeatures: const <FontFeature>[FontFeature.tabularFigures()],
              ),
            ),
          ),
          Text(
            l10n.requestDetailHoursLeft,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppPalette.darkGray.withValues(alpha: 0.75),
            ),
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: LinearProgressIndicator(
              key: const Key('request-detail-progress'),
              value: progress,
              minHeight: 6,
              color: brand,
              backgroundColor: const Color(0xFFEAF2FF),
            ),
          ),
          if (sentAt case final DateTime at) ...<Widget>[
            const SizedBox(height: 10),
            Text(
              l10n.requestDetailSentAt(
                '${PhFormats.date(at)} • ${PhFormats.time(at)}',
              ),
              key: const Key('request-detail-sent-at'),
              style: theme.textTheme.bodySmall?.copyWith(
                color: AppPalette.darkGray.withValues(alpha: 0.75),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _StatusCard extends StatelessWidget {
  const _StatusCard({
    required this.detail,
    this.sessionStarted = false,
    this.enpProfile,
  });

  final RequestDetail detail;
  final RequestEnpProfile? enpProfile;
  final bool sessionStarted;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    if (sessionStarted) {
      return const _EnpWaitingCard();
    }
    if (detail.approvedByNotary) {
      final String name = (detail.enpName ?? enpProfile?.displayName ?? '')
          .trim();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          const _ApprovedCard(),
          if (name.isNotEmpty || enpProfile != null) ...<Widget>[
            const SizedBox(height: 12),
            _EnpCard(profile: enpProfile, name: name),
          ],
        ],
      );
    }
    return Container(
      key: const Key('request-detail-status-card'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Icon(Icons.hourglass_empty, color: AppPalette.navy, size: 28),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                if (detail.closed && !detail.hasQuote) ...<Widget>[
                  Text(
                    l10n.docStatusCancelled,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ] else ...<Widget>[
                  Text(
                    l10n.statusWaitingForNotary,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    l10n.requestDetailWaitingBody,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: AppPalette.darkGray.withValues(alpha: 0.75),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// VD-29: the REN has started (appointment `in_session`): replaces the approved card.
class _EnpWaitingCard extends StatelessWidget {
  const _EnpWaitingCard();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    const Color green = _RequestDetailScreenState.green;
    return Container(
      key: const Key('request-detail-enp-waiting-card'),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: green.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: green.withValues(alpha: 0.6)),
      ),
      child: Row(
        children: <Widget>[
          const Icon(Icons.videocam_outlined, color: green, size: 28),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              context.l10n.requestDetailEnpWaiting,
              key: const Key('request-detail-enp-waiting'),
              style: theme.textTheme.titleMedium?.copyWith(
                color: green,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// VD-29 approved v2, card 1: green, a scalloped check badge, "Approved by notary".
class _ApprovedCard extends StatelessWidget {
  const _ApprovedCard();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    const Color green = _RequestDetailScreenState.green;
    return Container(
      key: const Key('request-detail-status-card'),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: green.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: green.withValues(alpha: 0.6)),
      ),
      child: Row(
        children: <Widget>[
          const Icon(
            Icons.verified,
            key: Key('request-detail-approved-badge'),
            color: green,
            size: 28,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              context.l10n.requestDetailApprovedChip,
              key: const Key('request-detail-approved-chip'),
              style: theme.textTheme.titleMedium?.copyWith(
                color: green,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// VD-29 approved v2, card 2: the assigned notary, from GET /public-profile/{enpId}
/// (photoUrl, city, commission.validUntil) and the request's enpName. No endpoint gives
/// the client the notary's phone or email, so those rows are not drawn.
class _EnpCard extends StatelessWidget {
  const _EnpCard({required this.profile, required this.name});

  final RequestEnpProfile? profile;
  final String name;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color grey = AppPalette.darkGray.withValues(alpha: 0.75);
    final String? photo = profile?.photoUri;
    final String? city = profile?.city;
    final DateTime? until = profile?.commissionValidUntil;
    final Widget initials = Center(
      child: Text(
        QScreenHeader.initialsFrom(name) ?? '?',
        style: theme.textTheme.titleSmall?.copyWith(
          color: AppPalette.white,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
    return Container(
      key: const Key('request-detail-enp'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppSemanticColors.borderSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            l10n.requestDetailYourNotary,
            style: theme.textTheme.bodySmall?.copyWith(color: grey),
          ),
          const SizedBox(height: 10),
          Row(
            children: <Widget>[
              ClipOval(
                child: Container(
                  key: const Key('request-detail-enp-avatar'),
                  width: 44,
                  height: 44,
                  color: theme.colorScheme.primary,
                  child: photo == null
                      ? initials
                      : Image.network(
                          photo,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => initials,
                        ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 8,
                  children: <Widget>[
                    if (name.isNotEmpty)
                      Text(
                        name.startsWith('Atty.') ? name : 'Atty. $name',
                        key: const Key('request-detail-enp-name'),
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    if (city != null)
                      Text(
                        city,
                        key: const Key('request-detail-enp-city'),
                        style: theme.textTheme.bodySmall?.copyWith(color: grey),
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (until != null) ...<Widget>[
            const Divider(height: 24),
            Text(
              l10n.requestDetailEnpCommissionUntil(PhFormats.date(until)),
              key: const Key('request-detail-enp-commission'),
              style: theme.textTheme.bodySmall?.copyWith(color: grey),
            ),
          ],
        ],
      ),
    );
  }
}

class _FileRow extends StatelessWidget {
  const _FileRow({
    required this.index,
    required this.file,
    required this.detail,
    required this.canReplace,
    required this.onView,
    required this.onReplace,
  });

  final int index;
  final RequestDetailFile file;
  final String detail;
  final bool canReplace;
  final VoidCallback onView;
  final VoidCallback onReplace;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color tint = file.isWord
        ? const Color(0xFF2455CE)
        : const Color(0xFFD71920);
    return Container(
      key: Key('request-detail-file-$index'),
      padding: const EdgeInsets.fromLTRB(8, 8, 4, 8),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppSemanticColors.borderSubtle),
      ),
      child: Row(
        children: <Widget>[
          Container(
            width: 28,
            height: 32,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: tint.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(6),
            ),
            child: file.isWord
                ? Text(
                    'W',
                    style: TextStyle(
                      color: tint,
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  )
                : Icon(Icons.picture_as_pdf, color: tint, size: 18),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  file.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (detail.isNotEmpty)
                  Text(
                    detail,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppPalette.darkGray.withValues(alpha: 0.75),
                    ),
                  ),
              ],
            ),
          ),
          IconButton(
            key: Key('request-detail-view-$index'),
            tooltip: l10n.addDocumentsView,
            icon: const Icon(Icons.visibility_outlined),
            color: theme.colorScheme.primary,
            onPressed: onView,
          ),
          if (canReplace)
            TextButton(
              key: Key('request-detail-replace-$index'),
              onPressed: onReplace,
              child: Text(l10n.requestDetailReplace),
            ),
        ],
      ),
    );
  }
}

/// VD-29 job A — one file of a submitted request, full screen.
class RequestFilePage extends ConsumerStatefulWidget {
  const RequestFilePage({
    super.key,
    required this.file,
    required this.detail,
    required this.loadBytes,
  });

  final RequestDetailFile file;
  final String detail;
  final Future<Uint8List> Function() loadBytes;

  @override
  ConsumerState<RequestFilePage> createState() => _RequestFilePageState();
}

class _RequestFilePageState extends ConsumerState<RequestFilePage> {
  late final Future<Uint8List> _prepared = _prepare();
  String? _pdfPath;
  int _page = 1;
  int _count = 1;
  bool _downloading = false;
  Uint8List? _data;

  Future<Uint8List> _prepare() async {
    final Uint8List data = await widget.loadBytes();
    _data = data;
    if (_isPdf(data)) {
      final Directory dir = await getTemporaryDirectory();
      final File file = File(
        '${dir.path}/vd29-request-${widget.file.fileObjectId}.pdf',
      );
      await file.writeAsBytes(data, flush: true);
      _pdfPath = file.path;
    }
    return data;
  }

  @override
  void dispose() {
    final String? path = _pdfPath;
    if (path != null) File(path).delete().ignore();
    super.dispose();
  }

  Future<void> _download() async {
    if (_downloading) return;
    setState(() => _downloading = true);
    final AppL10n l10n = context.l10n;
    String message;
    try {
      final Uint8List data = _data ?? await widget.loadBytes();
      final Directory folder = await notarizedDocumentsFolder();
      final String safe = widget.file.name.replaceAll(
        RegExp(r'[\\/:*?"<>|]'),
        '_',
      );
      final File file = File(
        '${folder.path}/${safe.isEmpty ? widget.file.fileObjectId : safe}.pdf',
      );
      await file.writeAsBytes(data, flush: true);
      await ref
          .read(deviceDownloadsProvider)
          .publish(
            fileName: file.path.split(Platform.pathSeparator).last,
            bytes: data,
          );
      message = l10n.requestDetailDownloaded;
    } on Object {
      message = l10n.requestDetailDownloadFailed;
    }
    if (!mounted) return;
    setState(() => _downloading = false);
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return Scaffold(
      key: const Key('request-file-page'),
      backgroundColor: AppPalette.white,
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 8, 8, 8),
              child: Row(
                children: <Widget>[
                  TextButton.icon(
                    key: const Key('request-file-back'),
                    onPressed: () => Navigator.of(context).maybePop(),
                    icon: const Icon(Icons.arrow_back, color: AppPalette.navy),
                    label: Text(
                      l10n.commonBack,
                      style: const TextStyle(color: AppPalette.navy),
                    ),
                  ),
                  Expanded(
                    child: Column(
                      children: <Widget>[
                        Text(
                          widget.file.name,
                          key: const Key('request-file-title'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: theme.textTheme.titleMedium?.copyWith(
                            color: AppPalette.navy,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        if (widget.detail.isNotEmpty)
                          Text(
                            widget.detail,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.bodySmall,
                          ),
                      ],
                    ),
                  ),
                  IconButton(
                    key: const Key('request-file-download'),
                    tooltip: l10n.delDownload,
                    icon: const Icon(Icons.download_outlined),
                    color: theme.colorScheme.primary,
                    onPressed: _downloading
                        ? null
                        : () => unawaited(_download()),
                  ),
                ],
              ),
            ),
            Expanded(
              child: Stack(
                children: <Widget>[
                  Positioned.fill(
                    child: FutureBuilder<Uint8List>(
                      future: _prepared,
                      builder:
                          (
                            BuildContext context,
                            AsyncSnapshot<Uint8List> snap,
                          ) {
                            if (snap.hasError) {
                              return Center(
                                child: Text(l10n.documentPreviewUnavailable),
                              );
                            }
                            final Uint8List? data = snap.data;
                            if (data == null) {
                              return const Center(
                                child: CircularProgressIndicator(),
                              );
                            }
                            if (_pdfPath case final String path) {
                              return PdfViewer.file(
                                path,
                                key: const Key('request-file-pdf'),
                                params: PdfViewerParams(
                                  onViewerReady:
                                      (PdfDocument doc, PdfViewerController c) {
                                        if (mounted) {
                                          setState(
                                            () => _count = doc.pages.length,
                                          );
                                        }
                                      },
                                  onPageChanged: (int? page) {
                                    if (page != null && mounted) {
                                      setState(() => _page = page);
                                    }
                                  },
                                ),
                              );
                            }
                            return InteractiveViewer(
                              child: Center(
                                child: Image.memory(
                                  data,
                                  errorBuilder: (_, _, _) =>
                                      Text(l10n.documentPreviewUnavailable),
                                ),
                              ),
                            );
                          },
                    ),
                  ),
                  Positioned(
                    bottom: 16,
                    left: 0,
                    right: 0,
                    child: Center(
                      child: Container(
                        key: const Key('request-file-page-indicator'),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: AppPalette.navy.withValues(alpha: 0.8),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          '$_page / $_count',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: AppPalette.white,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
