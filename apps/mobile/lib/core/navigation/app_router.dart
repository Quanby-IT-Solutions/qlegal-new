import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/step_back.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/auth/presentation/screens/sign_in_code_route.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/feature_gate.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/presentation/screens/profile_route.dart';
import 'package:mobile/features/others/presentation/screens/others_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/choose_option_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/features/auth/presentation/screens/otp_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_screen.dart';
import 'package:mobile/features/enp/presentation/documents/enp_available_documents_screen.dart';
import 'package:mobile/features/enp/presentation/my_documents/enp_notarized_list_screen.dart';
import 'package:mobile/features/enp/presentation/notarial_book/enp_notarial_book_screen.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_request_detail_screen.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_requests_screen.dart';
import 'package:mobile/features/enp/presentation/templates/enp_templates_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_billing_account_detail_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_billing_accounts_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_invite_qr_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_qredits_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_recordings_screen.dart';
import 'package:mobile/features/enp/presentation/more/enp_more_screen.dart';
import 'package:mobile/features/enp/presentation/stats/enp_activity_stats_screen.dart';
import 'package:mobile/features/enp/presentation/whats_new/enp_whats_new_screen.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_route.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_route.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_route.dart';
import 'package:mobile/features/payment/presentation/screens/external_payment_route.dart';
import 'package:mobile/features/payment/presentation/screens/payment_route.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/signing/presentation/screens/signing_holding_screen.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_route.dart';
import 'package:mobile/features/request/presentation/screens/offers_route.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/confirm_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/terms_acceptance_route.dart';
import 'package:mobile/features/onboarding/presentation/terms_acceptance.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';
import 'package:mobile/features/delivery/domain/enp_commission_status.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';
import 'package:mobile/features/session/domain/signing_scan.dart';
import 'package:mobile/features/home/presentation/screens/qr_content_screen.dart';
import 'package:mobile/features/request/presentation/screens/enp_client_invite_route.dart';

part 'app_router.g.dart';

/// Named route paths used across the app.
class AppRoutes {
  AppRoutes._();

  /// ONB-1 — Annex A screen 1. The first screen a user without a session sees.
  static const welcome = '/onboarding/welcome';

  /// ONB-2 — Annex A screen 2.
  static const howItWorks = '/onboarding/how-it-works';

  /// ONB-3 — Annex A screen 3.
  static const chooseOption = '/onboarding/choose-option';

  /// ONB-4 — Annex A screen 4.
  static const yourName = '/onboarding/your-name';

  /// ONB-5 — Annex A screen 5.
  static const yourEmail = '/onboarding/your-email';

  /// ONB-6 — Annex A screen 6.
  static const verifyEmail = '/onboarding/verify-email';

  /// PAL-111 — the email code step for a signed-in user, **outside Annex A**.
  ///
  /// `/onboarding/verify-email` is an Annex A screen, and rule 2 of `RouteRules.resolve`
  /// sweeps a finished user off every Annex A screen back to Home — so an account that
  /// skipped the code at sign-up ("Verify later", "I'm just exploring") could never reach
  /// it again from Home, Documents, Messages or Profile. This path is not an onboarding
  /// screen, so the sweep leaves it alone. It is pushed, and pops `true` once the address
  /// is confirmed.
  static const confirmEmail = '/confirm-email';

  /// SHIP-13 — the step that asks a signed-in account to accept the Terms of Use and the
  /// Privacy Policy. Outside Annex A for the reason [confirmEmail] is: a finished account
  /// must not be swept off it. Reached by the router while the profile says the acceptance
  /// is owed, and by the terms interceptor on a `403 Terms acceptance required`.
  static const termsAcceptance = '/terms-acceptance';

  /// ONB-7 — Annex A screen 7. Registered by ONB-11 so a resume can land on it; the
  /// screen and its held provider belong to ONB-7 (`R-04`).
  static const identityIntro = '/onboarding/identity';

  /// ONB-8 — Annex A screen 8.
  static const idCapture = '/onboarding/id-capture';

  /// ONB-9 — Annex A screen 9.
  static const liveness = '/onboarding/liveness';

  /// ONB-10 — Annex A screen 10. Reached with `?outcome=pending` when a human still has
  /// to look; the query carries it so a resumed launch lands in the right state rather
  /// than congratulating someone whose review is still open (ONB-11).
  static const onboardingSuccess = '/onboarding/success';

  /// The value of `outcome` that selects the pending-review state.
  static const pendingReviewOutcome = 'pending';

  /// REQ-1 — the notarisation request wizard. Matches `IntentDestination.notarizeRoute`,
  /// which ONB-3 reserved and ONB-10 has been routing to.
  static const requestWizard = '/request/new';

  /// DOC-1's add-document flow, opened from the wizard's first step (`WN-170`).
  ///
  /// A child of the wizard's path rather than a sibling: it is a step *inside* making a
  /// request, and a user who deep-links straight here should arrive with the wizard beneath
  /// them to go back to.

  /// VID-1 — the pre-join lobby for a notarial session.
  static const sessionLobby = '/session/lobby';

  /// The lobby for one appointment (`WN-190`).
  ///
  /// **A query parameter rather than a path segment**, because the lobby is reachable
  /// without an appointment — the route, its registry entry and its gate all predate this
  /// and stay as they are. `SessionLobbyRoute` has always taken an `appointmentId`; the
  /// router simply never passed one, so its location and readiness checks were skipped for
  /// every user who arrived.
  static String sessionLobbyFor(String appointmentId) =>
      '$sessionLobby?appointmentId=$appointmentId';

  /// VID-2 — the live notarial session.
  static const sessionLive = '/session/live';

  /// IEN-2 — the in-person sign page, at web's own path so a signing link parses the same
  /// on both. `documentFileId` and `role` are query parameters, as on web.
  static const ienSign = '/appointments/:id/ien-sign';

  /// QSIGN's signing page on web (`/appointments/:id/qsign-sign?documentFileId=&role=`).
  /// A link to it opens the app through the OS (App Links / Universal Links, QA D5), and
  /// lands on the in-app sign page, which keeps the statement and presence gate in front
  /// of the act — the same mapping a link inside a message gets (`appointmentLinkFrom`).
  static const qsignSign = '/appointments/:id/qsign-sign';

  /// Where a [qsignSign] link goes: [ienSignFor] with the link's document and role.
  static String qsignSignTarget(String appointmentId, Uri link) => ienSignFor(
    appointmentId,
    documentFileId: link.queryParameters['documentFileId']?.trim(),
    role: link.queryParameters['role']?.trim(),
  );

  /// IEN-4 — the notarial book and the sealed PDF, at web's own path. The notary's book
  /// QR code and the scanner (IEN-5) land here.
  static const ienEnbSign = '/appointments/:id/enb-sign';

  static String ienEnbSignFor(String appointmentId) =>
      '/appointments/${Uri.encodeComponent(appointmentId)}/enb-sign';

