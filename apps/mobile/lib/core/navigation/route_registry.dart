import 'package:mobile/core/navigation/app_router.dart';

/// Where a route sits in the app-wide navigation (FR-NAV-02).
enum NavDestination {
  home,
  documents,
  notifications,
  help,

  /// VD-26 — the QChat tab of the client bar.
  qchat,

  /// VD-26 — the Others tab of the client bar.
  others;

  /// The route a tab lands on.
  String get route => switch (this) {
    NavDestination.home => AppRoutes.home,
    NavDestination.documents => AppRoutes.documents,
    NavDestination.notifications => AppRoutes.notifications,
    NavDestination.help => AppRoutes.help,
    NavDestination.qchat => AppRoutes.messages,
    NavDestination.others => AppRoutes.others,
  };
}

/// What a route needs before it can be entered.
enum RouteGate {
  /// Anyone, signed in or not — onboarding, sign-in, recovery.
  open,

  /// A valid session (D-02).
  session,

  /// A session **and** completed identity verification.
  ///
  /// Its own value rather than a flag on [session], because FR-NAV-05's whole behaviour
  /// hangs off the difference: a browse-only user has a session and must be *explained to
  /// and resumed*, not bounced to sign-in.
  verified,
}

/// One published route (FR-NAV-07).
///
/// **The registry is the point of this ticket that outlives it.** FR-NAV-07 requires the
/// route list to be published so "FND-4's support-coverage audit and SUP-1's help mapping
/// key off it, so coverage of new screens is verifiable rather than assumed". Until now
/// `support-coverage.mjs` scraped `AppRoutes` with a regular expression and its own
/// comment said so: *"NAV-1's registry replaces this."*
///
/// A scrape can only see what a route is called. It cannot see whether the screen needs a
/// session, which help topic belongs to it, or which tab should look selected while the
/// user is there — so each of those facts lived in whichever screen happened to need it,
/// and nothing could check they agreed. Here they are one record per route, and a new
/// screen that forgets one does not compile.
class AppRoute {
  const AppRoute({
    required this.name,
    required this.path,
    required this.gate,
    required this.helpTopic,
    this.destination,
    this.isFullScreen = false,
  });

  /// The stable identifier. Used by the support audit, SUP-1's help map and analytics —
  /// never shown to a user, and never a path, so a path can change without breaking three
  /// other things.
  final String name;

  final String path;
  final RouteGate gate;

  /// SUP-1's help mapping key.
  ///
  /// **Required, with no default.** A default would mean every new screen silently
  /// inherits the help topic of whatever the fallback is, and the first person to notice
  /// would be a user reading advice about a different screen.
  final String helpTopic;

  /// Which tab appears selected while the user is here. `null` for screens outside the
  /// tabbed shell — onboarding, sign-in, a full-screen capture.
  final NavDestination? destination;

  /// Whether the screen replaces the shell rather than sitting inside it.
  ///
  /// True for onboarding and the notarial session: a bottom bar during a liveness check
  /// or a live notarial act invites the user to walk out of a legal proceeding.
  final bool isFullScreen;

  /// Whether the shell — and with it FND-4's support affordance — wraps this route
  /// (FR-NAV-03).
  bool get inheritsShell => !isFullScreen;
}

/// Every route in the app (FR-NAV-07).
///
/// Ordered by flow rather than alphabetically, so reading it top to bottom is reading the
/// product.
class RouteRegistry {
  const RouteRegistry._();

