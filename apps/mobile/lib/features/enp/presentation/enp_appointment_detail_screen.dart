import 'dart:async';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/features/enp/presentation/enp_ien_entry.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_ctc_note.dart';
import 'package:mobile/features/enp/presentation/enp_external_payment_card.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/features/enp/presentation/daily/all_documents_signed.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/daily/enp_reschedule.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart'
    show qChatProvider;
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart'
    show ienSigningClientProvider;
import 'package:mobile/shared/widgets/q_page_header.dart';
import 'package:mobile/shared/widgets/q_page_state.dart';
import 'package:mobile/shared/widgets/q_soft_card.dart';
import 'package:mobile/shared/widgets/q_sticky_footer.dart';
import 'package:mobile/shared/widgets/q_status_badge.dart';

/// Native counterpart of the web upload and appointment detail pages.
/// Fetches the detail contract instead of treating a list snapshot as current data.
class EnpAppointmentDetailScreen extends ConsumerStatefulWidget {
  const EnpAppointmentDetailScreen({
    super.key,
    required this.id,
    required this.review,
    required this.profile,
    required this.onClaim,
    required this.onQuote,
    required this.onCancel,
    required this.fileBuilder,
  });
  final String id;
  final bool review;
  final UserProfile profile;
  final Future<void> Function(EnpRecord) onClaim, onQuote, onCancel;
  final Widget Function(Map<String, dynamic>) fileBuilder;
  @override
  ConsumerState<EnpAppointmentDetailScreen> createState() => _DetailState();
}