  static String ienSignFor(
    String appointmentId, {
    String? documentFileId,
    String? role,
  }) {
    final Map<String, String> query = <String, String>{
      if (documentFileId != null && documentFileId.isNotEmpty)
        'documentFileId': documentFileId,
      if (role != null && role.isNotEmpty) 'role': role,
    };
    return Uri(
      path: '/appointments/${Uri.encodeComponent(appointmentId)}/ien-sign',
      queryParameters: query.isEmpty ? null : query,
    ).toString();
  }

  /// Where a notary's scanned signing code opens (IEN-5, PAL-137).
  ///
  /// **An in-person link opens the in-person sign page with its document and role; a
  /// book-signing link opens the notarial book page (IEN-4).**
  static String signingScanLocation(SigningScan scan) => switch (scan.kind) {
    SigningScanKind.book => ienEnbSignFor(scan.appointmentId),
    SigningScanKind.inPerson => ienSignFor(
      scan.appointmentId,
      documentFileId: scan.documentFileId,
      role: scan.role,
    ),
  };

  /// INV-1 — an invitation opened from a link. The token is a path parameter, so a
  /// universal link maps to a route without a query string a mail client might strip.
  static const invitation = '/invitation';

  /// INV-1 — the resolved form, with the token.
  static const invitationWithToken = '/invitation/:token';

  /// The concrete path for one invitation — `context.go`, and the [ReturnPath] the
  /// switch-account control records to come back here once the invited account signs in.
  static String invitationFor(String token) => '$invitation/$token';

  /// SGN-1 — onboarding intent (b). Matches `IntentDestination.signRoute`, which ONB-3
  /// reserved so the mapping could be proven before the flow existed.
  static const signing = '/sign';

  /// REQ-2 — payment for a notarisation request.
  static const requestPayment = '/request/payment';

  /// Paying a notary directly (GCash, Maya, bank transfer) and uploading proof. Keyed on the
  /// quote's own payment appointment, not on the review request the quote screen is keyed on.
  static const requestExternalPayment = '/request/pay-direct/:id';

  static String requestExternalPaymentFor(String appointmentId) =>
      '/request/pay-direct/$appointmentId';

  /// WIR-14 — the notary's quote for one appointment, and the two ways out of it.
  static const requestQuote = '/request/quote/:id';

  static String requestQuoteFor(String appointmentId) =>
      '/request/quote/$appointmentId';

  /// The open-pool offers on one request, and the tap that assigns a notary.
  ///
  /// **A separate screen from [requestQuote], because the user's act is different**: a
  /// quote is accepted or declined, offers are compared. Choosing one materialises the
  /// quote server-side, and the user arrives at [requestQuote] immediately after.
  static const requestOffers = '/request/offers/:id';

  static String requestOffersFor(String requestId) =>
      '/request/offers/$requestId';

  /// WIR-5 — a notary's booking link. **Not INV-1's signer invitation**: this is a link a
  /// notary shares so clients can book with them, which is the opposite direction (`WN-048`).
  static const bookingInvite = '/book/:token';

  /// An independent ENP's client-invite QR, at web's own address so one printed QR works
  /// in both places. Web serves `/join/enp/<token>`; this is where a scan of it lands.
  static const enpClientInvite = '/join/enp/:token';

  static String enpClientInviteFor(String token) =>
      '/join/enp/${Uri.encodeComponent(token)}';

  /// The camera, for any QLegal QR.
  ///
  /// **The scanner existed and had no door.** `ScanDocumentCodeScreen` shipped with
  /// `WN-254` behind the verify action on a notarized document the user already had — so
  /// the one thing a QR is for, reading a code off something you are holding, was
  /// reachable only after the app already knew about it.
  static const scan = '/scan';

  /// SET-1 — Settings, and the three screens it leads to.
  static const settings = '/settings';

  /// SET-2 — the client's profile, and the form that edits it.
  ///
  /// Under Settings because that is the door: the account card at the top of Settings
  /// opens it. A path of its own rather than a surface held in Settings' state, so the
  /// system back gesture returns to the profile from the form rather than dropping the
  /// user out of both.
  static const settingsProfile = '/settings/profile';
  static const settingsProfileEdit = '/settings/profile/edit';
  static const settingsAppearance = '/settings/appearance';
  static const settingsLanguage = '/settings/language';
  static const settingsNotifications = '/settings/notifications';

  /// SET-1 / FR-SET-05 — the legal documents, and one of them.
  ///
  /// The document is a path segment rather than a query parameter: a link to the Privacy
  /// Policy is a link to a *page*, and it has to survive being mailed to someone.
  static const settingsLegal = '/settings/legal';
  static const settingsLegalDocument = '/settings/legal/:document';

  /// The concrete path for one document — `LegalDocumentKind.slug` supplies the segment.
  static String settingsLegalDocumentFor(String slug) => '$settingsLegal/$slug';

  /// DEL-1 — Annex A-2 screen 9, the completion screen.
  static const deliveryCompleted = '/document/completed';

  /// DEL-1 — the notarized document with its notarial details and verification reference.
  /// Also NOT-1's deep-link target for "your document is ready".
  static const notarizedDocument = '/document/notarized';

  /// AUTH-3 — the "Can't get in?" chooser (FR-AU-07).
  static const recovery = '/login/recovery';

  /// AUTH-3 — reset by email.
  static const recoveryEmail = '/login/recovery/email';

  /// AUTH-2 — the OTP challenge. Its own route rather than a dialog over sign-in: AC 1
  /// requires the screen to be single-purpose, and a modal keeps the form behind it in the
  /// semantics tree for a screen reader to wander back into.
  static const mfaOtp = '/login/verify';

  static const login = '/login';

  /// Signing in with an emailed one-time code (`WN-089`).
  ///
  /// Nested under `/login` because it is a way *into* the same door, not a separate one —
  /// and because `RouteRules` already treats everything under `/login` as an auth route.
  static const loginCode = '/login/code';

  /// NAV-1 — Annex A-2 screen 1. Where intent (d) lands, and the shell's first tab.
  static const home = '/';
  static const enpAppointments = '/enp-appointments';

  /// NAV-1 — the Documents tab. DOC-2 owns the list; NAV-1 owns the destination.
  static const documents = '/documents';

  /// NAV-1 — the Notifications tab. NOT-1 owns the content.
  static const notifications = '/notifications';

  /// NAV-1 — the Help tab. SUP-1 owns the content.
  static const help = '/help';

  /// WN-260 — the Messages surface, at web's own address. A pushed route, not a fifth
  /// destination: Annex A-2 fixes the bar at four and DES-04 forbids inventing another.
  static const messages = '/messages';

  /// VD-26 — the Others tab: account, preferences, notifications, help and sign-out.
  static const others = '/others';

  // ---------------------------------------------------------------- ENP native pages
  //
  // Registered up front by ENP phase 0 so the later phases never edit the router. Each
  // points at the page's screen file; a page that is still a stub keeps the same route
  // and parameters when it is built out.

  /// The ENP Documents tab: uploads open for quotes (the available documents page).
  static const enpAvailable = '/enp-available';

  /// Upload for client, opened from the + fan.
  static const enpUploadForClient = '/enp-upload-for-client';

  /// The native Notarial Book (ENB).
  static const enpNotarialBook = '/enp-notarial-book';