  static const List<AppRoute> routes = <AppRoute>[
    // ---------------------------------------------------------------- onboarding
    AppRoute(
      name: 'onboarding_welcome',
      path: AppRoutes.welcome,
      gate: RouteGate.open,
      helpTopic: 'getting_started',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_how_it_works',
      path: AppRoutes.howItWorks,
      gate: RouteGate.open,
      helpTopic: 'getting_started',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_choose_option',
      path: AppRoutes.chooseOption,
      gate: RouteGate.open,
      helpTopic: 'getting_started',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_your_name',
      path: AppRoutes.yourName,
      gate: RouteGate.open,
      helpTopic: 'your_details',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_your_email',
      path: AppRoutes.yourEmail,
      gate: RouteGate.open,
      helpTopic: 'your_details',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_verify_email',
      path: AppRoutes.verifyEmail,
      gate: RouteGate.open,
      helpTopic: 'email_verification',
      isFullScreen: true,
    ),
    // PAL-111 — the same code screen for a signed-in user, off Annex A so a finished
    // account is not swept away from it. A session, because the code is bound to one.
    AppRoute(
      name: 'confirm_email',
      path: AppRoutes.confirmEmail,
      gate: RouteGate.session,
      helpTopic: 'email_verification',
      isFullScreen: true,
    ),
    // SHIP-13 — the Terms and Privacy acceptance an account owes before it enters the app.
    // A session, because the acceptance is recorded against one.
    AppRoute(
      name: 'terms_acceptance',
      path: AppRoutes.termsAcceptance,
      gate: RouteGate.session,
      helpTopic: 'getting_started',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_identity_intro',
      path: AppRoutes.identityIntro,
      gate: RouteGate.open,
      helpTopic: 'identity_verification',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_id_capture',
      path: AppRoutes.idCapture,
      gate: RouteGate.open,
      helpTopic: 'identity_verification',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_liveness',
      path: AppRoutes.liveness,
      gate: RouteGate.open,
      helpTopic: 'identity_verification',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'onboarding_success',
      path: AppRoutes.onboardingSuccess,
      gate: RouteGate.open,
      helpTopic: 'getting_started',
      isFullScreen: true,
    ),

    // ---------------------------------------------------------------------- auth
    AppRoute(
      name: 'sign_in',
      path: AppRoutes.login,
      gate: RouteGate.open,
      helpTopic: 'signing_in',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'mfa_otp',
      path: AppRoutes.mfaOtp,
      gate: RouteGate.open,
      helpTopic: 'signing_in',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'login_code',
      path: AppRoutes.loginCode,
      gate: RouteGate.open,
      // Same topic as the password door: from the user's side these are two ways through
      // one screen, not two subjects (`WN-089`).
      helpTopic: 'signing_in',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'recovery',
      path: AppRoutes.recovery,
      gate: RouteGate.open,
      helpTopic: 'account_recovery',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'recovery_email',
      path: AppRoutes.recoveryEmail,
      gate: RouteGate.open,
      helpTopic: 'account_recovery',
      isFullScreen: true,
    ),

    // ----------------------------------------------------------------- request
    AppRoute(
      name: 'request_wizard',
      path: AppRoutes.requestWizard,
      // Session, not verified: FR-NAV-05 sends a browse-only user *here* and then
      // explains what is needed, rather than the route refusing them.
      gate: RouteGate.session,
      helpTopic: 'notarization_request',
      // Outside the shell. The wizard carries its own progress indicator, and a bottom
      // bar half-way through a task invites the user to walk out of it.
      isFullScreen: true,
    ),

    AppRoute(
      name: 'request_offers',
      path: AppRoutes.requestOffers,
      gate: RouteGate.session,
      // The same topic as the quote it leads to: every question here is about price.
      helpTopic: 'payment',
      // Outside the shell for the reason the quote is: this is a decision about money.
      isFullScreen: true,
    ),

    AppRoute(
      name: 'request_quote',
      path: AppRoutes.requestQuote,
      gate: RouteGate.session,
      // WIR-14 — the same topic as payment: the questions a user has here are about the
      // price and what cancelling costs, which is what that topic answers.
      helpTopic: 'payment',
      // Outside the shell, like the wizard: this is a decision about money, and a bottom
      // bar beside it invites the user to wander off mid-way.
      isFullScreen: true,
    ),

    AppRoute(
      name: 'request_payment',
      path: AppRoutes.requestPayment,
      gate: RouteGate.session,
      helpTopic: 'payment',
      // Outside the shell, like the wizard: a bottom bar during a payment hand-off
      // invites the user to leave mid-transaction.
      isFullScreen: true,
    ),

    AppRoute(
      name: 'request_external_payment',
      path: AppRoutes.requestExternalPayment,
      gate: RouteGate.session,
      // Paying the notary directly is still a payment question, so it gets the same help
      // as the checkout it stands in for.
      helpTopic: 'payment',
      isFullScreen: true,
    ),

    AppRoute(
      name: 'invitation',
      path: AppRoutes.invitationWithToken,
      // **Open.** FR-INV-03 is explicit that an unauthenticated invitee opens the link and
      // is then onboarded — a session gate here would redirect the one user this route is
      // for.
      gate: RouteGate.open,
      helpTopic: 'invitations',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'invitation_entry',
      path: AppRoutes.invitation,
      gate: RouteGate.open,
      helpTopic: 'invitations',
      isFullScreen: true,
    ),

    AppRoute(
      name: 'session_live',
      path: AppRoutes.sessionLive,
      gate: RouteGate.session,
      helpTopic: 'video_session',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'session_lobby',
      path: AppRoutes.sessionLobby,
      gate: RouteGate.session,
      helpTopic: 'video_session',
      // Outside the shell, and this one is not a preference: a bottom bar while someone
      // is about to join a notarial act invites them to walk out of a legal proceeding
      // (the same rule HRD-1's screen-capture matrix applies to the session itself).
      isFullScreen: true,
    ),

    AppRoute(
      name: 'ien_sign',
      path: AppRoutes.ienSign,
      gate: RouteGate.session,
      helpTopic: 'signing',
      // Outside the shell for the reason the lobby is: a bottom bar during a presence check
      // for a notarial act invites the signer to walk out of it.
      isFullScreen: true,
    ),

    AppRoute(
      name: 'ien_enb_sign',
      path: AppRoutes.ienEnbSign,
      gate: RouteGate.session,
      helpTopic: 'signing',
      // Full screen for the reason the sign page is: the book is part of the same act.
      isFullScreen: true,
    ),

    AppRoute(
      name: 'signing',
      path: AppRoutes.signing,
      gate: RouteGate.session,
      helpTopic: 'signing',
      isFullScreen: true,
    ),

    // ------------------------------------------------------------- the tabbed app
    AppRoute(
      name: 'enp_appointments',
      path: AppRoutes.enpAppointments,
      gate: RouteGate.session,
      helpTopic: 'documents',
      destination: NavDestination.home,
    ),
    // The notary's Documents tab (available documents). Borrows Home's destination, as
    // `enp_appointments` does, so the shell draws the bar; the shell marks the ENP tab by
    // location.
    AppRoute(
      name: 'enp_available',
      path: AppRoutes.enpAvailable,
      gate: RouteGate.session,
      helpTopic: 'documents',
      destination: NavDestination.home,
    ),
    // ENP native pages, pushed from More or the + fan. Full screen with their own back
    // control, like Settings: the registry cannot say "inside a tab but not its root".
    AppRoute(
      name: 'enp_upload_for_client',
      path: AppRoutes.enpUploadForClient,
      gate: RouteGate.session,
      helpTopic: 'documents',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_notarial_book',
      path: AppRoutes.enpNotarialBook,
      gate: RouteGate.session,
      helpTopic: 'documents',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_record_requests',
      path: AppRoutes.enpRecordRequests,
      gate: RouteGate.session,
      helpTopic: 'documents',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_record_request_detail',
      path: AppRoutes.enpRecordRequestDetail,
      gate: RouteGate.session,
      helpTopic: 'documents',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_notarized',
      path: AppRoutes.enpNotarized,
      gate: RouteGate.session,
      helpTopic: 'delivery',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_templates',
      path: AppRoutes.enpTemplates,
      gate: RouteGate.session,
      helpTopic: 'documents',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_recordings',
      path: AppRoutes.enpRecordings,
      gate: RouteGate.session,
      helpTopic: 'video_session',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_billing_accounts',
      path: AppRoutes.enpBillingAccounts,
      gate: RouteGate.session,
      helpTopic: 'payment',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_billing_account_detail',
      path: AppRoutes.enpBillingAccountDetail,
      gate: RouteGate.session,
      helpTopic: 'payment',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_qredits',
      path: AppRoutes.enpQredits,
      gate: RouteGate.session,
      helpTopic: 'payment',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_invite_qr',
      path: AppRoutes.enpInviteQr,
      gate: RouteGate.session,
      helpTopic: 'invitations',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_activity_stats',
      path: AppRoutes.enpActivityStats,
      gate: RouteGate.session,
      helpTopic: 'home',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'enp_whats_new',
      path: AppRoutes.enpWhatsNew,
      gate: RouteGate.session,
      helpTopic: 'home',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'home',
      path: AppRoutes.home,
      // **Session, not verified.** FR-NAV-04: intent (d) lands here with verification
      // deferred. Gating Home on verification would make the browse-only path
      // unreachable, which is the requirement inverted.
      gate: RouteGate.session,
      helpTopic: 'home',
      destination: NavDestination.home,
    ),
    AppRoute(
      name: 'documents',
      path: AppRoutes.documents,
      gate: RouteGate.session,
      helpTopic: 'documents',
      destination: NavDestination.documents,
    ),
    // WIR-5 — a notary's booking link. Open: someone following a notary's link may not
    // have an account yet, and requiring one before they can see whose link it is would
    // make the link useless as an introduction.
    AppRoute(
      name: 'bookingInvite',
      path: AppRoutes.bookingInvite,
      gate: RouteGate.open,
      helpTopic: 'notarization_request',
      isFullScreen: true,
    ),

    // An independent ENP's client-invite QR, at web's own `/join/enp/<token>` address so
    // one printed QR works in both places. Open for the same reason the booking link is:
    // the person scanning a notary's QR may have no account yet, and that is exactly who
    // the QR is for.
    AppRoute(
      name: 'enpClientInvite',
      path: AppRoutes.enpClientInvite,
      gate: RouteGate.open,
      helpTopic: 'notarization_request',
      isFullScreen: true,
    ),

    // The camera, for any QLegal QR. A session, not verification: reading a notary's
    // invite is how a browse-only user starts, and bouncing them to identity checks first
    // would answer a scan with a form.
    AppRoute(
      name: 'scan',
      path: AppRoutes.scan,
      gate: RouteGate.session,
      helpTopic: 'documents',
      isFullScreen: true,
    ),

    // SET-1 — Settings and the three screens it leads to. Full-screen for the same
    // reason as DEL-1's document view: the registry cannot say "inside a tab but not its
    // root" (`WN-056`), and Annex A-2's binding four-tab bar has no Profile destination
    // for these to belong to (`WN-059`).
    AppRoute(
      name: 'settings',
      path: AppRoutes.settings,
      // A session, not verification: a browse-only user must still be able to change the
      // text size and sign out (FR-NAV-04, FR-SET-01).
      gate: RouteGate.session,
      helpTopic: 'settings',
      isFullScreen: true,
    ),
    // SET-2 — the client's profile. A session like the rest of Settings: the details a
    // user reads about themselves are not something to verify an identity for.
    AppRoute(
      name: 'settingsProfile',
      path: AppRoutes.settingsProfile,
      gate: RouteGate.session,
      helpTopic: 'settings',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'settingsAppearance',
      path: AppRoutes.settingsAppearance,
      // A session, not verification — the same reasoning as Settings itself: a
      // browse-only user must still be able to change how the app looks (FR-SET-01).
      gate: RouteGate.session,
      helpTopic: 'settings',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'settingsLanguage',
      path: AppRoutes.settingsLanguage,
      gate: RouteGate.session,
      helpTopic: 'settings',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'settingsNotifications',
      path: AppRoutes.settingsNotifications,
      gate: RouteGate.session,
      helpTopic: 'settings',
      isFullScreen: true,
    ),
    // FR-SET-05 — the legal documents. A session, like the rest of Settings: the agreement
    // a browse-only user is already bound by is not something to verify their identity for.
    AppRoute(
      name: 'settingsLegal',
      path: AppRoutes.settingsLegal,
      gate: RouteGate.session,
      helpTopic: 'settings',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'settingsLegalDocument',
      path: AppRoutes.settingsLegalDocument,
      gate: RouteGate.session,
      helpTopic: 'settings',
      isFullScreen: true,
    ),

    // DEL-1 — the delivery surface. Full-screen: completion is the end of a flow, and a
    // bottom bar under "You're all set!" invites the user to walk away from the document
    // they just waited for.
    AppRoute(
      name: 'deliveryCompleted',
      path: AppRoutes.deliveryCompleted,
      gate: RouteGate.verified,
      helpTopic: 'delivery',
      isFullScreen: true,
    ),
    AppRoute(
      name: 'notarizedDocument',
      path: AppRoutes.notarizedDocument,
      gate: RouteGate.verified,
      helpTopic: 'delivery',
      // **Full-screen, though it reads like a Documents screen.** This is the first route
      // that wanted to sit *inside* a tab without being that tab's root, and the registry
      // has no way to say so: `destination` means "this is the tab's landing route" —
      // NAV-1 asserts exactly one per destination — and `QAppShell` draws no bar at all
      // for an in-shell route whose destination is null. Claiming the shell would
      // therefore be a claim contradicted by what renders. So it is full-screen with its
      // own back control, like payment, signing and the session, and FND-4's support
      // affordance still reaches it from `SupportScope` above the Navigator. Recorded in
      // `WN-056` rather than worked around silently — SET-1 and SUP-1 will want the same
      // thing.
      isFullScreen: true,
    ),
    AppRoute(
      name: 'notifications',
      path: AppRoutes.notifications,
      gate: RouteGate.session,
      helpTopic: 'notifications',
      destination: NavDestination.notifications,
    ),
    AppRoute(
      name: 'messages',
      path: AppRoutes.messages,
      // The same gate Help carries: a conversation is this user's own, and a browse-only
      // visitor has none.
      gate: RouteGate.session,
      helpTopic: 'help',
      // VD-26: QChat is a tab of the client bar now.
      destination: NavDestination.qchat,
    ),
    AppRoute(
      name: 'others',
      path: AppRoutes.others,
      // A session, as Settings: a browse-only user must still change text size and sign out.
      gate: RouteGate.session,
      helpTopic: 'settings',
      destination: NavDestination.others,
    ),
    AppRoute(
      name: 'help',
      path: AppRoutes.help,
      gate: RouteGate.session,
      helpTopic: 'help',
      destination: NavDestination.help,
    ),
  ];

