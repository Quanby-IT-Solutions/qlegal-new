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

  @override
  State<QProtectedSurface> createState() => _QProtectedSurfaceState();
}

class _QProtectedSurfaceState extends State<QProtectedSurface> {
  ProtectedSurface? _surface;

  MethodChannel get _channel =>
      widget.channel ?? QProtectedSurface.defaultChannel;

  @override
  void initState() {
    super.initState();
    _surface = ScreenCaptureMatrix.forId(widget.surfaceId);
    assert(
      _surface != null,
      'SEC-06: "${widget.surfaceId}" is not in the screen-capture matrix. Add it there '
      'with its rationale rather than protecting a screen the matrix does not list.',
    );
    _apply(secure: true);
  }

  @override
  void dispose() {
    // Released on the way out, so the next screen is not protected by inheritance. For a
    // senior user the screenshot *is* the help channel (SF-27), and silently disabling it
    // for the rest of the session is a support call nobody can diagnose.
    _apply(secure: false);
    super.dispose();
  }

  void _apply({required bool secure}) {
    final ProtectedSurface? surface = _surface;
    if (surface == null) return;
    if (ScreenCaptureMatrix.effectiveFor(
          surface,
          platform: widget.platformOverride,
        ) !=
        ScreenCaptureProtection.blocked) {
      return;
    }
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