  /// Notarial record requests (inspection and reproduction): list and detail.
  static const enpRecordRequests = '/enp-record-requests';
  static const enpRecordRequestDetail = '/enp-record-requests/:requestId';
  static String enpRecordRequestDetailFor(String requestId) =>
      '/enp-record-requests/${Uri.encodeComponent(requestId)}';

  /// The notary's own notarized documents.
  static const enpNotarized = '/enp-notarized';

  /// Legal document templates.
  static const enpTemplates = '/enp-templates';

  /// Session recordings.
  static const enpRecordings = '/enp-recordings';

  /// Billing accounts: list and detail.
  static const enpBillingAccounts = '/enp-billing-accounts';
  static const enpBillingAccountDetail = '/enp-billing-accounts/:accountId';
  static String enpBillingAccountDetailFor(String accountId) =>
      '/enp-billing-accounts/${Uri.encodeComponent(accountId)}';

  /// Qredits and vouchers.
  static const enpQredits = '/enp-qredits';

  /// The notary's client invite QR.
  static const enpInviteQr = '/enp-invite-qr';

  /// Practice charts and former Home activity tiles (More → Practice).
  static const enpActivityStats = '/enp-activity-stats';

  /// What's new changelog (same static entries as web WhatsNewMenu).
  static const enpWhatsNew = '/enp-whats-new';
}

/// Settings and Profile's "Verify my identity" (PAL-111): the address is confirmed first.
///
/// The server refuses an identity check to an unconfirmed address with a 403, so the code
/// step comes before screen 7 and the user lands on it once the address is confirmed.
Future<void> _verifyIdentity(BuildContext context) async {
  if (!await confirmEmailFirst(context) || !context.mounted) return;
  unawaited(context.push(AppRoutes.identityIntro));
}

/// Remembers a guarded location so FR-AU-04 can return the user to it.
///
/// Skips the ways in and Annex A: sign-in is not somewhere to come back to, and onboarding
/// resumes by step through ONB-11 rather than by path.
void _recordReturnPath(Ref ref, String location) {
  if (!ref.read(hasValidSessionProvider)) return;
  if (RouteRules.isAuthRoute(location)) return;
  if (RouteRules.isOnboardingScreen(location) ||
      RouteRules.isSuccess(location)) {
    return;
  }
  ref
      .read(sessionControllerProvider)
      .markLocation(ReturnPath(route: RouteRules.path(location)));
}

/// Claims a tapped notification's destination, if this pass can honour it (FR-NOT-03).
///
/// **Only when the gate is already satisfied.** `RouteRules` would answer a link into a
/// session route, tapped while signed out, by sending the user to sign-in — and the link
/// would be spent on that bounce, so signing in would land them on Home having lost what
/// they tapped. Left parked instead, it is claimed by the pass that runs after sign-in,
/// which is AC4's "redirects through sign-in and resumes the target".
///
/// The gate is read, not re-decided: anything past `open` waits for a session and the
/// router's own rules handle the rest, including the browse-only user who needs the
/// verification explanation rather than a bounce.
String? _claimNotificationTap(Ref ref, String location) {
  final PendingDeepLink holder = ref.read(pendingDeepLinkProvider);
  final DeepLinkIntent? intent = holder.peek();
  if (intent == null) return null;

  final ({bool claim, String? redirect}) outcome = deepLinkClaim(
    intent: intent,
    isOpenRoute: RouteRegistry.byPath(intent.path)?.gate == RouteGate.open,
    hasSession: ref.read(hasValidSessionProvider),
    location: location,
  );
  if (outcome.claim) holder.take();
  return outcome.redirect;
}

