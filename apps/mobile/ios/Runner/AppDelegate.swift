import Flutter
import UIKit
import UserNotifications

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  /// Brightness before the invite QR raised it; restored when the QR leaves.
  private var savedScreenBrightness: CGFloat?

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    // NOT-1 / `WN-156` — iOS asks a delegate whether to present a notification while the
    // app is in the foreground, and with none set it stays silent. `flutter_local_
    // notifications` documents this as its iOS setup step, and it has to happen here:
    // the delegate must be assigned before launching finishes, or a notification that
    // arrives on a cold start has nobody to route its tap to (FR-NOT-03's terminated case).
    //
    // **This does not ask for permission**, which is the distinction that matters on this
    // app. Assigning a delegate is wiring; `requestAuthorization` is the prompt, and it
    // stays where `WN-026` put it — behind `NotificationPermissionPolicy`, at a moment the
    // user has been prepared for, never at launch (SEC-10, ONB-1 AC 3).
    // **Assigned, not cast.** The plugin's README writes this as
    // `self as? UNUserNotificationCenterDelegate`, and an `as?` that fails yields nil and
    // sets nothing — silently, which is the one failure mode this whole investigation has
    // been made of. `FlutterAppDelegate` conforms transitively
    // (`FlutterAppLifeCycleProvider: UNUserNotificationCenterDelegate`), so a direct
    // assignment compiles today and stops compiling on the day that stops being true.
    UNUserNotificationCenter.current().delegate = self

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)

    // Invite QR (spec §4.13): Dart `ph.notario/screen_brightness` raise / restore.
    let channel = FlutterMethodChannel(
      name: "ph.notario/screen_brightness",
      binaryMessenger: engineBridge.applicationRegistrar.messenger()
    )
    channel.setMethodCallHandler { [weak self] call, result in
      guard let self = self else {
        result(nil)
        return
      }
      switch call.method {
      case "raise":
        DispatchQueue.main.async {
          let screen = UIScreen.main
          if self.savedScreenBrightness == nil {
            self.savedScreenBrightness = screen.brightness
          }
          screen.brightness = 1.0
        }
        result(nil)
      case "restore":
        DispatchQueue.main.async {
          if let saved = self.savedScreenBrightness {
            UIScreen.main.brightness = saved
            self.savedScreenBrightness = nil
          }
        }
        result(nil)
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }
}
