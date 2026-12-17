import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/app.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// Exactly what the running backend answers a wrong password.
class _Refuses implements HttpClientAdapter {
  _Refuses({this.delay = Duration.zero});

  /// A real server takes a moment. With an instant one the second attempt's failure lands
  /// inside the same frame that cleared the first, and "the old error is gone while the
  /// new attempt runs" cannot be observed at all.
  final Duration delay;

  @override
  void close({bool force = false}) {}
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (delay > Duration.zero) await Future<void>.delayed(delay);
    return ResponseBody.fromString(
      '{"code":"INVALID_EMAIL_OR_PASSWORD","message":"Invalid email or password"}',
      401,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// `WN-125` — the error was in the widget tree and never on the screen.
///
/// Three reports said a wrong password produced no visible error. The screen had reported
/// one since FND-6, and every test for it passed, because they all asked `find.text` —
/// which finds a widget whether or not a user could see it, and finds it just as happily
/// inside a `SnackBar` that has already animated away.
///
/// So these assert the two properties the old tests never did: the report is **within the
/// screen**, and it is **still there later**.
void main() {
  Future<void> refuseASignIn(
    WidgetTester tester, {
    Duration delay = Duration.zero,
  }) async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();

    final Dio dio = Dio()..httpClientAdapter = _Refuses(delay: delay);
    dio.interceptors.add(
      ShellInterceptor(
        policy: const NetworkPolicy(),
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
        client: dio,
        sleep: (Duration _) async {},
      ),
    );

    final ProviderContainer container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        authClientProvider.overrideWithValue(HttpAuthClient(dio)),
      ],
    );
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(container: container, child: const App()),
    );
    await tester.pumpAndSettle();
    container.read(appRouterProvider).go(AppRoutes.login);
    await tester.pumpAndSettle();

    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('login-email-field')),
        matching: find.byType(TextField),
      ),
      'juan@example.ph',
    );
    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('login-password-field')),
        matching: find.byType(TextField),
      ),
      'wrongpassword8',
    );
    await tester.pump();
    // Reached rather than assumed on screen: the reference sets the sign-up prompt and
    // the support row after the action, so the page scrolls on a short surface.
    await tester.ensureVisible(find.byKey(const Key('login-primary')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('login-primary')));
    await tester.pumpAndSettle();
  }

  group('AUTH1-T27 — the refusal is on the screen, not merely in the tree', () {
    testWidgets('it lies inside the viewport', (WidgetTester tester) async {
      await refuseASignIn(tester);

      final Finder problem = find.text("That didn't match");
      expect(problem, findsOneWidget);

      final Rect rect = tester.getRect(problem);
      final Size screen =
          tester.view.physicalSize / tester.view.devicePixelRatio;

      expect(rect.height, greaterThan(0), reason: 'laid out to nothing');
      expect(rect.width, greaterThan(0), reason: 'laid out to nothing');
      expect(
        rect.top >= 0 &&
            rect.bottom <= screen.height &&
            rect.left >= 0 &&
            rect.right <= screen.width,
        isTrue,
        reason:
            'reported at $rect, off a ${screen.width}x${screen.height} screen',
      );
    });

    testWidgets('it is still there a minute later', (
      WidgetTester tester,
    ) async {
      // The property the overlay did not have. A user who mistypes, looks at the keyboard,
      // and looks back must still be able to find out what happened.
      await refuseASignIn(tester);
      expect(find.text("That didn't match"), findsOneWidget);

      await tester.pump(const Duration(seconds: 60));
      await tester.pumpAndSettle();

      expect(
        find.text("That didn't match"),
        findsOneWidget,
        reason: 'a report the user has to catch is a report they will miss',
      );
    });

    testWidgets('a fresh attempt clears the last refusal', (
      WidgetTester tester,
    ) async {
      // Otherwise a stale "that didn't match" sits under a spinner during the retry, and
      // the user cannot tell which attempt it belongs to.
      await refuseASignIn(tester, delay: const Duration(milliseconds: 200));
      expect(find.text("That didn't match"), findsOneWidget);

      // The banner pushes the button down in an 800x600 viewport, so scroll it back into
      // reach — otherwise the tap lands on nothing and the assertion below passes for the
      // wrong reason.
      await tester.ensureVisible(find.byKey(const Key('login-primary')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('login-primary')));
      await tester.pump();

      expect(find.text("That didn't match"), findsNothing);

      // ...and comes back when this attempt is refused in its turn.
      await tester.pumpAndSettle();
      expect(find.text("That didn't match"), findsOneWidget);
    });
  });
}
