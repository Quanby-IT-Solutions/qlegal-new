import 'package:awesome_notifications/awesome_notifications.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/app.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/notifications/notification_service.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Initialize awesome_notifications before runApp so channels are registered.
  await NotificationService.instance.initialize();

  // Initialize services in parallel for faster startup
  final results = await Future.wait([
    SharedPreferences.getInstance(),
    Future.value(SecureStorageService()),
  ]);

  final sharedPreferences = results[0] as SharedPreferences;
  final storage = results[1] as SecureStorageService;
  // FND-6. The monitor is built here rather than resolved from the container because the
  // Dio client needs it and the container needs the client: one of the two has to exist
  // first, and the monitor is the one with no dependencies of its own.
  final connectivity = ConnectivityMonitor(
    probe: DnsConnectivityProbe(host: Uri.parse(AppConfig.apiBaseUrl).host),
  );
  final dio = await createDio(storage, connectivity: connectivity);

  // OBS-1. The container is built before `runApp` so crash reporting is installed before
  // the first frame — an error during the first build is exactly the error worth having,
  // and a reporter installed inside the widget tree would miss it. `analyticsSinkProvider`
  // is the single override a selected vendor needs (INT-10, open item #5).
  final container = ProviderContainer(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(sharedPreferences),
      secureStorageProvider.overrideWithValue(storage),
      dioProvider.overrideWithValue(dio),
      connectivityMonitorProvider.overrideWithValue(connectivity),
    ],
  );
  CrashReporter(() => container.read(analyticsServiceProvider)).install();

  runApp(UncontrolledProviderScope(container: container, child: const App()));

  // Set up notification action listeners after runApp so navigation and
  // UI updates work correctly when the user taps a notification.
  await NotificationService.instance.setListeners(
    onAction: _handleNotificationAction,
  );
}

/// Global handler for notification tap and action button events.
///
/// This runs on the main isolate after [runApp], so it has access to the
/// navigator and can route the user to the appropriate screen. Extend this
/// function to add routing logic based on the payload.
@pragma('vm:entry-point')
Future<void> _handleNotificationAction(ReceivedAction receivedAction) async {
  final payload = receivedAction.payload;
  if (payload == null) return;

  final screen = payload['screen'];
  debugPrint(
    'Notification action received: '
    'buttonKey=${receivedAction.buttonKeyPressed}, '
    'screen=$screen',
  );

  // TODO: Add navigation logic here once a global navigator key is available.
  // Example:
  // if (screen == 'todos') {
  //   navigatorKey.currentState?.pushNamed('/todos');
  // }
}