/// Provides the [GoRouter] instance configured with redirect logic
/// based on onboarding and authentication state.
///
/// Uses [refreshListenable] so the **same** GoRouter instance re-evaluates
/// its redirect whenever auth or onboarding state changes, instead of
/// recreating the router (which would not trigger a navigation).
@Riverpod(keepAlive: true)
GoRouter appRouter(Ref ref) {
  // A notifier that fires whenever auth or onboarding state changes,
  // telling GoRouter to re-run its redirect callback.
  final refreshNotifier = ValueNotifier<int>(0);

  // A tap arrives from the OS, outside any navigation, so nothing else would ask the
  // redirect to look again.
  final ValueNotifier<int> tapSignal = ref.read(notificationTapSignalProvider);
  void onTapSignal() => refreshNotifier.value++;
  tapSignal.addListener(onTapSignal);
  ref.onDispose(() => tapSignal.removeListener(onTapSignal));

  // Starts the listener that parks tapped notifications. Read rather than watched: this
  // provider is app-lived and must not rebuild the router when it resolves.
  ref.read(notificationTapRouterProvider);

  ref.listen(hasCompletedOnboardingProvider, (_, _) {
    refreshNotifier.value++;
  });
  // AUTH-1: expiry, sign-out and session issuance all re-run the redirect, so a session
  // ending mid-task moves the user without a screen having to notice.
  ref.listen(hasValidSessionProvider, (_, _) {
    refreshNotifier.value++;
  });

  // ONB-11: the resume point is resolved asynchronously — the vault read is a platform
  // channel and the server call is a network hop. Re-running the redirect when it lands is
  // what turns "screen 1 for a moment, then screen 6" into landing on screen 6.
  ref.listen(onboardingResumeControllerProvider, (_, _) {
    refreshNotifier.value++;
  });
  // SHIP-13: the profile arrives after the session does, and an acceptance recorded here
  // changes it again. Either moves the user to or from the acceptance step, so the redirect
  // looks again.
  ref.listen(isTermsAcceptancePendingProvider, (_, _) {
    refreshNotifier.value++;
  });
  // MQA-2: a review that starts or ends moves the account to or from the review screen.
  ref.listen(isIdentityUnderReviewProvider, (_, _) {
    refreshNotifier.value++;
  });
  // WIR-7 — a ChangeNotifier rather than Riverpod state, so it is listened to directly.
  // Both providers are kept alive, so neither side outlives the other.
  ref.read(mfaChallengeProvider).addListener(() {
    refreshNotifier.value++;
  });

  // ONB-11 — the resume redirect fires **once**, when the resolved point arrives.
  //
  // Without this the redirect would be self-defeating: the first pass (before the vault
  // read and the server call return) has no resume point, so it parks the user on screen
  // 1 — and screen 1 is an Annex A route, which the "leave them where they are" branch
  // then protects from every later pass. The user would be pinned to the screen they were
  // parked on while the answer sat unused.
  bool resumeApplied = false;

  final router = GoRouter(
    initialLocation: AppRoutes.home,
    debugLogDiagnostics: true,
    // MQA-13 S: tells the help pill when a sheet or dialog is open (`OpenPopupsObserver`).
    observers: <NavigatorObserver>[ref.read(openPopupsObserverProvider)],
    refreshListenable: refreshNotifier,
    redirect: (context, state) {
      // ONB-11 / FR-ON-RES-01 — every arrival at an Annex A screen is recorded as the
      // furthest point reached. Done here rather than per screen for the reason FND-4
      // gives for the support context: a screen that forgets is a user who loses their
      // place, and the forgetting is invisible until someone's battery dies.
      _recordOnboardingStep(ref, state.matchedLocation);

      // FND-4 / FR-SUP-03 — the route the support context reports.
      //
      // **Here rather than in a `NavigatorObserver`** (`WN-270`). The observer was
      // attached to the root `GoRouter`, which observes the root navigator only, and the
      // four tabs are `StatefulShellRoute` branches with a navigator each — so it never
      // saw an arrival at Home, Documents, Notifications or Help. The context stayed
      // `'unknown'` and every support conversation opened by saying so. `redirect` runs
      // for the whole match list on every navigation, branch changes included, which is
      // the same reason ONB-11's step recorder lives on this line.
      _recordSupportRoute(ref, state.name ?? state.matchedLocation);

      // FR-AU-04 — where to come back to if the session ends mid-task (`WN-120`).
      //
      // Recorded here for the reason `SessionController.markLocation` gives: "a screen that
      // forgets is a user who signs back in and lands on the home page having lost their
      // place". Its own doc said the route shell would call it and nothing did, so the
      // whole return path was dead.
      //
      // Only guarded routes, and only while signed in. A way-in screen is not a place to
      // return to — recording `/login` would send the user back to sign-in after signing
      // in — and Annex A has its own resume (ONB-11) which knows about steps rather than
      // paths.
      _recordReturnPath(ref, state.matchedLocation);

      // FR-NOT-03 / AC-F-05 — the user tapped a notification. Ahead of the ordinary rules
      // because it is an explicit destination the user chose, where those rules answer
      // the question "where should someone who has not chosen end up".
      final String? tapped = _claimNotificationTap(ref, state.matchedLocation);
      if (tapped != null) return tapped;

      // The rules themselves live in `RouteRules.resolve`, a pure function (`WN-083`).
      // This closure keeps only what it must: reading the providers, and latching the
      // one-shot resume jump. Everything that *decides* is testable without an app.
      // Peeked rather than taken: `resolve` is a pure function and may decide not to use
      // it, and a value consumed by a decision that did not happen is a return the user
      // never got.
      final String? returnTo = ref
          .read(sessionControllerProvider)
          .returnPath
          ?.route;

      final RouteDecision decision = RouteRules.resolve(
        location: state.matchedLocation,
        isOnboardingDone: ref.read(hasCompletedOnboardingProvider),
        // AUTH-1's session layer, and the only thing the rules consult (D-02, `WN-107`).
        hasSession: ref.read(hasValidSessionProvider),
        returnTo: returnTo,
        resume: ref.read(onboardingResumeControllerProvider).value,
        resumeApplied: resumeApplied,
        mfaPending: ref.read(mfaChallengeProvider).isPending,
        termsPending: ref.read(isTermsAcceptancePendingProvider),
        identityUnderReview: ref.read(isIdentityUnderReviewProvider),
      );
      if (decision.applyResume) resumeApplied = true;
      // Spent only when it is actually used, so one interruption buys exactly one return.
      if (returnTo != null && decision.redirect == returnTo) {
        ref.read(sessionControllerProvider).takeReturnPath();
      }
      return decision.redirect;
    },
    routes: [
      GoRoute(
        path: AppRoutes.welcome,
        name: AppRoutes.welcome,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: WelcomeScreen(
            // Pushed, not `go` — see `stepBack`. A forward step that replaces the stack throws
            // away whatever entered the flow, and every back button after it has to guess.
            onGetStarted: () => context.push(AppRoutes.howItWorks),
            // AUTH-1 owns the sign-in flow; ONB-1 owns only the entry to it. Pushed, like
            // Get started (MQA-1): with `go` the stack was replaced, so Android's Back on
            // Sign in closed the app instead of returning here.
            onSignIn: () => context.push(AppRoutes.login),
            // **Always shown, and the condition it replaced was unsatisfiable.**
            //
            // AC 4 scopes this entry to "a returning user without a session", and it was
            // gated on `hasCompletedOnboardingProvider` to express that. But on a fresh
            // install the app **cannot tell** a returning user from a new one — the flag is
            // a local preference, so a reinstall or a new handset reads false for someone
            // who has had an account for a year. Worse, the flag being true is exactly the
            // state in which rule 2 above redirects Welcome to `/login` before this builder
            // runs, so the control appeared only where it could never be seen and was hidden
            // wherever the user was actually stuck (`WN-082`).
            //
            // The costs are not symmetric. A first-time user ignores a subordinate link; a
            // returning user without one walks five screens or — as ONB-1's own AC 4 note
            // warns — "makes a second account".
            showSignIn: true,
            // The language shortcut. Wired here because the screen stays provider-free
            // (see `WelcomeScreen.languageControl`); draws nothing until the catalogue
            // offers a second locale. **Kept last on purpose** — ONB1-T10 asserts against
            // a fixed-length slice of this call, and an argument added above `showSignIn`
            // pushes it out of the window.
            languageControl: const QLanguageChip(),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.howItWorks,
        name: AppRoutes.howItWorks,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: HowItWorksScreen(
            onContinue: () => context.push(AppRoutes.chooseOption),
            onSignIn: () => context.push(AppRoutes.login),
            // SF-21: back returns to screen 1 with nothing lost — this screen collects no
            // input, so "nothing lost" is a property of the screen rather than of a guard.
            onBack: () => stepBack(context, AppRoutes.welcome),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.chooseOption,
        name: AppRoutes.chooseOption,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: Consumer(
            builder: (context, ref, _) => ChooseOptionScreen(
              selected: ref.watch(onboardingIntentControllerProvider),
              // Records the choice and nothing else: picking a row is reversible, and
              // advancing on the tap took the decision away from the user.
              onChoose: (intent) => ref
                  .read(onboardingIntentControllerProvider.notifier)
                  .choose(intent),
              onContinue: () => context.push(AppRoutes.yourName),
              // **Screen 1 is for people opening the app for the first time.** A
              // user who reached screen 3 by tapping "Sign Up" on the sign-in screen has
              // already found the app; sending them back to "Let's get started" offers a
              // tour of a building they are standing in (`WN-112`'s reasoning, applied to
              // the way out as well as the way in).
              onBack: () => stepBack(context, AppRoutes.howItWorks),
            ),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.yourName,
        name: AppRoutes.yourName,
        pageBuilder: (context, state) =>
            QPage.hierarchical(context, state, child: const YourNameRoute()),
      ),
      GoRoute(
        path: AppRoutes.yourEmail,
        name: AppRoutes.yourEmail,
        pageBuilder: (context, state) =>
            QPage.hierarchical(context, state, child: const YourEmailRoute()),
      ),
      GoRoute(
        path: AppRoutes.verifyEmail,
        name: AppRoutes.verifyEmail,
        pageBuilder: (context, state) =>
            QPage.hierarchical(context, state, child: const VerifyEmailRoute()),
      ),
      // PAL-111 — the email code step for a signed-in user. Not an Annex A screen, so a
      // finished account is not swept off it (see `AppRoutes.confirmEmail`).
      GoRoute(
        path: AppRoutes.confirmEmail,
        name: AppRoutes.confirmEmail,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const ConfirmEmailRoute(),
        ),
      ),
      // SHIP-13 — the Terms and Privacy acceptance. No Back: it is a gate, and the router
      // sends an account that owes it here from everywhere else.
      GoRoute(
        path: AppRoutes.termsAcceptance,
        name: AppRoutes.termsAcceptance,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const TermsAcceptanceRoute(),
        ),
      ),
      // REQ-1 — the destination ONB-3's `notarize` intent has pointed at since ONB-10.
      // Outside the tabbed shell: the wizard is a task with its own progress indicator,
      // and a bottom bar mid-way through it invites the user to walk out of what they
      // are doing (the same rule the registry applies to onboarding).
      GoRoute(
        path: AppRoutes.requestWizard,
        name: AppRoutes.requestWizard,
        // NFR-REL-05 — `/platform-modules/notarize` pauses new notarizations without a
        // store release. Anything already in progress is untouched, and the copy says so.
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.notarize,
            onGetHelp: () => context.go(AppRoutes.help),
            child: const RequestWizardRoute(),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.sessionLive,
        name: AppRoutes.sessionLive,
        pageBuilder: (context, state) {
          // **Read once.** Two expressions that must agree is the shape that let a
          // disabled button and its stated reason drift apart (`WN-184`); the room name
          // is derived from the ticket rather than re-extracted beside it.
          //
          // Carried as `extra` rather than in the path because a join token is a
          // capability, and a capability does not belong in a URL that gets logged,
          // restored and shared (SEC-03).
          final Object? extra = state.extra;
          final ({JoinTicket ticket, String appointmentId, bool withCamera})?
          handoff =
              extra
                  is ({
                    JoinTicket ticket,
                    String appointmentId,
                    bool withCamera,
                  })
              ? extra
              : null;
          final JoinTicket? ticket = handoff?.ticket;
          return QPage.hierarchical(
            context,
            state,
            child: FeatureGate(
              flag: FeatureFlag.sessions,
              onGetHelp: () => context.go(AppRoutes.help),
              child: NotarialSessionRoute(
                ticket: ticket,
                appointmentId: handoff?.appointmentId,
                // **Defaults to video when the handoff says nothing** (a deep link, a
                // restored route). The screen without a ticket is unavailable anyway, and
                // silently dropping someone's camera is the worse of the two guesses.
                withCamera: handoff?.withCamera ?? true,
              ),
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.qsignSign,
        name: AppRoutes.qsignSign,
        redirect: (context, state) => AppRoutes.qsignSignTarget(
          state.pathParameters['id'] ?? '',
          state.uri,
        ),
      ),
      GoRoute(
        path: AppRoutes.ienSign,
        name: AppRoutes.ienSign,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.sessions,
            onGetHelp: () => context.go(AppRoutes.help),
            child: IenSignRoute(
              appointmentId: state.pathParameters['id'] ?? '',
              documentFileId:
                  state.uri.queryParameters['documentFileId']?.trim() ?? '',
              role: state.uri.queryParameters['role'] ?? '',
            ),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.ienEnbSign,
        name: AppRoutes.ienEnbSign,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.sessions,
            onGetHelp: () => context.go(AppRoutes.help),
            child: IenSignRoute.book(
              appointmentId: state.pathParameters['id'] ?? '',
            ),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.sessionLobby,
        name: AppRoutes.sessionLobby,
        // The video session's switch is `/platform-modules/appointments` — the nearest
        // honest one, since no LiveKit flag exists and with bookings off there is no
        // session to join (`WN-063`).
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.sessions,
            onGetHelp: () => context.go(AppRoutes.help),
            child: SessionLobbyRoute(
              // Null when the lobby is opened on its own, which is the shape it was
              // written for and still supports.
              appointmentId: state.uri.queryParameters['appointmentId'],
            ),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.invitationWithToken,
        name: AppRoutes.invitationWithToken,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: InvitationRoute(token: state.pathParameters['token'] ?? ''),
        ),
      ),
      GoRoute(
        path: AppRoutes.invitation,
        name: AppRoutes.invitation,
        // No token: the user reached the invitation entry without one — usually a
        // truncated link. Resolved as invalid rather than left blank.
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const InvitationRoute(token: ''),
        ),
      ),
      GoRoute(
        path: AppRoutes.signing,
        name: AppRoutes.signing,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: SigningHoldingScreen(
            onNotarizeInstead: () => context.go(AppRoutes.requestWizard),
            onGetHelp: () => context.go(AppRoutes.help),
            onBack: () => _leave(context, AppRoutes.home),
          ),
        ),
      ),
      // WIR-14 — behind the same flag as the wizard: a quote whose Accept leads to a
      // paused payment step would be a dead end (NFR-REL-05).
      GoRoute(
        path: AppRoutes.requestQuote,
        name: AppRoutes.requestQuote,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.notarize,
            onGetHelp: () => context.go(AppRoutes.help),
            child: BookingQuoteRoute(
              appointmentId: state.pathParameters['id'] ?? '',
              // **Popped, not `go`** — the quote is reached by pressing a quote-ready row
              // on the documents list, and `go` replaces the stack, which abandons that
              // row's push: the row was left dimmed and unpressable ("i go back it seems
              // disabled or dimmed or something i cant click it"). Popping completes the
              // push, so the row is released the moment the user is back on it, and the
              // fallback still lands on the list for a quote reached cold.
              onBack: () => _leave(context, AppRoutes.documents),
            ),
          ),
        ),
      ),
      // Behind the same flag as the quote it leads to: choosing a notary whose price the
      // next screen cannot show would be a dead end (NFR-REL-05).
      GoRoute(
        path: AppRoutes.requestOffers,
        name: AppRoutes.requestOffers,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.notarize,
            onGetHelp: () => context.go(AppRoutes.help),
            child: OffersRoute(
              requestId: state.pathParameters['id'] ?? '',
              // Popped like the quote above, and for the same reason. It still reaches the
              // documents list: the pool is pushed *from* that list, so what is beneath it
              // is the list.
              onBack: () => _leave(context, AppRoutes.documents),
              // **Replaces rather than stacks**: the pool is gone once an offer is taken,
              // so Back from the quote should reach the documents list, not a list of
              // offers that no longer exist.
              onChosen: (String id) =>
                  context.pushReplacement(AppRoutes.requestQuoteFor(id)),
            ),
          ),
        ),
      ),
      // Pushed from the quote's Pay control, so Back returns to the quote. Behind the
      // payments flag like the checkout it stands in for (NFR-REL-05).
      GoRoute(
        path: AppRoutes.requestExternalPayment,
        name: AppRoutes.requestExternalPayment,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.payments,
            onGetHelp: () => context.go(AppRoutes.help),
            child: ExternalPaymentRoute(
              appointmentId: state.pathParameters['id'] ?? '',
              onBack: () => context.canPop()
                  ? context.pop()
                  : context.go(AppRoutes.documents),
            ),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.requestPayment,
        name: AppRoutes.requestPayment,
        // NFR-REL-05 — the payment provider is a risk-bearing feature the platform can
        // switch off without a store release (`/platform-modules/payments`).
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: FeatureGate(
            flag: FeatureFlag.payments,
            onGetHelp: () => context.go(AppRoutes.help),
            child: const PaymentRoute(),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpClientInvite,
        name: AppRoutes.enpClientInvite,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: EnpClientInviteRoute(
            token: state.pathParameters['token'],
            // Continuing and giving up land in the same place: the wizard, which is
            // either carrying the notary the QR named or waiting for one to be chosen.
            onFindNotary: () => context.go(AppRoutes.requestWizard),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.scan,
        name: AppRoutes.scan,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          // **Dispatch lives here, with the router.** A QLegal QR can be three different
          // things — a notary's invite, the code for a sealed document, or the commission
          // in that document's seal — and each belongs to a different feature. This is the
          // one place that already knows every destination.
          child: ScanDocumentCodeScreen(
            // Replaces the scanner: back from the sign page returns to where the scan
            // started, not to a camera that has just done its job.
            // Every exit pops the scanner first ([leaveScanner]): back from the sign page
            // still returns to where the scan started, and Home's Scan button, which waits
            // for this route to close, is free again.
            onSigningScan: (SigningScan scan) => leaveScanner(
              context,
              (GoRouter router, _) =>
                  router.push(AppRoutes.signingScanLocation(scan)),
            ),
            onEnpClientInvite: (String token) => leaveScanner(
              context,
              (GoRouter router, _) =>
                  router.go(AppRoutes.enpClientInviteFor(token)),
            ),
            onCommission: (EnpCommissionRef commission) => leaveScanner(
              context,
              (_, NavigatorState navigator) => navigator.push(
                QPage.imperative<void>(
                  builder: (BuildContext _) => VerifyCommissionRoute(
                    initial: commission,
                    wasScanned: true,
                  ),
                ),
              ),
            ),
            onCode: (String code) => leaveScanner(
              context,
              (_, NavigatorState navigator) => navigator.push(
                QPage.imperative<void>(
                  builder: (BuildContext _) =>
                      VerifyDocumentRoute(initialCode: code),
                ),
              ),
            ),
            // No keyboard equivalent for "any QR": what the user would type depends on
            // which of the three they are holding, so this leaves for the document check,
            // which is the one with a typed reference and a way on to the other.
            onTypeInstead: () => leaveScanner(
              context,
              (_, NavigatorState navigator) => navigator.push(
                QPage.imperative<void>(
                  builder: (BuildContext _) => const VerifyDocumentRoute(),
                ),
              ),
            ),
            onBack: () => leaveScanner(context, null),
            // Client home redesign: a notario.ph link the app has a route for opens
            // there, through the router's own redirects; anything else is shown as is.
            isAppRoute: (String path) => RouteRegistry.byPath(path) != null,
            onAppLink: (String location) => leaveScanner(
              context,
              (GoRouter router, _) => router.go(location),
            ),
            onOtherContent: (String content) => leaveScanner(
              context,
              (_, NavigatorState navigator) => navigator.push(
                QPage.imperative<void>(
                  builder: (BuildContext _) =>
                      QrContentScreen(content: content),
                ),
              ),
            ),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.bookingInvite,
        name: AppRoutes.bookingInvite,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: BookingInviteRoute(
            token: state.pathParameters['token'],
            onFindNotary: () => context.go(AppRoutes.requestWizard),
            onBack: () => context.go(AppRoutes.home),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.settings,
        name: AppRoutes.settings,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: SettingsRoute(
            onAppearance: () => context.push(AppRoutes.settingsAppearance),
            onLanguage: () => context.push(AppRoutes.settingsLanguage),
            onNotifications: () =>
                context.push(AppRoutes.settingsNotifications),
            // FR-SET-05 — the Terms of Use and the Privacy Policy, the same wording the web
            // product publishes. It used to be a snackbar saying the copy was being prepared.
            onLegal: () => context.push(AppRoutes.settingsLegal),
            // FND-4's channel, not a second one: SET-1's "Contact us" and the persistent
            // support affordance must reach the same place, or the hotline changes in one
            // and not the other.
            // With its origin, so Help opens on its contact options rather than on an
            // answer left open in the tab (MQA-9 F1).
            onContact: () => context.go(
              Uri(
                path: AppRoutes.help,
                queryParameters: <String, String>{'from': AppRoutes.settings},
              ).toString(),
            ),
            // **Pushed, so back returns here.** `go` replaces the stack, which left the
            // identity screen with nowhere to go back to — and its fallback walked the
            // user into onboarding. Settings is somewhere you come back from.
            onOpenProfile: () => context.push(AppRoutes.settingsProfile),
            onVerifyIdentity: () => _verifyIdentity(context),
            // **Back to where the avatar was tapped, not always Home** (`WN-159` again).
            // Every door into Settings is a `push` — Home's header, the documents list,
            // the notification centre, Help, the ENP tabs — so `go(home)` threw that
            // stack away and dropped someone who opened Settings from Help onto Home,
            // while the back-swipe on the same screen popped correctly. `_leave` keeps
            // the control and the gesture in agreement, and still falls back to Home for
            // the one arrival with nothing beneath it (the daily-liveness gate's `go`).
            onBack: () => _leave(context, AppRoutes.home),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsProfile,
        name: AppRoutes.settingsProfile,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: ProfileRoute(
            onVerifyIdentity: () => _verifyIdentity(context),
            onConfirmEmail: () => confirmEmailFirst(context),
            onBack: () => _leave(context, AppRoutes.settings),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsAppearance,
        name: AppRoutes.settingsAppearance,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: AppearanceRoute(
            onBack: () => _leave(context, AppRoutes.settings),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsLanguage,
        name: AppRoutes.settingsLanguage,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: LanguageRoute(
            onBack: () => _leave(context, AppRoutes.settings),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsNotifications,
        name: AppRoutes.settingsNotifications,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: NotificationPreferencesRoute(
            onBack: () => _leave(context, AppRoutes.settings),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsLegal,
        name: AppRoutes.settingsLegal,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: LegalRoute(
            onOpen: (LegalDocumentKind kind) =>
                context.push(AppRoutes.settingsLegalDocumentFor(kind.slug)),
            onBack: () => _leave(context, AppRoutes.settings),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.settingsLegalDocument,
        name: AppRoutes.settingsLegalDocument,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: LegalDocumentRoute(
            slug: state.pathParameters['document'],
            onOpen: (LegalDocumentKind kind) =>
                context.push(AppRoutes.settingsLegalDocumentFor(kind.slug)),
            // **The list, not Settings.** A document is opened from the list, so back means
            // the list — and a deep link that landed here directly still has somewhere
            // sensible to go, the same fallback `_leave` exists for.
            onBack: () => _leave(context, AppRoutes.settingsLegal),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.deliveryCompleted,
        name: AppRoutes.deliveryCompleted,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: CompletionRoute(
            onViewDocument: () => context.go(AppRoutes.notarizedDocument),
            onBackToHome: () => context.go(AppRoutes.home),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.notarizedDocument,
        name: AppRoutes.notarizedDocument,
        // `extra` when the user came from the completion screen; resolved from the
        // delivered list when a notification deep-linked here across a cold start, where
        // no object can travel with the route (FR-NOT-03).
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: NotarizedDocumentLanding(
            document: state.extra is NotarizedDocument
                ? state.extra! as NotarizedDocument
                : null,
            // Popped where there is something to pop, for the reason the quote above
            // gives; `go` here abandoned the push of whichever row or completion screen
            // opened it. A notification deep link arrives cold and still lands on the
            // list.
            onBack: () => _leave(context, AppRoutes.documents),
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.identityIntro,
        name: AppRoutes.identityIntro,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const IdentityIntroRoute(),
        ),
      ),
      GoRoute(
        path: AppRoutes.idCapture,
        name: AppRoutes.idCapture,
        pageBuilder: (context, state) =>
            QPage.hierarchical(context, state, child: const IdCaptureRoute()),
      ),
      GoRoute(
        path: AppRoutes.liveness,
        name: AppRoutes.liveness,
        pageBuilder: (context, state) =>
            QPage.hierarchical(context, state, child: const LivenessRoute()),
      ),
      GoRoute(
        path: AppRoutes.onboardingSuccess,
        name: AppRoutes.onboardingSuccess,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: SuccessRoute(
            outcome:
                state.uri.queryParameters['outcome'] ==
                    AppRoutes.pendingReviewOutcome
                ? OnboardingOutcome.pendingReview
                : OnboardingOutcome.verified,
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.recovery,
        name: AppRoutes.recovery,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const RecoveryRouteScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.recoveryEmail,
        name: AppRoutes.recoveryEmail,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const RecoveryEmailRoute(),
        ),
      ),
      GoRoute(
        path: AppRoutes.mfaOtp,
        name: AppRoutes.mfaOtp,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: OtpRoute(email: state.uri.queryParameters['email']),
        ),
      ),
      GoRoute(
        path: AppRoutes.login,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: LoginScreen(
            initialEmail: state.uri.queryParameters['email'] ?? '',
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.loginCode,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: SignInCodeRoute(
            email: state.uri.queryParameters['email'] ?? '',
          ),
        ),
      ),
      // ENP phase 0: every native ENP page has its route here, ahead of the phases.
      GoRoute(
        path: AppRoutes.enpUploadForClient,
        name: AppRoutes.enpUploadForClient,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpUploadForClientScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpNotarialBook,
        name: AppRoutes.enpNotarialBook,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpNotarialBookScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpRecordRequests,
        name: AppRoutes.enpRecordRequests,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpRecordRequestsScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpRecordRequestDetail,
        name: AppRoutes.enpRecordRequestDetail,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: EnpRecordRequestDetailScreen(
            requestId: state.pathParameters['requestId'] ?? '',
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpNotarized,
        name: AppRoutes.enpNotarized,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpNotarizedListScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpTemplates,
        name: AppRoutes.enpTemplates,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpTemplatesScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpRecordings,
        name: AppRoutes.enpRecordings,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpRecordingsScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpBillingAccounts,
        name: AppRoutes.enpBillingAccounts,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpBillingAccountsScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpBillingAccountDetail,
        name: AppRoutes.enpBillingAccountDetail,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: EnpBillingAccountDetailScreen(
            accountId: state.pathParameters['accountId'] ?? '',
          ),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpQredits,
        name: AppRoutes.enpQredits,
        pageBuilder: (context, state) =>
            QPage.hierarchical(context, state, child: const EnpQreditsScreen()),
      ),
      GoRoute(
        path: AppRoutes.enpInviteQr,
        name: AppRoutes.enpInviteQr,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpInviteQrScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpActivityStats,
        name: AppRoutes.enpActivityStats,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpActivityStatsScreen(),
        ),
      ),
      GoRoute(
        path: AppRoutes.enpWhatsNew,
        name: AppRoutes.enpWhatsNew,
        pageBuilder: (context, state) => QPage.hierarchical(
          context,
          state,
          child: const EnpWhatsNewScreen(),
        ),
      ),
      // NAV-1 — the tabbed app. The bar and FND-4's support affordance are inherited by
      // construction (FR-NAV-03): a screen added inside this branch cannot forget them,
      // which is the difference between a rule and a convention.
      //
      // **`StatefulShellRoute`, not `ShellRoute`** (`WN-161`). A plain shell puts all four
      // tabs in one navigator, so switching disposed the screen being left and rebuilt the
      // one arriving: measured at three builds and two disposals for a Home → Documents →
      // Home round trip. Every visit re-loaded the dashboard's two Lottie mascots and
      // re-ran the notification inbox's spinner, so the content arrived *after* the
      // transition — reported as the page changing before its content caught up. Branches
      // are built once and kept, so the screen is already there when it slides in.
      StatefulShellRoute(
        builder:
            (
              BuildContext context,
              GoRouterState state,
              StatefulNavigationShell shell,
            ) => QAppShell(
              // N-14: uri.path + branch index — matchedLocation alone can lag on
              // push between shell branches, so the nav stayed visible on Help etc.
              location: state.uri.path.isNotEmpty
                  ? state.uri.path
                  : state.matchedLocation,
              branchIndex: shell.currentIndex,
              child: shell,
            ),
        // The transition lives here rather than on the routes, because switching tabs is no
        // longer a route change — it is a change of which kept-alive branch is in front.
        navigatorContainerBuilder:
            (
              BuildContext context,
              StatefulNavigationShell shell,
              List<Widget> children,
            ) => QBranchSlider(
              currentIndex: shell.currentIndex,
              children: children,
            ),
        branches: <StatefulShellBranch>[
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.home,
                name: AppRoutes.home,
                pageBuilder: (context, state) =>
                    QPage.branch(context, state, child: const HomeRoute()),
                routes: [
                  // The ENP Documents tab. Nested under Home's branch like the
                  // appointments tab, so the shell keeps drawing the bar.
                  GoRoute(
                    path: 'enp-available',
                    pageBuilder: (context, state) => QPage.hierarchical(
                      context,
                      state,
                      child: const EnpAvailableDocumentsScreen(),
                    ),
                  ),
                  GoRoute(
                    path: 'enp-appointments',
                    pageBuilder: (context, state) => QPage.hierarchical(
                      context,
                      state,
                      child: Consumer(
                        builder: (context, ref, _) {
                          final profile = ref.watch(currentProfileProvider);
                          return profile.when(
                            data: (p) => p == null
                                ? Center(
                                    child: Text(
                                      context.l10n.enpShellSignInToView,
                                    ),
                                  )
                                : EnpAppointmentsScreen(
                                    profile: p,
                                    initialTab:
                                        switch (state
                                            .uri
                                            .queryParameters['tab']) {
                                          'in-person' => 2,
                                          'sessions' => 0,
                                          _ => 1,
                                        },
                                  ),
                            loading: () => const Center(
                              child: CircularProgressIndicator(),
                            ),
                            error: (_, _) => Center(
                              child: Text(context.l10n.enpShellProfileError),
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.documents,
                name: AppRoutes.documents,
                pageBuilder: (context, state) => QPage.branch(
                  context,
                  state,
                  // PAL-111: an unconfirmed address cannot list documents (the server
                  // answers 403), so the tab says so instead of building the screen that
                  // would ask.
                  child: EmailConfirmationGate(
                    child: DocumentListRoute(
                      onGetHelp: () => context.go(AppRoutes.help),
                    ),
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.notifications,
                name: AppRoutes.notifications,
                pageBuilder: (context, state) => QPage.branch(
                  context,
                  state,
                  child: NotificationCentreRoute(
                    // FR-NOT-03 — a tapped notification's target is a **registry path**, already
                    // validated by `PushPayload.destination()`. The router still applies its own
                    // redirect, so a deep link into a gated screen while signed out resumes
                    // through sign-in rather than bypassing it (FR-NAV-05).
                    onFollowDeepLink: (String path) =>
                        followDeepLink(context, path),
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.help,
                name: AppRoutes.help,
                pageBuilder: (context, state) => QPage.branch(
                  context,
                  state,
                  child: HelpRoute(
                    // FR-SUP-04 — the screen the user came from, so its help is offered first.
                    // Read from the query rather than from history: a deep link into Help and a
                    // tap from a screen must behave the same way.
                    fromPath: state.uri.queryParameters['from'],
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.others,
                name: AppRoutes.others,
                pageBuilder: (context, state) => QPage.branch(
                  context,
                  state,
                  child: Consumer(
                    builder: (context, ref, _) =>
                        ref.watch(currentProfileProvider).value?.isEnp == true
                        ? const EnpMoreScreen()
                        : const OthersRoute(),
                  ),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.messages,
                name: AppRoutes.messages,
                pageBuilder: (context, state) => QPage.branch(
                  context,
                  state,
                  // `WN-260` — web's `/messages?conversation=<id>`, at the same address. A
                  // notification names its conversation and this opens it; with none named the
                  // screen lists them.
                  child: Consumer(
                    builder: (context, ref, _) {
                      return EmailConfirmationGate(
                        onBack: () => context.canPop()
                            ? context.pop()
                            : context.go(AppRoutes.home),
                        child: MessagesRoute(
                          conversationId:
                              state.uri.queryParameters[conversationQueryKey],
                          showListBack: context.canPop(),
                          // **`pop` only when there is something to pop** (`WN-263`). A notification is
                          // followed with `go`, which replaces the stack rather than pushing onto it —
                          // so Back threw "There is nothing to pop" and the user was stranded on the
                          // screen the button was meant to leave. Falling back to the centre they came
                          // from, rather than to Home, because that is where the tap started.
                          onBack: () => context.canPop()
                              ? context.pop()
                              : context.go(AppRoutes.notifications),
                        ),
                      );
                    },
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    ],
    // Wording and layout unchanged — LOC-1 only moved the string out of the source
    // (NFR-LOC-01). The shared error surface, its plain-language copy (FR-GEN-05) and
    // its forward path (SF-26) belong to FND-6; the registry belongs to NAV-1.
    // FND-4: every navigation reports the route into the support context, so chat opens
    // knowing where the user is without asking them (FR-SUP-03). Done here rather than
    // per screen — a screen that forgets is a support conversation that starts with
    // "which page are you on?".
    errorBuilder: (context, state) => Scaffold(
      body: Center(
        child: Text(context.l10n.routeNotFound(state.uri.toString())),
      ),
    ),
  );

  ref.onDispose(() {
    refreshNotifier.dispose();
    router.dispose();
  });

  return router;
}

/// Records an Annex A arrival as onboarding progress (ONB-11, FR-ON-RES-01).
///
/// Deferred by a microtask for the reason [_recordSupportRoute] gives: `redirect` runs
/// during the navigator's build, and a provider mutation inside a build lets two watchers
/// see different states in the same frame. Nothing depends on this being synchronous —
/// it is read on the *next* launch.
void _recordOnboardingStep(Ref ref, String location) {
  final OnboardingStep? step = OnboardingStep.forRoute(location);
  if (step == null) return;
  Future<void>.microtask(
    () => ref.read(onboardingResumeControllerProvider.notifier).record(step),
  );
}

/// Reports each route into the FND-4 support context (FR-SUP-03).
///
/// **From `redirect`, not a `NavigatorObserver`** (`WN-270`). FND-4's rule is that screens
/// inherit support coverage rather than opting into it, and an observer looked like the
/// way to do that — but `GoRouter`'s observers watch the *root* navigator, and this app
/// puts its four destinations in `StatefulShellRoute` branches that each have a navigator
/// of their own. Arrivals at Home, Documents, Notifications and Help were therefore never
/// seen, the context never left `'unknown'`, and every support conversation opened by
/// naming the one thing the note exists to tell the agent.
///
/// `redirect` runs for the whole match list on every navigation, branch switches included.
///
/// Deferred by a microtask: `redirect` runs during the navigator's build, and a provider
/// mutation inside a build lets two watchers see different states in the same frame.
/// [routeName] is the declared name where there is one and the matched path otherwise — a
/// route without a name is still somewhere, and a path is more use to an agent than
/// "unknown".
void _recordSupportRoute(Ref ref, String routeName) {
  if (routeName.isEmpty) return;
  Future<void>.microtask(
    () => ref
        .read(supportContextControllerProvider.notifier)
        .enterRoute(routeName),
  );
}

/// Leaves a pushed screen the way it arrived (`WN-159`).
///
/// **Pop when there is something to pop.** These screens are reached by `push`, so the
/// route beneath is the one the user came from and popping returns them there — the same
/// thing the back-swipe does, so the control and the gesture agree.
///
/// The fallback matters as much: a screen can also be arrived at cold, by a deep link or a
/// notification tap, and there is then nothing beneath it. `go` to the stated home is what
/// makes the Back control honest in that case rather than dead — SF-26 again, which
/// `WN-132` had to fix on this very screen.
void _leave(BuildContext context, String fallback) {
  if (context.canPop()) {
    context.pop();
    return;
  }
  context.go(fallback);
}

/// Leaves the scanner by **popping** it, then opens [next] (or Home when there is nothing
/// under it to return to).
///
/// **Why pop and not replace.** Home's Scan button is a `QButton`, and `QSingleTap` holds
/// it while the action's `Future` is pending; that action is `context.push(scan)`, whose
/// `Future` completes only when the scanner route is popped. Every exit used to *replace*
/// the scanner (`pushReplacement`, `go`, `Navigator.pushReplacement`), so the push never
/// completed and the button ignored every tap until the app restarted (Miguel's iPhone,
/// 2026-10-14: no `scan_qr` event logged for the second tap). Popping first settles that
/// `Future` and leaves the same stack the replacement did.
void leaveScanner(
  BuildContext context,
  void Function(GoRouter router, NavigatorState navigator)? next,
) {
  // The route builder's context sits above the root navigator, so `Navigator.of` on it
  // throws; the router holds that navigator's key instead.
  final GoRouter router = GoRouter.of(context);
  final bool popped = router.canPop();
  if (popped) router.pop();
  if (next != null) {
    next(router, router.routerDelegate.navigatorKey.currentState!);
  } else if (!popped) {
    router.go(AppRoutes.home);
  }
}
