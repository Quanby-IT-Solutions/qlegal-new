import 'package:flutter/foundation.dart';

/// Which screens are protected from capture, and to what extent (SEC-06).
///
/// SEC-06 asks for a matrix "applied to each platform's extent, **with gaps documented**".
/// The gaps are the substance of it, so they are typed rather than written only in prose:
/// [ScreenCaptureProtection] distinguishes what a platform actually enforces from what it
/// merely obscures, and a screen that cannot be protected says so instead of appearing
/// protected.
enum ScreenCaptureProtection {
  /// The OS blocks screenshots and screen recording, and blanks the app switcher preview.
  ///
  /// Android `FLAG_SECURE`. There is no iOS equivalent.
  blocked,

  /// The app switcher preview is covered, but a deliberate screenshot still succeeds.
  ///
  /// The best iOS offers: `UIApplication.userDidTakeScreenshotNotification` fires *after*
  /// the fact, and screen-recording state is observable but not preventable.
  ///
  /// **No surface uses this today, and that is the correction PAL-25 F2 made.** Covering
  /// the app-switcher snapshot takes a lifecycle observer that draws over the window on
  /// resign-active; `ios/Runner` has none, no package supplies one, and nothing in `lib`
  /// watches `AppLifecycleState`. Every row claimed this value and it was inert —
  /// [QProtectedSurface] acts only on [blocked] — so the matrix understated its own gap
  /// to a reviewer. Set a row to this only in the change that adds the observer.
  obscuredInBackgroundOnly,

  /// No protection. Named so a screen is never protected by accident or unprotected by
  /// omission — both are decisions, and only one of them is usually intended.
  none,
}

/// A screen that handles material SEC-06 names, and how each platform treats it.
class ProtectedSurface {
  const ProtectedSurface({
    required this.id,
    required this.screens,
    required this.android,
    required this.ios,
    required this.rationale,
  });

  final String id;

  /// Which Annex A / epic screens this surface covers.
  ///
  /// Named for what it holds rather than `description`: nothing here is ever rendered —
  /// the matrix is an audit artefact — and a field called `description` reads like display
  /// copy to a reviewer and to NFR-LOC-01's gate alike.
  final String screens;
  final ScreenCaptureProtection android;
  final ScreenCaptureProtection ios;

  /// Why this surface is on the list. Recorded because the matrix is an audit artefact:
  /// a reviewer needs to know what would leak, not only that something might.
  final String rationale;

  /// Whether the two platforms differ — the gap SEC-06 requires to be documented.
  bool get hasPlatformGap => android != ios;
}

/// The SEC-06 matrix.
///
/// **Not every screen, deliberately.** Blanket protection would cover the welcome screen
/// and the help article, and a user who cannot screenshot an instruction to send to the
/// relative helping them has lost something real — for senior users specifically, the
/// screenshot *is* the help channel (SF-27). So the list is the material SEC-06 names:
/// identity documents, notarized documents, and the live session.
class ScreenCaptureMatrix {
  const ScreenCaptureMatrix._();

  static const List<ProtectedSurface> surfaces = <ProtectedSurface>[
    ProtectedSurface(
      id: 'id_capture',
      screens: 'Government ID capture and review (ONB-8, screens 8).',
      android: ScreenCaptureProtection.blocked,
      ios: ScreenCaptureProtection.none,
      rationale:
          'A screenshot of this screen is a photograph of a government ID sitting in the '
          'camera roll, which is backed up to iCloud and readable by every app the user '
          'has granted photo access to.',
    ),
    ProtectedSurface(
      id: 'liveness',
      screens: 'Liveness check (ONB-9, screen 9).',
      android: ScreenCaptureProtection.blocked,
      ios: ScreenCaptureProtection.none,
      rationale:
          'Biometric capture in progress. SEC-03 names biometrics explicitly, and a '
          'recording of the check is a replay attack against the check.',
    ),
    ProtectedSurface(
      id: 'document_preview',
      screens: 'Document preview and the notarized copy (DOC-3, DEL-1).',
      android: ScreenCaptureProtection.blocked,
      ios: ScreenCaptureProtection.none,
      rationale:
          'Document content. A notarial instrument in the camera roll is the client\'s '
          'private legal document outside the app\'s control.',
    ),
    ProtectedSurface(
      id: 'notarial_session',
      screens: 'Live notarial video session and signing (VID-1, VID-2).',
      android: ScreenCaptureProtection.blocked,
      ios: ScreenCaptureProtection.none,
      rationale:
          'The session is the notarial act itself, and the Rules on Electronic '
          'Notarization make the notary the custodian of its recording — not the parties.',
    ),
  ];

  static ProtectedSurface? forId(String id) {
    for (final ProtectedSurface surface in surfaces) {
      if (surface.id == id) return surface;
    }
    return null;
  }

  /// Every surface where the platforms differ — the SEC-06 "documented gaps".
  static List<ProtectedSurface> get gaps =>
      surfaces.where((ProtectedSurface s) => s.hasPlatformGap).toList();

  /// The protection actually achievable for [surface] on the running platform.
  static ScreenCaptureProtection effectiveFor(
    ProtectedSurface surface, {
    TargetPlatform? platform,
  }) => switch (platform ?? defaultTargetPlatform) {
    TargetPlatform.android => surface.android,
    TargetPlatform.iOS => surface.ios,
    // Every other target is a development host. Claiming protection there would make a
    // desktop debug run look compliant when nothing is enforcing anything.
    _ => ScreenCaptureProtection.none,
  };
}
