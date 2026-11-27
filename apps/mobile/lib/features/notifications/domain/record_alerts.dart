import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// Which side of a record the signed-in user is on.
///
/// **Decided by role because the events carry no actor.** Every payload below is an id and a
/// status, nothing more, and most are emitted to both the client and the lawyer. Without
/// this, a lawyer who sends a quote is told "Your quote is ready" about their own action —
/// the same defect `WN-268` fixed for messages, where a user was notified of a note they had
/// just written.
enum AlertAudience { client, lawyer }

/// The server's own Socket.IO event names that become in-app notifications.
///
/// Every one is emitted with `emitToUser`, so the connection `MessageAlerts` already holds
/// hears it without joining a room. Emitters, for whoever changes one:
///
/// - `appointments:updated`: `appointments.service.ts`, `wallet.service.ts`, the payment
///   webhook; carries `{appointmentId, status}`.
/// - `document-review:updated`: `document-review-requests.service.ts` (`claim` → pending,
///   `sendQuote` → quote_sent); carries `{reviewRequestId, status}`.
/// - `document-review:open` / `:pending`: the same service, to lawyers only — the open pool
///   and a request sent to one lawyer directly.
/// - `session:signer-notarization-ready`: `session-signer-queue.service.ts`, to the one
///   signer whose turn it is.
/// - `identity:updated`: `hyperverge-webhook.service.ts`, when the identity check returns.
///
/// **No invitation event exists.** The server emails an invitee and tells no signed-in user
/// live, so the Invitation switch has no producer until the backend sends one (CON-BE-6).
abstract final class RecordAlertEvents {
  static const String appointmentUpdated = 'appointments:updated';
  static const String reviewUpdated = 'document-review:updated';
  static const String reviewOpen = 'document-review:open';
  static const String reviewPending = 'document-review:pending';
  static const String signerReady = 'session:signer-notarization-ready';
  static const String identityUpdated = 'identity:updated';

  static const List<String> all = <String>[
    appointmentUpdated,
    reviewUpdated,
    reviewOpen,
    reviewPending,
    signerReady,
    identityUpdated,
  ];
}

/// The notification for one server event, or `null` when it is not news for [audience].
///
/// **Fixed words per event** (Miguel, 2026-10-06): the payload names no document, and
/// reading the title back would cost a request per event for a line the lock screen
/// redacts anyway. The tap carries the user to the record, where the details are.
///
/// **Keyed on record and status**, so the same moment emitted twice — confirmation is
/// emitted both when the quote is accepted and when the payment webhook lands — replaces
/// one card and one banner rather than stacking two.
PushPayload? recordAlertFor(
  String event,
  Object? data, {
  required AlertAudience audience,
  required AppL10n l10n,
  required DateTime at,
}) {
  if (data is! Map<Object?, Object?>) return null;
  final String? appointmentId = _text(data['appointmentId']);
  final String? reviewId = _text(data['reviewRequestId']);
  final String? status = _text(data['status']);
  final bool lawyer = audience == AlertAudience.lawyer;

  PushPayload alert(
    String recordId,
    NotificationCategory category,
    String title,
    String body,
    String path,
  ) => PushPayload(
    id: 'rt:$event:$recordId:${status ?? ''}',
    category: category,
    title: title,
    body: body,
    sentAt: at,
    deepLinkPath: path,
  );

  switch (event) {
    case RecordAlertEvents.appointmentUpdated:
      if (appointmentId == null) return null;
      final String lobby = AppRoutes.sessionLobbyFor(appointmentId);
      return switch ((status, lawyer)) {
        // Paid and booked. For a consultation this is also the moment it can be joined.
        ('confirmed', false) => alert(
          appointmentId,
          NotificationCategory.session,
          l10n.notAlertBookedTitle,
          l10n.notAlertBookedBody,
          lobby,
        ),
        ('confirmed', true) => alert(
          appointmentId,
          NotificationCategory.session,
          l10n.notAlertClientPaidTitle,
          l10n.notAlertClientPaidBody,
          AppRoutes.enpAppointments,
        ),
        // The lawyer opened the room. Theirs to do, so only the client hears it; and it is
        // the session category, the one allowed through quiet hours.
        ('in_session', false) => alert(
          appointmentId,
          NotificationCategory.session,
          l10n.notAlertRoomOpenTitle,
          l10n.notAlertRoomOpenBody,
          lobby,
        ),
        ('ended', false) => alert(
          appointmentId,
          NotificationCategory.session,
          l10n.notAlertSessionDoneTitle,
          l10n.notAlertSessionDoneBody,
          AppRoutes.documents,
        ),
        // `cancelled` is left out on purpose: either side can cancel and the payload does
        // not say which, so the person who cancelled would be told they had.
        _ => null,
      };
    case RecordAlertEvents.reviewUpdated:
      // Only the lawyer's acts are news, and only to the client: the claim and the quote.
      // **`approved` is the client's own act**, set inside `acceptQuote` when they accept
      // and pay, so it raises nothing; the booking alert already says what happened
      // (found on the device, 2026-10-06). `open` is left out too: it means "back in the
      // pool" after a rejection and also after an expiry, and the payload does not say
      // which.
      if (reviewId == null || lawyer) return null;
      return switch (status) {
        'pending' => alert(
          reviewId,
          NotificationCategory.document,
          l10n.notAlertAcceptedTitle,
          l10n.notAlertAcceptedBody,
          AppRoutes.documents,
        ),
        'quote_sent' => alert(
          reviewId,
          NotificationCategory.document,
          l10n.notAlertQuoteReadyTitle,
          l10n.notAlertQuoteReadyBody,
          AppRoutes.requestQuoteFor(reviewId),
        ),
        _ => null,
      };
    case RecordAlertEvents.reviewOpen || RecordAlertEvents.reviewPending:
      if (reviewId == null || !lawyer) return null;
      final bool direct = event == RecordAlertEvents.reviewPending;
      return alert(
        reviewId,
        NotificationCategory.document,
        direct ? l10n.notAlertDirectRequestTitle : l10n.notAlertNewRequestTitle,
        l10n.notAlertNewRequestBody,
        AppRoutes.enpAppointments,
      );
    case RecordAlertEvents.signerReady:
      // Sent only to the signer whose turn it is, so no audience check.
      if (appointmentId == null) return null;
      return alert(
        appointmentId,
        NotificationCategory.session,
        l10n.notAlertYourTurnTitle,
        l10n.notAlertYourTurnBody,
        AppRoutes.sessionLobbyFor(appointmentId),
      );
    case RecordAlertEvents.identityUpdated:
      return alert(
        _text(data['transactionId']) ?? 'identity',
        NotificationCategory.account,
        l10n.notAlertIdentityTitle,
        l10n.notAlertIdentityBody,
        AppRoutes.home,
      );
  }
  return null;
}

String? _text(Object? raw) => raw is String && raw.isNotEmpty ? raw : null;
