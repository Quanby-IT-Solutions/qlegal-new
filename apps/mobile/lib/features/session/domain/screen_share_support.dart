import 'dart:io';

/// Whether this build can publish the device's screen into a session (`WN-229`).
///
/// **Not every platform can, and the control is not drawn where it cannot** — the rule
/// `WN-089` set for Google sign-in and `WN-198` set for a device with no camera. A share
/// button that opens nothing is worse than an absent one, and on a notarial session it
/// would fail at the moment a notary is asking to see something.
///
/// **Android can, once the manifest allows it.** Screen capture goes through
/// `MediaProjection`, which needs a foreground service and, from Android 14, the typed
/// `FOREGROUND_SERVICE_MEDIA_PROJECTION` permission. Both are declared in
/// `android/app/src/main/AndroidManifest.xml`; the system's own consent dialog does the
/// rest, and it is deliberately not something an app can bypass.
///
/// **iOS cannot yet, and saying so is the honest answer.** LiveKit captures the iOS screen
/// through a **Broadcast Upload Extension** — a second Xcode target with its own bundle id,
/// an App Group shared with the app, and its own provisioning profile. None of that exists
/// in `ios/` today (`Runner` is the only target), so `setScreenShareEnabled` has nothing to
/// hand its frames to. Adding the target is tracked as its own piece of work; until it
/// lands this returns false and the control is absent rather than broken.
///
/// The simulator cannot screen share at all, extension or not, so iOS support has to be
/// tested on a physical device.
class ScreenShareSupport {
  const ScreenShareSupport._();

  /// The decision for the platform this build is running on.
  static bool get isAvailable => isAvailableFor(
    isAndroid: Platform.isAndroid,
    hasIosBroadcastExtension: hasIosBroadcastExtension,
  );

  /// Whether `ios/` carries the Broadcast Upload Extension target.
  ///
  /// A constant rather than a runtime probe: the extension is part of the build, so its
  /// presence is known when the build is made and cannot change underneath a running app.
  /// Flipped to `true` in the same change that adds the target — never before, or the
  /// control comes back as a button that opens a picker with nothing in it.
  static const bool hasIosBroadcastExtension = false;

  /// The decision above, with its inputs passed in.
  ///
  /// Separated for the reason `AppConfig.isGoogleSignInConfiguredFor` is: a getter reading
  /// `Platform` cannot be varied by a test, and a rule nothing can exercise is a rule
  /// nobody has checked.
  static bool isAvailableFor({
    required bool isAndroid,
    required bool hasIosBroadcastExtension,
  }) {
    if (isAndroid) return true;
    return hasIosBroadcastExtension;
  }
}
