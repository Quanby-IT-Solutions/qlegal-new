import Flutter
import UIKit
import UserNotifications

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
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
    if #available(iOS 10.0, *) {
      UNUserNotificationCenter.current().delegate = self as? UNUserNotificationCenterDelegate
    }

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
  }
}
