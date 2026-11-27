import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/security/screen_capture.dart';

/// Applies the SEC-06 matrix to a screen.
///
/// **One wrapper, not a call in each screen's `initState`.** Screen-capture protection is
/// a property of *being on* a screen, and the failure mode of the per-screen version is
/// silent: a screen that forgets to turn it off leaves every later screen protected (so
/// the user cannot screenshot a help article), and a screen that forgets to turn it on
/// leaks the thing the matrix exists for. A widget's lifecycle gets both ends right.
///
/// **Android only, and it says so.** `FLAG_SECURE` has no iOS counterpart — iOS notifies
/// *after* a screenshot and cannot prevent one — so on iOS this is the app-switcher cover
/// and nothing more. That gap is [ProtectedSurface.hasPlatformGap] and is documented in
/// `docs/security/hrd-1-screenshot-matrix.md` rather than hidden behind a wrapper that
/// looks the same on both platforms.
class QProtectedSurface extends StatefulWidget {
  const QProtectedSurface({
    super.key,
    required this.surfaceId,
    required this.child,
    @visibleForTesting this.channel,
    @visibleForTesting this.platformOverride,
  });

  /// An id from [ScreenCaptureMatrix.surfaces]. An unknown id is an error rather than a
  /// no-op: a typo must not read as "this screen needs no protection".
  final String surfaceId;

  final Widget child;

  final MethodChannel? channel;
  final TargetPlatform? platformOverride;

  /// The platform channel the Android host listens on.
  static const MethodChannel defaultChannel = MethodChannel(
    'ph.qlegal.mobile/screen_capture',
  );

  /// How many mounted, actually-protected surfaces are holding each channel secure
  /// (PLAT-1 fix 1, QA-PLAT-1 AC1).
  ///
  /// **Keyed by channel, not a single global count.** Production has exactly one —
  /// [defaultChannel] — so every real surface shares one entry here, which is the whole
  /// point: `FLAG_SECURE` is a property of the *window*, not of any one screen, so two
  /// surfaces stacked on top of each other (a document sheet opened from within a
  /// protected session, for instance) must both be able to hold it without either one's
  /// dispose releasing what the other still needs. Keying by channel rather than counting
  /// globally means a test's own channel runs independently of another test's without the
  /// two having to coordinate a shared reset.
  static final Map<MethodChannel, int> _secureCounts = <MethodChannel, int>{};

  /// Test-only: clears every channel's held count.
  ///
  /// `const MethodChannel('...')` values are canonicalised, so two tests that name the
  /// same channel string get the *same* object, and this count would otherwise leak from
  /// one test to the next whenever a widget tree was torn down by `pumpWidget` rather than
  /// disposed one surface at a time.
  @visibleForTesting
  static void resetSecureCountsForTesting() => _secureCounts.clear();

  @override
  State<QProtectedSurface> createState() => _QProtectedSurfaceState();
}

class _QProtectedSurfaceState extends State<QProtectedSurface> {
  ProtectedSurface? _surface;

  /// Whether *this* instance is one of the ones counted in
  /// [QProtectedSurface._secureCounts] — i.e. whether it actually applied protection on
  /// mount. Only an instance that incremented the count is allowed to decrement it, so a
  /// surface on a platform where [ScreenCaptureMatrix.effectiveFor] is not
  /// [ScreenCaptureProtection.blocked] (iOS today) never touches the count at all.
  bool _holdsProtection = false;

  MethodChannel get _channel =>
      widget.channel ?? QProtectedSurface.defaultChannel;

  bool get _isBlockedOnThisPlatform {
    final ProtectedSurface? surface = _surface;
    if (surface == null) return false;
    return ScreenCaptureMatrix.effectiveFor(
          surface,
          platform: widget.platformOverride,
        ) ==
        ScreenCaptureProtection.blocked;
  }

  @override
  void initState() {
    super.initState();
    _surface = ScreenCaptureMatrix.forId(widget.surfaceId);
    assert(
      _surface != null,
      'SEC-06: "${widget.surfaceId}" is not in the screen-capture matrix. Add it there '
      'with its rationale rather than protecting a screen the matrix does not list.',
    );
    _acquire();
  }

  @override
  void dispose() {
    // Released on the way out, so the screen after the LAST protected surface is not
    // protected by inheritance. For a senior user the screenshot *is* the help channel
    // (SF-27), and silently disabling it for the rest of the session is a support call
    // nobody can diagnose.
    //
    // **Only true of the last one, not of any one dispose** (PLAT-1 fix 1). Two surfaces
    // can be mounted at once — a signing sheet opened from within the live session, say —
    // and `FLAG_SECURE` is one flag on one window: releasing it because *a* surface left
    // is wrong the moment a second one is still up. `_release` only calls the host when
    // the count this surface is part of reaches zero.
    _release();
    super.dispose();
  }

  /// Increments the shared count and, only on the 0-to-1 transition, tells the host to
  /// secure the window. A surface that is not actually blocked on this platform (iOS)
  /// never joins the count, so it can never be the one whose mount wrongly claims the
  /// window is now protected.
  void _acquire() {
    if (!_isBlockedOnThisPlatform) return;
    _holdsProtection = true;
    final int next = (QProtectedSurface._secureCounts[_channel] ?? 0) + 1;
    QProtectedSurface._secureCounts[_channel] = next;
    if (next == 1) _invoke(secure: true);
  }

  /// Decrements the shared count and, only on the 1-to-0 transition, tells the host to
  /// release the window. A surface that never incremented the count (it did not hold
  /// [_holdsProtection]) must not decrement someone else's hold.
  void _release() {
    if (!_holdsProtection) return;
    _holdsProtection = false;
    final int next = (QProtectedSurface._secureCounts[_channel] ?? 1) - 1;
    if (next <= 0) {
      QProtectedSurface._secureCounts.remove(_channel);
      _invoke(secure: false);
    } else {
      QProtectedSurface._secureCounts[_channel] = next;
    }
  }

  void _invoke({required bool secure}) {
    // Fire and forget, and never fatal: a host that has not registered the channel yet
    // must not take down an ID capture screen. The gate asserts the matrix, and the
    // release checklist asserts the host.
    _channel
        .invokeMethod<void>('setSecure', <String, bool>{'secure': secure})
        .catchError((Object _) {});
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
