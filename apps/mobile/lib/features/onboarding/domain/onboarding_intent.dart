import 'package:flutter/foundation.dart';

/// What the user came to do (FR-ON-03, AC-F-08).
///
/// The four approved intents on Annex A screen 3. This is not a preference — it decides
/// the destination after Screen 10, which is why ONB-3's ticket says "each of the four
/// intents now has a real owning destination".
enum OnboardingIntent {
  /// (a) → REQ-1, the notarization request wizard.
  notarize('notarize'),

  /// (b) → SGN-1, the signing flow.
  ///
  /// **Not** the notarization wizard: FR-SGN-01 forbids assuming that signing is a
  /// variant of Module D, and Annex E open item #24 is the determination. ONB-3 routes to
  /// SGN-1 as the ticket directs; what SGN-1 *is* remains #24's question, and this
  /// mapping does not answer it.
  sign('sign'),

  /// (c) → INV-1, invitation entry and deep-link resolution.
  invited('invited'),

  /// (d) → NAV-1, browse-only home.
  ///
  /// Identity verification is **deferred until a real transaction** (FR-ON-RES-03), which
  /// is the whole point of this option: someone looking around should not be asked for a
  /// government ID to look around.
  explore('explore');

  const OnboardingIntent(this.wireName);

  /// The stable name stored and transmitted. Not the Dart name: renaming an enum member
  /// must not silently change what a resumed session means.
  final String wireName;

  static OnboardingIntent? fromWireName(String? value) {
    if (value == null) return null;
    for (final OnboardingIntent intent in OnboardingIntent.values) {
      if (intent.wireName == value) return intent;
    }
    return null;
  }

  /// Whether identity verification is required before the user can proceed.
  ///
  /// Only [explore] defers it. FR-ON-RES-03 is explicit, and getting this backwards would
  /// put ONB-8's camera in front of someone who only wanted to look.
  bool get requiresIdentityVerification => this != OnboardingIntent.explore;
}

/// Where each intent leads after Screen 10 (FR-ON-03, AC-F-08).
///
/// **A contract, not a router.** ONB-3 owns the mapping; ONB-10 and NAV-1 read it. The
/// destinations belong to tickets that do not exist yet, so the routes are reserved
/// constants rather than registered routes — which is the honest shape: the mapping is
/// testable now, and the ticket that builds each destination registers its own path.
@immutable
class IntentDestination {
  const IntentDestination._();

  /// REQ-1 — the notarization request wizard.
  static const String notarizeRoute = '/request/new';

  /// SGN-1 — the signing flow. Blocked on open item #24; the route is reserved so the
  /// mapping can be proven before the flow exists.
  static const String signRoute = '/sign';

  /// INV-1 — invitation entry / deep-link resolution.
  static const String invitedRoute = '/invitation';

  /// NAV-1 — browse-only home.
  static const String exploreRoute = '/';

  /// The destination for [intent]. Exhaustive by construction: a new intent does not
  /// compile until it has somewhere to go.
  static String forIntent(OnboardingIntent intent) => switch (intent) {
    OnboardingIntent.notarize => notarizeRoute,
    OnboardingIntent.sign => signRoute,
    OnboardingIntent.invited => invitedRoute,
    OnboardingIntent.explore => exploreRoute,
  };

  /// Every destination, for the AC-F-08 routing demonstration.
  static Map<OnboardingIntent, String> get all => <OnboardingIntent, String>{
    for (final OnboardingIntent intent in OnboardingIntent.values)
      intent: forIntent(intent),
  };
}