  /// The route at [path], ignoring any query on it (`WN-255`).
  ///
  /// **A query does not make a different route.** `/help?conversation=abc` is Help with a
  /// conversation named, and an exact string match said it was no route at all — which
  /// would have cost the nav bar its Help highlight and told the deep-link claim that a
  /// registered destination was unregistered. The fragment goes the same way, for the same
  /// reason.
  ///
  /// **A `:param` segment matches one concrete segment** (CON-17). `/request/quote/abc` is
  /// the quote route for `abc`, and an exact-only match refused it, so no deep link or
  /// notification could name *which* quote. An exact route is tried first, so a static path
  /// is never claimed by a template that happens to fit it.
  static AppRoute? byPath(String path) {
    final String bare = _withoutQuery(path);
    for (final AppRoute route in routes) {
      if (route.path == bare) return route;
    }
    for (final AppRoute route in routes) {
      if (route.path.contains('/:') && _fitsTemplate(route.path, bare)) {
        return route;
      }
    }
    return null;
  }

  static bool _fitsTemplate(String template, String path) {
    final List<String> want = template.split('/');
    final List<String> got = path.split('/');
    if (want.length != got.length) return false;
    for (int i = 0; i < want.length; i++) {
      if (want[i].startsWith(':')) {
        if (got[i].isEmpty) return false;
      } else if (want[i] != got[i]) {
        return false;
      }
    }
    return true;
  }

  static String _withoutQuery(String path) {
    final int cut = path.indexOf(RegExp(r'[?#]'));
    return cut < 0 ? path : path.substring(0, cut);
  }

  static AppRoute? byName(String name) {
    for (final AppRoute route in routes) {
      if (route.name == name) return route;
    }
    return null;
  }

  /// Which tab should look selected at [path].
  ///
  /// Falls back to the destination of nothing rather than to Home: a screen outside the
  /// shell has no selected tab, and defaulting to Home would light up a destination the
  /// user is not at.
  static NavDestination? destinationFor(String path) =>
      byPath(path)?.destination;

  /// The four destinations, in the order Annex A-2 draws them.
  static const List<NavDestination> navigationOrder = <NavDestination>[
    NavDestination.home,
    NavDestination.documents,
    NavDestination.notifications,
    NavDestination.help,
  ];
}