class _DetailState extends ConsumerState<EnpAppointmentDetailScreen>
    with WidgetsBindingObserver {
  AppL10n get l10n => context.l10n;

  EnpRecord? _row, _meeting, _ienReview;
  Map<String, EnpRecord> _children = {};
  String? _error;

  /// The open record is a CTC request, or the appointment a CTC quote created.
  bool _ctc = false;

  /// Web `allDocumentsSigned`: every attachment's signers are complete. Hides
  /// Reschedule when true (same as `canEnpRescheduleRenAppointment`).
  bool _allDocumentsSigned = false;
  bool _fetching = false, _busy = false, _foreground = true;
  Timer? _timer;

  /// R-17 relocate: Qredit estimate lived on review list cards; now on detail.
  final Map<String, Future<Map<String, dynamic>>> _estimates = {};
  final Map<String, Map<String, dynamic>> _lastEstimates = {};
  static const Duration _estimateTimeout = Duration(seconds: 15);

  EnpAppointmentsClient get api => ref.read(enpAppointmentsClientProvider);
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _timer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (_foreground && (ModalRoute.of(context)?.isCurrent ?? false)) _load();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) _load();
  }

  Future<void> _load() async {
    if (_fetching || _busy) return;
    _fetching = true;
    try {
      final row = widget.review
          ? await api.review(widget.id)
          : await api.appointment(widget.id);
      final meetingId = row.text('approvedAppointmentId');
      final meeting =
          widget.review &&
              row.status == 'approved' &&
              row.text('approvedPath') == 'meeting' &&
              meetingId.isNotEmpty
          ? await api.appointment(meetingId)
          : widget.review
          ? null
          : row;
      final ienReview = !widget.review && _isIenBooking(row)
          ? await _linkedReview(row.id)
          : null;
      final childIds = (meeting?.data['childAppointmentIds'] as List? ?? [])
          .whereType<String>();
      final children = await Future.wait(childIds.map(api.appointment));
      // Before the record is shown: a failed read leaves no buttons rather than live ones.
      final ctc = widget.review
          ? row.isCtc
          : mayBeCtc(row) && ctcLinkedIds(await api.reviews()).contains(row.id);
      // Live "all signed" gate for Reschedule (attachments + per-doc signers),
      // matching web — not the sealed `notarizationComplete` flag alone.
      var allSigned = false;
      if (meeting != null &&
          !ctc &&
          ['remote', 'hybrid'].contains(meeting.text('sessionMode')) &&
          ['confirmed', 'in_session'].contains(meeting.status)) {
        try {
          allSigned = await appointmentAllDocumentsSigned(
            appointments: api,
            signing: ref.read(ienSigningClientProvider),
            appointmentId: meeting.id,
          );
        } on Object {
          allSigned = false;
        }
      }
      if (mounted) {
        setState(() {
          _ctc = ctc;
          _row = row;
          _meeting = meeting;
          _ienReview = ienReview;
          _children = {for (final child in children) child.id: child};
          _allDocumentsSigned = allSigned;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      _fetching = false;
    }
  }

  bool _isIenBooking(EnpRecord r) =>
      r.text('sessionMode') == 'in_person' &&
      !r.isConsultation &&
      ['confirmed', 'in_session'].contains(r.status) &&
      r.ownedBy(widget.profile.id);

  /// The upload this booking pays for. The booking still shows when the list cannot be
  /// read; only the shortcut is missing.
  Future<EnpRecord?> _linkedReview(String appointmentId) async {
    try {
      final known = _ienReview?.id;
      if (known != null) return await api.review(known);
      return (await api.reviews())
          .where(
            (r) =>
                r.text('approvedAppointmentId') == appointmentId ||
                r.text('quoteAppointmentId') == appointmentId,
          )
          .firstOrNull;
    } on Object {
      return _ienReview;
    }
  }

  /// `reviewIsReadyForEnpIenSession` on the web, for the assigned notary.
  bool _ienReady(EnpRecord r) =>
      r.status == 'approved' &&
      r.text('approvedPath') == 'quicksign' &&
      r.ownedBy(widget.profile.id) &&
      r.text('activeQuicksignProjectId').isNotEmpty &&
      !r.flag('notarizationComplete');

  Future<void> _act(Future<void> Function() action) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await action();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(enpError(e))));
      }
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        await _load();
      }
    }
  }

  String date(Object? value) {
    final parsed = DateTime.tryParse('$value');
    return parsed == null
        ? context.l10n.enpDetailNotYet
        : DateFormat('MMM d, yyyy · h:mm a').format(parsed.toLocal());
  }

  String money(num n) => '₱${NumberFormat('#,##0.##').format(n)}';

  /// A consultation's length in the client app's words (CON-14): the same catalogue helper,
  /// so both apps say "1 hour 30 minutes". An absent length is "Not set", never "0 minutes".
  String duration(int minutes) => minutes > 0
      ? ConsultationDuration.labelOf(AppL10n.of(context), minutes)
      : context.l10n.enpDetailNotSet;

  /// Whether this profile may act on [r] (CON-13): identity always, the commission only for
  /// a notarisation ([enpCommissionBlocks], the rule the list screen applies too). Per
  /// record on purpose: one screen can hold an upload and its meeting.
  bool allowedFor(EnpRecord r) =>
      widget.profile.identityStatus.isVerified &&
      !enpCommissionBlocks(widget.profile, r);
  Widget badge(String text) => Container(
    padding: const EdgeInsets.symmetric(
      horizontal: AppSpacing.xs,
      vertical: AppSpacing.xxs,
    ),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.primaryContainer,
      borderRadius: BorderRadius.circular(AppRadius.dialog),
    ),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: AppTypeScale.sizeCompact,
        fontWeight: FontWeight.w500,
      ),
    ),
  );
  Widget item(String label, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Divider(height: 1, color: AppSemanticColors.borderSubtle),
      Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label.toUpperCase(),
              style: TextStyle(
                fontSize: AppTypeScale.sizeCompact,
                fontWeight: FontWeight.w500,
                color: Theme.of(context).hintColor,
                letterSpacing: .6,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              value,
              style: TextStyle(
                fontSize: AppTypeScale.caption.fontSize,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    ],
  );
  /// White detail section: plain heading + hairline (clean layout §2.3 / R-11).
  Widget card(String title, List<Widget> children, {String? description}) =>
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          QDetailSectionTitle(title),
          if (description != null)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: Text(
                description,
                style: TextStyle(
                  fontSize: AppTypeScale.caption.fontSize,
                  height: 1.5,
                  color: Theme.of(context).hintColor,
                ),
              ),
            ),
          const Divider(height: 1, thickness: 1),
          const SizedBox(height: AppSpacing.sm),
          ...children,
          const SizedBox(height: AppSpacing.md),
        ],
      );
  String reviewLabel(EnpRecord r) => switch (r.status) {
    'pending' => context.l10n.enpDetailAwaitingReview,
    'quote_sent' => context.l10n.enpDetailQuoteSent,
    'approved' =>
      r.reviewCompleted
          ? context.l10n.enpDetailCompleted
          : r.text('approvedPath') == 'meeting'
          ? context.l10n.enpDetailScheduled
          : context.l10n.enpDetailApproved,
    'declined' => context.l10n.enpDetailQuoteDeclined,
    _ => r.statusLabel,
  };
  String reviewDescription(EnpRecord r) => switch (r.status) {
    _ when r.isCtc => context.l10n.enpCtcHandledOnWeb,
    'open' => context.l10n.enpDetailApproveThisUploadTo,
    'pending' => context.l10n.enpDetailTheEnpIsReviewing,
    'quote_sent' => context.l10n.enpDetailWaitingForTheClient,
    'approved' => context.l10n.enpDetailTheQuoteHasBeen,
    _ => r.text(
      'declineReason',
      r.text('rejectionReason', context.l10n.enpDetailNoFurtherActionIs),
    ),
  };
  (String, String) summary(EnpRecord r) {
    // N-02: past start+duration uses the existing ended copy (R-04 hold).
    if (r.isEffectivelyEnded() &&
        !const <String>{'cancelled', 'declined'}.contains(r.status)) {
      return (
        context.l10n.enpDetailAppointmentComplete,
        context.l10n.enpDetailReceiptsAndCompletedPayment,
      );
    }
    return switch (r.status) {
    'quote_sent' => (
      context.l10n.enpDetailQuoteReady,
      r.number('quoteTotalPhp') > 0
          ? context.l10n.enpDetailIsReadyForReview(
              money(r.data['quoteTotalPhp'] as num),
            )
          : r.isConsultation
          ? context.l10n.enpDetailReviewTheQuote
          : context.l10n.enpDetailReviewTheNotaryQuote,
    ),
    'confirmed' => (
      context.l10n.enpDetailAppointmentConfirmed,
      r.text('confirmedAt').isEmpty
          ? context.l10n.enpDetailYourAppointmentIsConfirmed
          : context.l10n.enpApptDetailConfirmedAt(date(r.text('confirmedAt'))),
    ),
    'in_session' => (
      context.l10n.enpDetailSessionInProgress,
      context.l10n.enpDetailReturnToTheLobby,
    ),
    'ended' => (
      context.l10n.enpDetailAppointmentComplete,
      context.l10n.enpDetailReceiptsAndCompletedPayment,
    ),
    'cancelled' => (
      context.l10n.enpDetailAppointmentCancelled,
      r.text('declineReason', context.l10n.enpDetailThisAppointmentIsNo),
    ),
    'declined' => (
      context.l10n.enpDetailRequestDeclined,
      r.text(
        'declineReason',
        r.isConsultation
            ? context.l10n.enpDetailTheLawyerDeclinedThis
            : context.l10n.enpDetailTheNotaryDeclinedThis,
      ),
    ),
    _ when r.isConsultation => (
      context.l10n.enpDetailWaitingForLawyerReview,
      context.l10n.enpDetailYourLawyerWillReview,
    ),
    _ => (
      context.l10n.enpDetailWaitingForNotaryReview,
      context.l10n.enpDetailYourNotaryWillReview,
    ),
    };
  }

  List<({String title, String description, Object? time, String state})> steps(
    EnpRecord r,
  ) {
    final paid = r.status == 'approved' || r.text('respondedAt').isNotEmpty;
    final started = ['in_session', 'ended'].contains(_meeting?.status);
    final quoted = r.text('quoteSentAt').isNotEmpty;
    // CON-14 copy sweep: a consultation is run by a lawyer for a client, not by an ENP
    // for a principal.
    final consultation = r.isConsultation;
    return [
      (
        title: consultation
            ? context.l10n.enpDetailRequestReceived
            : context.l10n.enpDetailUploadReceived,
        description: context.l10n.enpDetailSubmittedDocs(
          r.clientName,
          r.objects('files').length,
        ),
        time: r.data['createdAt'],
        state: 'complete',
      ),
      (
        title: context.l10n.enpDetailQuotationSent,
        description: quoted
            ? consultation
                  ? context.l10n.enpDetailQuoteIssuedConsultation(
                      r.text('enpName', context.l10n.enpDetailTheLawyer),
                    )
                  : context.l10n.enpDetailQuoteIssuedUpload(
                      r.text('enpName', context.l10n.enpDetailTheEnp),
                    )
            : consultation
            ? context.l10n.enpDetailWaitingForTheLawyer
            : context.l10n.enpDetailWaitingForTheEnp,
        time: r.data['quoteSentAt'],
        state: quoted
            ? 'complete'
            : r.status == 'pending'
            ? 'current'
            : 'pending',
      ),
      (
        title: context.l10n.enpDetailPaymentReceived,
        description: paid
            ? (r.text('respondedAt').isEmpty
                  ? context.l10n.enpDetailQuoteAcceptedPaid
                  : context.l10n.enpDetailQuoteAccepted)
            : consultation
            ? context.l10n.enpDetailWaitingForTheClient2
            : context.l10n.enpDetailWaitingForThePrincipal,
        time: r.data['respondedAt'] ?? _meeting?.data['confirmedAt'],
        state: paid
            ? 'complete'
            : r.status == 'quote_sent'
            ? 'current'
            : 'pending',
      ),
      (
        title: context.l10n.enpDetailSessionStarted,
        description: started
            ? r.isConsultation
                  ? context.l10n.enpDetailConsultationRoomOpened
                  : context.l10n.enpDetailRemoteOnlineNotarizationRoom
            : consultation
            ? context.l10n.enpDetailWaitingForTheLawyer2
            : context.l10n.enpDetailWaitingForTheEnp2,
        time: started
            ? (_meeting?.data['updatedAt'] ?? _meeting?.data['scheduledAt'])
            : null,
        state: started
            ? 'complete'
            : paid
            ? 'current'
            : 'pending',
      ),
    ];
  }

  String next(EnpRecord r) {
    if (r.isCtc) return context.l10n.enpCtcHandledOnWeb;
    if (r.status == 'open') {
      return r.isConsultation
          ? context.l10n.enpDetailApproveTheRequestThen
          : context.l10n.enpDetailApproveTheUploadThen;
    }
    if (r.status == 'pending') {
      return r.ownedBy(widget.profile.id)
          ? (r.isConsultation
                ? context.l10n.enpDetailSendTheQuoteTo
                : context.l10n.enpDetailSendTheQuoteTo2)
          : (r.isConsultation
                ? context.l10n.enpDetailWaitForTheLawyer
                : context.l10n.enpDetailWaitForTheEnp);
    }
    if (r.status == 'quote_sent') {
      return r.isConsultation
          ? context.l10n.enpDetailWaitForTheClient
          : context.l10n.enpDetailWaitForThePrincipal;
    }
    if (_meeting != null) {
      final consultation = _meeting!.isConsultation;
      return switch (_meeting!.status) {
        'in_session' =>
          consultation
              ? context.l10n.enpDetailJoinTheConsultation
              : context.l10n.enpDetailJoinTheLiveNotarial,
        'confirmed' =>
          consultation
              ? context.l10n.enpDetailStartTheConsultation
              : context.l10n.enpDetailStartTheLiveNotarial,
        'cancelled' || 'declined' => context.l10n.enpDetailNoFurtherActionIs2,
        _ => context.l10n.enpDetailNoFurtherActionIs,
      };
    }
    if (r.status == 'approved' && r.text('approvedPath') == 'meeting') {
      return context.l10n.enpDetailWaitForTheAppointment;
    }
    if (r.status == 'approved' && r.text('approvedPath') == 'quicksign') {
      return context.l10n.enpDetailOpenTheIenSession;
    }
    return context.l10n.enpDetailNoFurtherActionIs;
  }

  /// Whether the notary can reschedule [m]: the web's `canEnpRescheduleRenAppointment`
  /// (video meeting, confirmed or live) for the notary who owns it. Hidden when every
  /// attachment is signed (`allDocumentsSigned` from listMeetingDocumentSigners).
  bool _canReschedule(EnpRecord m) =>
      !_ctc &&
      m.ownedBy(widget.profile.id) &&
      allowedFor(m) &&
      ['remote', 'hybrid'].contains(m.text('sessionMode')) &&
      ['confirmed', 'in_session'].contains(m.status) &&
      !_allDocumentsSigned;

  Future<void> _messageClient(EnpRecord r) => _act(() async {
    final conversation = await ref.read(qChatProvider).open(r.text('clientId'));
    if (mounted) {
      await context.push(
        '${AppRoutes.messages}?conversation=${Uri.encodeComponent(conversation.id)}',
      );
    }
  });

  /// The one status-driven primary action of the sticky footer (spec §4.2).
  Widget? _primary(EnpRecord r) {
    if (_ctc) return null;
    final m = _meeting;
    final owns = m?.ownedBy(widget.profile.id) ?? false;
    final remote =
        m != null && ['remote', 'hybrid'].contains(m.text('sessionMode'));
    final children = m?.data['childAppointmentIds'] as List? ?? [];
    final slots =
        m
            ?.objects('sessionSignerSlots')
            .where((s) => s['role'] != 'enp')
            .toList() ??
        [];
    final split =
        children.isNotEmpty &&
        slots
                .map(
                  (s) =>
                      (DateTime.tryParse(
                            '${s['scheduledAt']}',
                          )?.millisecondsSinceEpoch ??
                          0) ~/
                      60000,
                )
                .toSet()
                .length >
            1;
    if (widget.review && r.status == 'open') {
      return FilledButton(
        onPressed: !_busy && allowedFor(r) && r.canClaim
            ? () => _act(() => widget.onClaim(r))
            : null,
        child: Text(context.l10n.enpDetailApprove),
      );
    }
    if (widget.review &&
        r.status == 'pending' &&
        r.ownedBy(widget.profile.id)) {
      return FilledButton(
        onPressed: !_busy && allowedFor(r)
            ? () => _act(() => widget.onQuote(r))
            : null,
        child: Text(context.l10n.enpDetailSendQuote),
      );
    }
    if (m != null &&
        remote &&
        owns &&
        allowedFor(m) &&
        !split &&
        m.status == 'confirmed' &&
        !m.isEffectivelyEnded()) {
      return FilledButton(
        onPressed: m.flag('canStart')
            ? () => context.push(AppRoutes.sessionLobbyFor(m.id))
            : null,
        child: Text(context.l10n.enpDetailStartMeeting),
      );
    }
    if (m != null &&
        remote &&
        owns &&
        allowedFor(m) &&
        !split &&
        m.status == 'in_session' &&
        m.flag('canRejoin') &&
        !m.isEffectivelyEnded()) {
      // ENP-008 / N-02: Join when in_session && canRejoin and window not past.
      return FilledButton(
        onPressed: () => context.push(AppRoutes.sessionLobbyFor(m.id)),
        child: Text(context.l10n.enpDetailJoinMeeting),
      );
    }
    if (!widget.review && r.status == 'quote_sent') {
      return FilledButton(
        onPressed: _busy ? null : () => _quoteReview(r),
        child: Text(context.l10n.enpDetailReviewQuote),
      );
    }
    // R-09 / §2.3 / N-02: ended (server or schedule window) → "Session ended".
    final EnpRecord endedSource = m ?? r;
    if (!widget.review && endedSource.isEffectivelyEnded()) {
      return FilledButton(
        onPressed: null,
        child: Text(context.l10n.enpDetailSessionEnded),
      );
    }
    return null;
  }

  /// Header ⋯: Reschedule, QChat, Copy reference; Cancel last (destructive) — §2.3.
  List<({String key, String label, VoidCallback? onTap})> _menu(EnpRecord r) {
    if (_ctc) return const [];
    final EnpRecord? m = _meeting;
    final bool owns = m?.ownedBy(widget.profile.id) ?? false;
    final String ref = r.text(
      'referenceCode',
      r.text('referenceNumber', r.id),
    );
    return <({String key, String label, VoidCallback? onTap})>[
      if (m != null && _canReschedule(m))
        (
          key: 'reschedule',
          label: DailyStrings.reschedule(l10n),
          onTap: _busy ? null : () => _reschedule(m),
        ),
      if (r.text('clientId').isNotEmpty)
        (
          key: 'qchat',
          label: DailyStrings.qchatClient(l10n),
          onTap: _busy ? null : () => _messageClient(r),
        ),
      if (ref.isNotEmpty)
        (
          key: 'copy',
          label: context.l10n.enpDetailCopyReference,
          onTap: () async {
            await Clipboard.setData(ClipboardData(text: ref));
            if (!mounted) return;
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(context.l10n.enpDetailReferenceCopied)),
            );
          },
        ),
      if (m != null &&
          owns &&
          <String>[
            'pending',
            'quote_sent',
            'confirmed',
            'in_session',
          ].contains(m.status))
        (
          key: 'cancel',
          label: context.l10n.enpDetailCancelAppointment,
          onTap: !_busy && allowedFor(m)
              ? () => _act(() => widget.onCancel(m))
              : null,
        ),
    ];
  }

  /// One sticky primary only; secondary / destructive live in the header ⋯ (§2.3).
  Widget? _footer(EnpRecord r) {
    final Widget? primary = _primary(r);
    if (primary == null) return null;
    return QStickyFooter(
      children: <Widget>[
        SizedBox(height: AppSizing.actionHeight, child: primary),
      ],
    );
  }

  Widget actions(EnpRecord r) {
    // Every button here would act on the CTC; the web does that for now.
    if (_ctc) return EnpCtcNote(heading: widget.review ? r.ctcHeading : null);
    final m = _meeting;
    final owns = m?.ownedBy(widget.profile.id) ?? false;
    final remote =
        m != null && ['remote', 'hybrid'].contains(m.text('sessionMode'));
    final children = m?.data['childAppointmentIds'] as List? ?? [];
    final slots =
        m
            ?.objects('sessionSignerSlots')
            .where((s) => s['role'] != 'enp')
            .toList() ??
        [];
    final split =
        children.isNotEmpty &&
        slots
                .map(
                  (s) =>
                      (DateTime.tryParse(
                            '${s['scheduledAt']}',
                          )?.millisecondsSinceEpoch ??
                          0) ~/
                      60000,
                )
                .toSet()
                .length >
            1;
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        if (m != null &&
            remote &&
            owns &&
            allowedFor(m) &&
            !split &&
            m.status == 'confirmed' &&
            !m.flag('canStart'))
          OutlinedButton(
            onPressed: () => context.push(AppRoutes.sessionLobbyFor(m.id)),
            child: Text(context.l10n.enpDetailPrepareLobby),
          ),
        if (m != null && owns && allowedFor(m) && split)
          for (var i = 0; i < children.length; i++) ...[
            OutlinedButton(
              onPressed:
                  _children['${children[i]}']?.flag('canStart') == true ||
                      (_children['${children[i]}']?.status == 'in_session' &&
                          _children['${children[i]}']?.flag('canRejoin') ==
                              true)
                  ? () => context.push(
                      AppRoutes.sessionLobbyFor('${children[i]}'),
                    )
                  : null,
              child: Text(() {
                final signer = i < slots.length
                    ? role('${slots[i]['role']}')
                    : context.l10n.enpDetailSignerNumber(i + 1);
                return _children['${children[i]}']?.status == 'in_session'
                    ? context.l10n.enpDetailJoinSignerMeeting(signer)
                    : context.l10n.enpDetailStartSignerMeeting(signer);
              }()),
            ),
            if (_children['${children[i]}']?.status == 'confirmed' &&
                _children['${children[i]}']?.flag('canStart') != true)
              OutlinedButton(
                onPressed: () =>
                    context.push(AppRoutes.sessionLobbyFor('${children[i]}')),
                child: Text(context.l10n.enpDetailPrepareLobby),
              ),
          ],
        if (widget.review && _ienReady(r))
          EnpIenEntry(
            key: ValueKey('ien-${r.id}'),
            review: r,
            sessionEnpEmail: widget.profile.email,
            enabled: !_busy && allowedFor(r),
            onChanged: _load,
          ),
        // The web offers it on the paid IEN booking too.
        if (!widget.review && _ienReview != null && _ienReady(_ienReview!))
          EnpIenEntry(
            key: ValueKey('ien-${_ienReview!.id}'),
            review: _ienReview!,
            sessionEnpEmail: widget.profile.email,
            enabled: !_busy && allowedFor(_ienReview!),
            // A session already live was prepared, so nothing is left to gate.
            gated: r.status == 'confirmed',
            onChanged: _load,
          ),
        if (m != null && remote && !allowedFor(m))
          Text(
            widget.profile.identityStatus.isVerified
                ? widget.profile.commissionBlockReason ??
                      context.l10n.enpDetailYourCommissionIsNot
                : context.l10n.enpDetailVerifyIdentityOnProfile,
          ),
      ],
    );
  }

  /// The appointment whose direct payment this record is waiting on, while quoted.
  /// A booking is its own appointment; a document review's payment sits on the
  /// appointment its quote created (`quoteAppointmentId`, present only when the fee is
  /// above zero). Null means there is nothing to confirm.
  String? _paymentAppointmentId(EnpRecord r) {
    if (r.status != 'quote_sent') return null;
    final id = widget.review ? r.text('quoteAppointmentId') : r.id;
    return id.isEmpty ? null : id;
  }

  String role(String value) => switch (value) {
    'principal' => context.l10n.enpDetailClient,
    'witness' => context.l10n.enpDetailWitness,
    'credible_witness' => context.l10n.enpDetailCredibleWitness,
    'enp' => 'ENP',
    _ => value.replaceAll('_', ' '),
  };
  /// Reschedule (spec §4.2.1): a white full-height sheet; REN saves every signer's slot
  /// through `PUT /appointments/{id}/ren-signer-slots` against the **parent** appointment
  /// when [r] is a split child (web `renRescheduleTargetAppointmentId`); a consultation
  /// saves one time through `PUT /appointments/{id}/consultation-schedule`.
  Future<void> _reschedule(EnpRecord r) async {
    if (r.isConsultation) {
      final result = await showRescheduleSheet(
        context,
        title: DailyStrings.consultationReschedule(l10n),
        liveWarning: r.status == 'in_session'
            ? context.l10n.enpDetailRescheduleChargeWarning
            : null,
        entries: [
          RescheduleEntry(
            label: context.l10n.enpDetailConsultation,
            current: r.date('scheduledAt'),
          ),
        ],
      );
      final when = result?[0];
      if (when == null || !mounted) return;
      await _act(() => rescheduleConsultation(api.dio, r.id, when));
      return;
    }
    var target = r;
    final targetId = rescheduleTargetId(r.id, r.text('parentAppointmentId'));
    if (targetId != r.id) {
      try {
        target = await api.appointment(targetId);
      } catch (_) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(DailyStrings.rescheduleFailedParent(l10n))),
          );
        }
        return;
      }
    }
    if (!mounted) return;
    final slots = target
        .objects('sessionSignerSlots')
        .map((s) => Map<String, dynamic>.from(s))
        .toList();
    final editable = [
      for (final s in slots)
        if (s['role'] != 'enp') s,
    ];
    final result = await showRescheduleSheet(
      context,
      title: DailyStrings.rescheduleTitle(l10n),
      liveWarning: target.status == 'in_session'
          ? context.l10n.enpDetailRescheduleChargeWarning
          : null,
      entries: [
        for (final s in editable)
          RescheduleEntry(
            label: [
              role('${s['role']}'),
              if ('${s['name'] ?? ''}'.trim().isNotEmpty) '${s['name']}'.trim(),
            ].join(' · '),
            current: DateTime.tryParse('${s['scheduledAt']}'),
          ),
      ],
    );
    if (result == null || result.isEmpty || !mounted) return;
    for (final e in result.entries) {
      editable[e.key]['scheduledAt'] = e.value.toUtc().toIso8601String();
    }
    final times = [
      for (final s in editable) DateTime.parse('${s['scheduledAt']}'),
    ]..sort();
    if (times.isEmpty) return;
    for (final s in slots.where((s) => s['role'] == 'enp')) {
      s['scheduledAt'] = times.last.toUtc().toIso8601String();
    }
    await _act(() => api.reschedule(target.id, slots));
  }

  /// Mockup 03 / §2.3 white body: Documents → Signers → Payment → eDST →
  /// schedules → Recording. Review-only timeline / status stay after.
  Widget upload(EnpRecord r) {
    final files = r.objects('files');
    final amount =
        ((r.data['quoteTotalPhp'] as num?) != null &&
                (r.data['quoteTotalPhp'] as num) > 0
            ? r.data['quoteTotalPhp'] as num
            : null) ??
        files.fold<num>(0, (sum, f) => sum + ((f['feePhp'] as num?) ?? 0));
    final timeline = steps(r);
    final completed = timeline.where((s) => s.state == 'complete').length;
    final status = _meeting == null
        ? (context.l10n.enpDetailStatus, reviewDescription(r))
        : summary(_meeting!);
    final EnpRecord scheduleSource = _meeting ?? r;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        card(context.l10n.enpDetailDocumentsSection, <Widget>[
          for (final f in files) widget.fileBuilder(f),
          if (files.isEmpty) Text(context.l10n.enpDetailNoDocuments),
          item(
            context.l10n.enpDetailDocuments,
            '${files.length} document${files.length == 1 ? '' : 's'}',
          ),
          item(
            r.isConsultation ? context.l10n.enpDetailLawyer : 'ENP',
            r.text('enpName', context.l10n.enpDetailNotAssigned),
          ),
          item(
            context.l10n.enpDetailQuote,
            amount > 0 || r.text('quoteSentAt').isNotEmpty
                ? money(amount)
                : context.l10n.enpDetailNotQuotedYet,
          ),
          if (r.isConsultation)
            item(
              context.l10n.enpDetailDuration,
              duration(r.number('quoteDurationMinutes')),
            ),
          Text(
            context.l10n.enpDetailCreatedMode(
              date(r.data['createdAt']),
              r.modeLabel,
            ),
            style: TextStyle(
              fontSize: AppTypeScale.caption.fontSize,
              color: Theme.of(context).hintColor,
            ),
          ),
          _qredits(r),
        ]),
        _signersSection(scheduleSource),
        _paymentSection(r),
        _edstSection(r),
        _schedulesSection(scheduleSource),
        if (_meeting != null &&
            _meeting!.text('sessionMode') == 'hybrid' &&
            _meeting!.ownedBy(widget.profile.id) &&
            allowedFor(_meeting!) &&
            !_meeting!.isConsultation &&
            (_meeting!.data['childAppointmentIds'] as List? ?? []).isEmpty &&
            _meeting!.text('parentAppointmentId').isEmpty &&
            ['confirmed', 'in_session'].contains(_meeting!.status))
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.md),
            child: OutlinedButton(
              onPressed: _busy ? null : () => _hybrid(_meeting!),
              child: Text(context.l10n.enpDetailSignerSetup),
            ),
          ),
        if (!r.isConsultation &&
            ['remote', 'hybrid'].contains(r.text('sessionMode')))
          _recordingSection(r),
        card(
          context.l10n.enpDetailTimelineHistory,
          <Widget>[
            Text(
              context.l10n.enpDetailUpdatedAt(date(r.data['updatedAt'])),
              style: const TextStyle(fontSize: AppTypeScale.sizeCompact),
            ),
            const SizedBox(height: AppSpacing.lg),
            for (var i = 0; i < timeline.length; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.xl),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    CircleAvatar(
                      radius: 16,
                      backgroundColor: EnpTheme.primary.withValues(alpha: .1),
                      child: timeline[i].state == 'complete'
                          ? const Icon(Icons.check, size: 16)
                          : Text(
                              '${i + 1}',
                              style: const TextStyle(
                                fontSize: AppTypeScale.sizeCompact,
                              ),
                            ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            timeline[i].title,
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          if (timeline[i].state != 'complete')
                            badge(
                              timeline[i].state == 'current'
                                  ? context.l10n.enpDetailInProgress
                                  : context.l10n.enpDetailPending,
                            ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            timeline[i].description,
                            style: TextStyle(
                              fontSize: AppTypeScale.caption.fontSize,
                              height: 1.5,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            date(timeline[i].time),
                            style: const TextStyle(
                              fontSize: AppTypeScale.sizeCompact,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
          ],
          description: r.isConsultation
              ? context.l10n.enpDetailEveryStepOfThis
              : context.l10n.enpDetailEveryStepOfThis2,
        ),
        card(status.$1, <Widget>[
          Text(context.l10n.enpDetailProgress(completed, timeline.length)),
          const SizedBox(height: AppSpacing.xs),
          LinearProgressIndicator(value: completed / timeline.length),
          const SizedBox(height: AppSpacing.sm),
          Text(context.l10n.enpDetailNextStep(next(r))),
        ], description: status.$2),
        if (r.status == 'open')
          card(
            context.l10n.enpApptsNewUploadTitle,
            <Widget>[Text(context.l10n.enpApptsNewUploadBody)],
          ),
      ],
    );
  }

  Future<Map<String, dynamic>> _loadEstimate(String id) =>
      api.estimate(id).timeout(_estimateTimeout).then((estimate) {
        if (estimate['totalTokens'] is! num ||
            estimate['availableTokens'] is! num ||
            (estimate['breakdown'] != null && estimate['breakdown'] is! List)) {
          throw const FormatException('Unexpected Qredit estimate');
        }
        _lastEstimates[id] = estimate;
        return estimate;
      });

  /// Session Qredit estimate for a review (relocated from list cards, R-17).
  Widget _qredits(EnpRecord r) {
    if (!['open', 'pending', 'quote_sent', 'approved'].contains(r.status)) {
      return const SizedBox.shrink();
    }
    final Future<Map<String, dynamic>> future =
        _estimates.putIfAbsent(r.id, () => _loadEstimate(r.id));
    return FutureBuilder<Map<String, dynamic>>(
      future: future,
      builder: (BuildContext ctx, AsyncSnapshot<Map<String, dynamic>> snapshot) {
        final Map<String, dynamic>? p = snapshot.data ?? _lastEstimates[r.id];
        return Container(
          margin: const EdgeInsets.only(top: AppSpacing.md),
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(
            border: Border.all(color: AppSemanticColors.borderSubtle),
            borderRadius: BorderRadius.circular(AppRadius.card),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Text(
                ctx.l10n.enpApptsEstimateTitle,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: AppSpacing.xs),
              if (p == null && snapshot.hasError) ...<Widget>[
                Text(ctx.l10n.enpApptsEstimateUnavailable),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => setState(() {
                      _estimates.remove(r.id);
                    }),
                    child: Text(ctx.l10n.enpDashTryAgain),
                  ),
                ),
              ] else if (p == null)
                Text(ctx.l10n.enpApptsEstimateLoading)
              else ...<Widget>[
                ...mapList(p['breakdown'] ?? []).map(
                  (Map<String, dynamic> b) => Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: AppSpacing.xxs,
                    ),
                    child: Row(
                      children: <Widget>[
                        Expanded(child: Text(b['label'].toString())),
                        Text(b['tokens'].toString()),
                      ],
                    ),
                  ),
                ),
                const Divider(color: AppSemanticColors.borderSubtle),
                Row(
                  children: <Widget>[
                    Expanded(
                      child: Text(
                        ctx.l10n.enpApptsTotal,
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                    Flexible(
                      child: Text(
                        ctx.l10n.enpApptsQreditsAmount(
                          p['totalTokens'].toString(),
                        ),
                        textAlign: TextAlign.end,
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
                if (p['meetingTimeNote'] is String)
                  Text(
                    p['meetingTimeNote'] as String,
                    style: Theme.of(ctx).textTheme.bodySmall,
                  ),
                const SizedBox(height: AppSpacing.xs),
                Text(ctx.l10n.enpApptsBalance(p['availableTokens'].toString())),
                if ((p['tokenDebt'] as num? ?? 0) > 0)
                  Text(
                    ctx.l10n.enpApptsOutstanding(p['tokenDebt'].toString()),
                    style: TextStyle(color: Theme.of(ctx).colorScheme.error),
                  ),
              ],
            ],
          ),
        );
      },
    );
  }

  Widget session(EnpRecord r) {
    final (String statusTitle, String statusBody) = summary(r);
    final count = r.number('documentsCount');
    final docLabel = context.l10n.enpDetailDocCount(count);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        card(context.l10n.enpDetailDocumentsSection, <Widget>[
          Text(context.l10n.enpDetailDocsCurrentlyAttached(docLabel)),
          item(context.l10n.enpDetailDocuments, docLabel),
          item(
            r.isConsultation
                ? context.l10n.enpDetailLawyer
                : context.l10n.enpDetailNotary,
            r.text('enpName'),
          ),
          item(context.l10n.enpDetailSession, r.modeLabel),
          if (r.isConsultation) ...<Widget>[
            item(
              context.l10n.enpDetailDuration,
              duration(r.number('durationMinutes')),
            ),
            item(
              context.l10n.enpDetailService,
              context.l10n.enpDetailConsultation,
            ),
          ] else
            item(
              context.l10n.enpDetailNotarization,
              {
                    'acknowledgment': context.l10n.enpDetailAcknowledgment,
                    'jurat': context.l10n.enpDetailJurat,
                    'oath_affirmation': context.l10n.enpDetailOathAffirmation,
                    'copy_certification':
                        context.l10n.enpDetailCopyCertification,
                    'signature_witnessing':
                        context.l10n.enpDetailSignatureWitnessing,
                  }[r.text('notarizationType')] ??
                  r.text('notarizationType'),
            ),
          if (r.status == 'quote_sent' && r.text('quoteNotes').isNotEmpty)
            item(context.l10n.enpDetailQuoteNotes, r.text('quoteNotes')),
          Text(
            statusBody,
            style: TextStyle(
              fontSize: AppTypeScale.caption.fontSize,
              color: Theme.of(context).hintColor,
              height: 1.5,
            ),
          ),
        ]),
        _signersSection(r),
        _paymentSection(r),
        _edstSection(r),
        _schedulesSection(r),
        if (allowedFor(r) &&
            r.ownedBy(widget.profile.id) &&
            !r.isConsultation &&
            ['confirmed', 'in_session'].contains(r.status) &&
            ['remote', 'hybrid'].contains(r.text('sessionMode'))) ...<Widget>[
          if (r.text('sessionMode') == 'hybrid' &&
              (r.data['childAppointmentIds'] as List? ?? []).isEmpty &&
              r.text('parentAppointmentId').isEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: OutlinedButton(
                onPressed: _busy ? null : () => _hybrid(r),
                child: Text(context.l10n.enpDetailSignerSetup),
              ),
            ),
          if (_children.isEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.md),
              child: OutlinedButton(
                onPressed: _busy ? null : () => _invite(r),
                child: Text(context.l10n.enpDetailInviteWitnessPrincipalButton),
              ),
            )
          else
            ...guestInvites(r),
        ],
        if (!r.isConsultation &&
            ['remote', 'hybrid'].contains(r.text('sessionMode')))
          _recordingSection(r),
        // Status heading kept reachable (was the old top card title).
        card(statusTitle, <Widget>[
          Text(
            statusBody,
            style: TextStyle(
              fontSize: AppTypeScale.caption.fontSize,
              height: 1.5,
              color: Theme.of(context).hintColor,
            ),
          ),
        ]),
      ],
    );
  }

  Widget _signersSection(EnpRecord r) {
    final List<Map<String, dynamic>> slots = r
        .objects('sessionSignerSlots')
        .where((Map<String, dynamic> s) => s['role'] != 'enp')
        .toList();
    final List<Map<String, dynamic>> parties = r.objects('signingParties');
    return card(context.l10n.enpDetailSignersSection, <Widget>[
      if (slots.isEmpty && parties.isEmpty)
        Text(
          context.l10n.enpDetailPending,
          style: TextStyle(color: Theme.of(context).hintColor),
        )
      else ...<Widget>[
        for (final Map<String, dynamic> s in slots)
          _signerRow(
            name: '${s['name'] ?? ''}'.trim().isEmpty
                ? r.clientName
                : '${s['name']}'.trim(),
            roleLabel: role('${s['role']}'),
            statusLabel: '${s['status'] ?? s['signingStatus'] ?? ''}'.trim(),
          ),
        if (slots.isEmpty)
          for (final Map<String, dynamic> p in parties)
            _signerRow(
              name: '${p['name'] ?? p['displayName'] ?? ''}'.trim().isEmpty
                  ? r.clientName
                  : '${p['name'] ?? p['displayName']}'.trim(),
              roleLabel: role('${p['role'] ?? 'principal'}'),
              statusLabel: '${p['status'] ?? p['signingStatus'] ?? ''}'.trim(),
            ),
      ],
    ]);
  }

  Widget _signerRow({
    required String name,
    required String roleLabel,
    required String statusLabel,
  }) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Text(
              '$name · $roleLabel',
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          ),
          if (statusLabel.isNotEmpty)
            QStatusBadge.enp(
              label: statusLabel.replaceAll('_', ' '),
              status: statusLabel,
            ),
        ],
      ),
    );
  }

  Widget _paymentSection(EnpRecord r) {
    final String? payId = _ctc ? null : _paymentAppointmentId(r);
    final String channel = r.text(
      'paymentChannel',
      r.text('bookingPaymentMethod'),
    );
    final num quoted = r.number('quoteTotalPhp');
    final Object? paidRaw = r.data['paidAt'] ?? r.data['paymentPaidAt'];
    final bool hasPaidAt = DateTime.tryParse('$paidRaw') != null;
    final String paidAt = hasPaidAt ? date(paidRaw) : '';
    return card(
      context.l10n.enpDetailPaymentSection,
      <Widget>[
        if (channel.isNotEmpty || quoted > 0)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.sm),
            child: Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    <String>[
                      if (channel.isNotEmpty) channel,
                      if (paidAt.isNotEmpty)
                        context.l10n.enpDetailPaidOn(paidAt),
                    ].where((String s) => s.isNotEmpty).join(' · '),
                    style: TextStyle(color: Theme.of(context).hintColor),
                  ),
                ),
                if (quoted > 0)
                  Text(
                    money(quoted),
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      color: AppPalette.navy,
                      fontFeatures: <FontFeature>[FontFeature.tabularFigures()],
                    ),
                  ),
              ],
            ),
          ),
        if (r.data['appliedSavedPaymentCredit'] is Map) ...<Widget>[
          Text(context.l10n.enpDetailSavedPaymentApplied),
          Text(
            money(
              ((r.data['appliedSavedPaymentCredit'] as Map)['amountPhp']
                      as num?) ??
                  0,
            ),
          ),
        ] else if (r.status == 'cancelled')
          Text(
            r.text('refundRequestStatus').isNotEmpty
                ? context.l10n.enpDetailRefundStatus(
                    r.text('refundRequestStatus').replaceAll('_', ' '),
                  )
                : r.text(
                    'declineReason',
                    context.l10n.enpDetailThisAppointmentIsNo,
                  ),
          )
        else if (r.status == 'ended')
          OutlinedButton(
            onPressed: _busy ? null : () => _receipt(r),
            child: Text(context.l10n.enpDetailPaymentReceipt),
          )
        else if (payId == null &&
            channel.isEmpty &&
            quoted == 0 &&
            r.data['appliedSavedPaymentCredit'] is! Map)
          Text(context.l10n.enpDetailNoPaymentChanges),
        if (payId != null)
          EnpExternalPaymentCard(
            key: ValueKey('direct-payment-$payId'),
            appointmentId: payId,
            onChanged: _load,
          ),
      ],
      description: r.isConsultation
          ? context.l10n.enpDetailCurrentPaymentReceiptAnd
          : context.l10n.enpDetailCurrentPaymentReceiptAnd2,
    );
  }

  Widget _edstSection(EnpRecord r) {
    final String receipt = r.text(
      'edstReceiptNumber',
      r.text('edstReceiptNo', r.text('dstReceiptNumber')),
    );
    return card(context.l10n.enpDetailEdstSection, <Widget>[
      Text(
        receipt.isEmpty ? context.l10n.enpDetailEdstNotIssued : receipt,
        style: TextStyle(
          color: receipt.isEmpty
              ? Theme.of(context).hintColor
              : AppPalette.navy,
        ),
      ),
    ]);
  }

  Widget _schedulesSection(EnpRecord r) {
    final List<Map<String, dynamic>> slots = r
        .objects('sessionSignerSlots')
        .where((Map<String, dynamic> s) => s['role'] != 'enp')
        .toList();
    return card(context.l10n.enpDetailSchedulesSection, <Widget>[
      if (slots.isEmpty)
        item(context.l10n.enpDetailSchedule, date(r.data['scheduledAt']))
      else ...<Widget>[
        for (final Map<String, dynamic> s in slots)
          item(role('${s['role']}'), date(s['scheduledAt'])),
        Text(
          context.l10n.enpDetailSignLastNote,
          style: const TextStyle(fontSize: AppTypeScale.sizeCompact),
        ),
      ],
    ]);
  }

  Widget _recordingSection(EnpRecord r) {
    return card(context.l10n.enpDetailRecordingSection, <Widget>[
      item(
        context.l10n.enpDetailRecording,
        r.flag('clientRecordingRequested')
            ? (r.flag('enpRecordingRequested')
                  ? context.l10n.enpDetailYesClientAndEnp
                  : context.l10n.enpDetailYesClientOnly)
            : (r.flag('enpRecordingRequested')
                  ? context.l10n.enpDetailYesEnpOnly
                  : context.l10n.enpDetailNo),
      ),
      Text(
        context.l10n.enpDetailRecordingAccessNote,
        style: const TextStyle(
          fontSize: AppTypeScale.sizeCompact,
          height: 1.5,
        ),
      ),
    ]);
  }

  Future<void> _quoteReview(EnpRecord r) => _act(() async {
    final files = await api.attachments(r.id);
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(context.l10n.enpDetailReviewQuote),
        content: SizedBox(
          width: AppSizing.dialogContentWidth,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(r.title),
                const SizedBox(height: AppSpacing.md),
                item(
                  context.l10n.enpDetailProposedMeeting,
                  date(r.data['scheduledAt']),
                ),
                for (final f in files)
                  item(
                    '${f['documentName'] ?? f['documentType'] ?? context.l10n.enpDetailDocument}',
                    money((f['feePhp'] as num?) ?? 0),
                  ),
                item(
                  context.l10n.enpDetailQuotedTotal,
                  money((r.data['quoteTotalPhp'] as num?) ?? 0),
                ),
                if (r.text('quoteNotes').isNotEmpty)
                  item(context.l10n.enpDetailNotes, r.text('quoteNotes')),
                Text(context.l10n.enpDetailWaitingClientPay),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(context.l10n.msgProfileClose),
          ),
        ],
      ),
    );
  });

  Future<void> _receipt(EnpRecord r) => _act(() async {
    final payment = await api.payment(r.id);
    if (!mounted) return;
    final breakdown = Map<String, dynamic>.from(
      payment['breakdown'] as Map? ?? {},
    );
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(context.l10n.enpDetailPaymentReceipt),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(r.title),
              const SizedBox(height: AppSpacing.md),
              for (final entry in {
                'notarialFeePhp': r.isConsultation
                    ? context.l10n.enpDetailLawyerSFee
                    : context.l10n.enpDetailNotarialFee,
                'qreditsFeePhp': context.l10n.enpDetailSessionQredits,
                'convenienceFeePhp': context.l10n.enpDetailConvenienceFee,
                'processingFeePhp': context.l10n.enpDetailProcessingFee,
                'vatPhp': 'VAT',
                'totalPhp': context.l10n.enpDetailTotal,
              }.entries)
                item(entry.value, money((breakdown[entry.key] as num?) ?? 0)),
              item(
                context.l10n.enpDetailPaymentStatus,
                payment['paid'] == true
                    ? context.l10n.enpDetailPaid
                    : '${payment['status'] ?? context.l10n.enpDetailPending}',
              ),
              if (payment['bookingPaymentMethod'] != null)
                item(
                  context.l10n.enpDetailPaymentMethod,
                  '${payment['bookingPaymentMethod']}',
                ),
              // The receipt reference (PAL-72), the same number the client is shown.
              if (payment['referenceNumber'] case final String ref
                  when ref.trim().isNotEmpty)
                item(context.l10n.enpDetailReferenceNumber, ref.trim()),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(context.l10n.msgProfileClose),
          ),
        ],
      ),
    );
  });

  List<Widget> guestInvites(EnpRecord r) {
    final ids = r.data['childAppointmentIds'] as List? ?? [];
    final slots = r
        .objects('sessionSignerSlots')
        .where((s) => s['role'] != 'enp')
        .toList();
    var skippedPrincipal = false;
    final widgets = <Widget>[];
    for (var i = 0; i < ids.length && i < slots.length; i++) {
      final kind = '${slots[i]['role']}';
      if (kind == 'principal' && !skippedPrincipal) {
        skippedPrincipal = true;
        continue;
      }
      if (!['principal', 'witness'].contains(kind)) continue;
      final child = _children['${ids[i]}'];
      if (child == null) continue;
      widgets.add(
        OutlinedButton(
          onPressed: _busy ? null : () => _invite(child, lockedRole: kind),
          child: Text(
            context.l10n.enpDetailInviteRoleDate(
              role(kind),
              date(slots[i]['scheduledAt']),
            ),
          ),
        ),
      );
    }
    return widgets;
  }

  Future<void> _invite(EnpRecord r, {String? lockedRole}) async {
    final email = TextEditingController();
    final form = GlobalKey<FormState>();
    var intendedRole = lockedRole ?? 'witness', appearance = 'remote';
    final send = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => AlertDialog(
          title: Text(context.l10n.enpDetailInviteDialogTitle),
          content: Form(
            key: form,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: InputDecoration(
                    labelText: context.l10n.enpDetailEmail,
                  ),
                  validator: (v) =>
                      RegExp(
                        r'^[^\s@]+@[^\s@]+\.[^\s@]+$',
                      ).hasMatch(v?.trim() ?? '')
                      ? null
                      : context.l10n.enpDetailEnterAValidEmail,
                ),
                DropdownButtonFormField<String>(
                  initialValue: intendedRole,
                  isExpanded: true,
                  itemHeight: null,
                  isDense: false,
                  decoration: InputDecoration(
                    labelText: context.l10n.enpDetailRole,
                  ),
                  items: [
                    DropdownMenuItem(
                      value: 'witness',
                      child: Text(context.l10n.enbRoleWitness),
                    ),
                    DropdownMenuItem(
                      value: 'principal',
                      child: Text(context.l10n.enbRolePrincipal),
                    ),
                  ],
                  onChanged: lockedRole != null
                      ? null
                      : (v) => update(() => intendedRole = v!),
                ),
                if (r.text('sessionMode') == 'hybrid')
                  DropdownButtonFormField<String>(
                    initialValue: appearance,
                    isExpanded: true,
                    itemHeight: null,
                    isDense: false,
                    decoration: InputDecoration(
                      labelText: context.l10n.enpDetailAppearance,
                    ),
                    items: [
                      DropdownMenuItem(
                        value: 'remote',
                        child: Text(context.l10n.enpDetailRenMeetingLink),
                      ),
                      DropdownMenuItem(
                        value: 'in_person',
                        child: Text(context.l10n.enpDetailIenSigningLink),
                      ),
                    ],
                    onChanged: (v) => update(() => appearance = v!),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(context.l10n.commonCancel),
            ),
            OutlinedButton(
              onPressed: () {
                if (form.currentState!.validate()) Navigator.pop(ctx, false);
              },
              child: Text(context.l10n.enpDetailCopyInviteLink),
            ),
            FilledButton(
              onPressed: () {
                if (form.currentState!.validate()) Navigator.pop(ctx, true);
              },
              child: Text(context.l10n.enpDetailSendInvite),
            ),
          ],
        ),
      ),
    );
    final recipient = email.text.trim();
    // The outgoing dialog can still read its controller during its transition.
    await Future<void>.delayed(const Duration(milliseconds: 300));
    email.dispose();
    if (send == null || !mounted) return;
    await _act(() async {
      final result = await api.invite({
        'appointmentId': r.id,
        'recipientEmail': recipient,
        'intendedRole': intendedRole,
        'sendEmail': send,
        if (r.text('sessionMode') == 'hybrid') 'appearanceMode': appearance,
      });
      if (!send) {
        await Clipboard.setData(
          ClipboardData(text: '${result['joinMeetingUrl']}'),
        );
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              send
                  ? context.l10n.enpDetailInviteEmailSent
                  : context.l10n.enpDetailInviteLinkCopied,
            ),
          ),
        );
      }
    });
  }

  Future<void> _hybrid(EnpRecord r) => _act(() async {
    final setup = await api.hybridSetup(r.id);
    final slots = mapList(
      setup['slots'] ?? [],
    ).map((s) => Map<String, dynamic>.from(s)).toList();
    var enpAppearance = setup['enpAppearanceMode'] as String?;
    if (!mounted) return;
    final save = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => AlertDialog(
          title: Text(context.l10n.enpDetailSignerSetup),
          content: SizedBox(
            width: AppSizing.dialogContentWidth,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(context.l10n.enpDetailSignerSetupIntro),
                  DropdownButtonFormField<String>(
                    initialValue: enpAppearance,
                    isExpanded: true,
                    itemHeight: null,
                    isDense: false,
                    decoration: InputDecoration(
                      labelText: context.l10n.enpDetailEnpAppearance,
                    ),
                    items: [
                      DropdownMenuItem(
                        value: 'remote',
                        child: Text(context.l10n.enpDetailRenRemote),
                      ),
                      DropdownMenuItem(
                        value: 'in_person',
                        child: Text(context.l10n.enpDetailIenInPerson),
                      ),
                    ],
                    onChanged: (v) => update(() => enpAppearance = v),
                  ),
                  for (var i = 0; i < slots.length; i++) ...[
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      slots[i]['isBookingClient'] == true
                          ? context.l10n.enpDetailClientPrincipal
                          : role('${slots[i]['role']}'),
                    ),
                    if (slots[i]['isBookingClient'] != true)
                      TextFormField(
                        initialValue: slots[i]['email'] as String?,
                        keyboardType: TextInputType.emailAddress,
                        decoration: InputDecoration(
                          labelText: context.l10n.enpDetailEmail,
                        ),
                        onChanged: (v) => slots[i]['email'] = v.trim(),
                      ),
                    DropdownButtonFormField<String>(
                      initialValue: slots[i]['appearanceMode'] as String?,
                      // The selected label gets the field's width and wraps instead of being cut
                      // (MQA-10, iOS 11/3: "IEN — signing link" overflowed by 34 px at 200%). A
                      // dense field keeps one line whatever the item height, so both are set.
                      isExpanded: true,
                      itemHeight: null,
                      isDense: false,
                      decoration: InputDecoration(
                        labelText: context.l10n.enpDetailAppearance,
                      ),
                      items: [
                        DropdownMenuItem(
                          value: 'remote',
                          child: Text(context.l10n.enpDetailRenMeetingLink),
                        ),
                        DropdownMenuItem(
                          value: 'in_person',
                          child: Text(context.l10n.enpDetailIenSigningLink),
                        ),
                      ],
                      onChanged: (v) =>
                          update(() => slots[i]['appearanceMode'] = v),
                    ),
                  ],
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(context.l10n.commonCancel),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: Text(context.l10n.enpDetailSaveSignerSetup),
            ),
          ],
        ),
      ),
    );
    if (save != true) return;
    final booking = slots
        .where((s) => s['isBookingClient'] == true)
        .firstOrNull;
    await api.saveHybridSetup({
      'appointmentId': r.id,
      if (booking?['appearanceMode'] != null)
        'clientAppearanceMode': booking!['appearanceMode'],
      'enpAppearanceMode': ?enpAppearance,
      'guests': slots
          .where(
            (s) =>
                s['isBookingClient'] != true &&
                '${s['email'] ?? ''}'.trim().isNotEmpty,
          )
          .map(
            (s) => {
              'role': s['role'],
              'email': s['email'],
              if (s['appearanceMode'] != null)
                'appearanceMode': s['appearanceMode'],
            },
          )
          .toList(),
    });
  });

  @override
  Widget build(BuildContext context) {
    ref.listen(enpAppointmentEventsProvider, (_, next) {
      if (next is AsyncData<int> &&
          _foreground &&
          (ModalRoute.of(context)?.isCurrent ?? false)) {
        _load();
      }
    });
    final EnpRecord? r = _row;
    final String title = r == null
        ? context.l10n.enpApptsTitle
        : r.displayTitle(documentFallback: context.l10n.enpApptsDocument);
    final List<({String key, String label, VoidCallback? onTap})> menu =
        r == null ? const [] : _menu(r);
    return Scaffold(
      backgroundColor: Theme.of(context).colorScheme.surface,
      bottomNavigationBar: r == null ? null : _footer(r),
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
              child: QPageHeader.pushed(
                title: title,
                onBack: () => Navigator.of(context).maybePop(),
                trailing: menu.isEmpty
                    ? null
                    : QHeaderOverflowButton(
                        key: const Key('enp-detail-more'),
                        tooltip: DailyStrings.moreActions(l10n),
                        onSelected: (String key) =>
                            menu.firstWhere((e) => e.key == key).onTap?.call(),
                        itemBuilder: (_) => <PopupMenuEntry<String>>[
                          for (final item in menu)
                            PopupMenuItem<String>(
                              value: item.key,
                              enabled: item.onTap != null,
                              height: AppSizing.minTouchTarget,
                              child: Text(
                                item.label,
                                style: item.key == 'cancel'
                                    ? const TextStyle(color: AppPalette.accentRed)
                                    : null,
                              ),
                            ),
                        ],
                      ),
              ),
            ),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  children: <Widget>[
                    if (_error != null)
                      QPageErrorState(
                        message: context.l10n.enpSharedCouldntLoad,
                        onRetry: _load,
                      ),
                    if (r == null && _error == null)
                      QPageLoadingState(
                        label: context.l10n.shellLoadingLabel,
                      ),
                    if (r != null) ...<Widget>[
                      _summaryBlock(r),
                      const SizedBox(height: AppSpacing.md),
                      actions(r),
                      if (_busy) const LinearProgressIndicator(),
                      if (widget.review) upload(r) else session(r),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Grey summary card at the top of the detail (mockup 03 / §2.3).
  /// Single grey card on white page — not grey-on-grey (ENP-011).
  Widget _summaryBlock(EnpRecord r) {
    final EnpRecord statusSource = _meeting ?? r;
    final String statusText = widget.review
        ? reviewLabel(r)
        : statusSource.displayStatusLabel();
    final String ref = r.text(
      'referenceCode',
      r.text('referenceNumber', r.id.length <= 8 ? r.id : r.id.substring(0, 8)),
    );
    final EnpRecord? meeting = _meeting;
    final String schedule = widget.review && meeting == null
        ? r.text(
            'enpName',
            r.status != 'open'
                ? context.l10n.enpDetailWaitingForEnpAssignment
                : r.isConsultation
                ? context.l10n.enpDetailSharedPoolWaitingFor
                : context.l10n.enpDetailSharedPoolWaitingFor2,
          )
        : date((meeting ?? r).data['scheduledAt']);
    final EnpRecord modeSource = meeting ?? r;
    final int mins = modeSource.number('durationMinutes') > 0
        ? modeSource.number('durationMinutes')
        : r.number('quoteDurationMinutes');
    final String modeDuration = <String>[
      modeSource.modeLabel,
      if (mins > 0) '$mins min',
    ].join(' · ');
    final num quoted = r.number('quoteTotalPhp') > 0
        ? r.number('quoteTotalPhp')
        : (meeting?.number('quoteTotalPhp') ?? 0);
    final String initials = () {
      final String name = r.clientName.trim();
      if (name.isEmpty) return '?';
      final List<String> parts = name.split(RegExp(r'\s+'));
      if (parts.length == 1) return parts.first[0].toUpperCase();
      return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
    }();
    Widget labeled(String label, String value) => Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          SizedBox(
            width: 112,
            child: Text(
              label,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
    return QSoftCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          CircleAvatar(
            radius: 22,
            backgroundColor: Theme.of(context).colorScheme.primaryContainer,
            child: Text(
              initials,
              style: Theme.of(context).textTheme.titleSmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Expanded(
                      child: Text(
                        r.clientName.isEmpty ? '—' : r.clientName,
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    QStatusBadge.enp(
                      label: statusText,
                      status: statusSource.isEffectivelyEnded()
                          ? 'ended'
                          : r.status,
                    ),
                  ],
                ),
                Text(
                  context.l10n.enpDetailRefLabel(ref),
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
                labeled(context.l10n.enpDetailScheduleLabel, schedule),
                labeled(context.l10n.enpDetailModeDurationLabel, modeDuration),
                if (quoted > 0 || r.text('quoteSentAt').isNotEmpty)
                  labeled(
                    context.l10n.enpDetailQuotedTotalLabel,
                    money(quoted),
                  ),
                if (r.isConsultation || _ctc)
                  Wrap(
                    spacing: AppSpacing.xs,
                    children: <Widget>[
                      if (r.isConsultation)
                        badge(context.l10n.enpDetailConsultation),
                      if (_ctc) badge(context.l10n.enpCtcBadge),
                    ],
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
