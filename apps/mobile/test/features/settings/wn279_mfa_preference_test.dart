import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/presentation/widgets/mfa_preference_tile.dart';
import 'package:mobile/services/api/api_client.dart';

/// `WN-279` — email MFA could be turned on and never off from a phone.
///
/// **A shipped transport with no caller.** `HttpMfaClient` implements all four routes,
/// `mfaClientProvider` serves the real client, and `setPreference` had exactly two callers
/// — both tests. Web has carried the switch in Settings → Security the whole time
/// (`settings-page-content.tsx`), so a user who enabled MFA in a browser was challenged at
/// every sign-in on mobile with no control anywhere in the app to stop it.
class _Routes implements HttpClientAdapter {
  _Routes({
    this.enabled = false,
    this.mfaVerified = true,
    this.statusFails = false,
    this.writeFails = false,
  });

  bool enabled;
  final bool mfaVerified;
  final bool statusFails;
  final bool writeFails;

  final List<String> called = <String>[];
  final List<Object?> writes = <Object?>[];

  /// When set, a preference write waits for it: a write still in flight (MQA-13).
  Completer<void>? hold;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    called.add('${options.method} ${options.path}');

    if (options.path.endsWith('/email/mfa/status')) {
      if (statusFails) return _error();
      return _json(
        '{"enabled":$enabled,"mfaVerified":$mfaVerified,'
        '"expiresAt":null,"resendAvailableAt":null}',
      );
    }

    if (options.path.endsWith('/email/mfa/preference')) {
      if (options.method == 'GET') return _json('{"enabled":$enabled}');
      writes.add(options.data);
      final Completer<void>? h = hold;
      if (h != null) await h.future;
      if (writeFails) return _error();
      // The server's own answer, which the client is required to believe over the value
      // it sent.
      final Object? data = options.data;
      if (data is Map && data['enabled'] is bool) {
        enabled = data['enabled'] as bool;
      }
      return _json('{"enabled":$enabled}');
    }

    return _json('{}');
  }

  ResponseBody _json(String body) => ResponseBody.fromString(
    body,
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );

  ResponseBody _error() => ResponseBody.fromString(
    '{"message":"nope"}',
    500,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}

void main() {
  Widget tile(_Routes routes) {
    final Dio dio = Dio()..httpClientAdapter = routes;
    return ProviderScope(
      overrides: [dioProvider.overrideWithValue(dio)],
      child: MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: const Scaffold(body: MfaPreferenceTile()),
      ),
    );
  }

  group('WN279-T01 — the switch exists, and reports the server', () {
    testWidgets('it reads status once, not status and preference both', (
      WidgetTester tester,
    ) async {
      // Web runs two queries and ORs them; `EmailMfaStatusSchema` already carries
      // `enabled`, so a second request could only add a way to disagree with itself.
      final _Routes routes = _Routes(enabled: true);
      await tester.pumpWidget(tile(routes));
      await tester.pumpAndSettle();

      expect(
        routes.called.where((String c) => c.endsWith('/email/mfa/status')),
        hasLength(1),
      );
      expect(
        routes.called.any(
          (String c) => c == 'GET /api/v1/email/mfa/preference',
        ),
        isFalse,
      );
    });

    testWidgets('an enabled account sees the switch on', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(tile(_Routes(enabled: true)));
      await tester.pumpAndSettle();

      final Switch row = tester.widget<Switch>(find.byType(Switch));
      expect(row.value, isTrue);
    });

    testWidgets('a disabled account sees it off', (WidgetTester tester) async {
      await tester.pumpWidget(tile(_Routes()));
      await tester.pumpAndSettle();

      final Switch row = tester.widget<Switch>(find.byType(Switch));
      expect(row.value, isFalse);
    });

    testWidgets('a status read that failed draws no switch at all', (
      WidgetTester tester,
    ) async {
      // A control at a guessed position is one whose first tap does something the user did
      // not ask for — and the safe-looking guess (off) is the one that invites someone to
      // "enable" protection they already have.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(tile(_Routes(statusFails: true)));
      await tester.pumpAndSettle();

      expect(find.byType(Switch), findsNothing);
      expect(find.text(l10n.setMfaUnavailable), findsOneWidget);
      expect(find.byKey(const Key('settings-row-mfa-retry')), findsOneWidget);
    });
  });

  group('WN279-T02 — turning it off actually turns it off', () {
    testWidgets('the write is sent, and the switch follows the server', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final _Routes routes = _Routes(enabled: true);
      await tester.pumpWidget(tile(routes));
      await tester.pumpAndSettle();

      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      expect(routes.writes, hasLength(1));
      expect(routes.writes.single, containsPair('enabled', false));
      expect(tester.widget<Switch>(find.byType(Switch)).value, isFalse);
      expect(find.text(l10n.setMfaTurnedOff), findsOneWidget);
    });

    // MQA-13 (iOS walk, 11/6): turned on, then straight back off; the off tap landed
    // while the on write was in flight and was dropped, so it took a second tap.
    testWidgets('MQA13-MFA a tap during a write is kept: the last tap wins', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes()..hold = Completer<void>();
      await tester.pumpWidget(tile(routes));
      await tester.pumpAndSettle();

      await tester.tap(find.byType(Switch)); // on, held in flight
      await tester.pump();
      await tester.tap(find.byType(Switch)); // straight back off
      await tester.pump();
      expect(
        tester.widget<Switch>(find.byType(Switch)).value,
        isFalse,
        reason: 'the switch shows the last tap at once',
      );

      routes.hold!.complete();
      routes.hold = null;
      await tester.pumpAndSettle();

      expect(routes.writes, hasLength(2));
      expect(routes.writes.last, containsPair('enabled', false));
      expect(routes.enabled, isFalse);
      expect(tester.widget<Switch>(find.byType(Switch)).value, isFalse);
    });

    testWidgets('a refused write puts the switch back and says so', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(tile(_Routes(enabled: true, writeFails: true)));
      await tester.pumpAndSettle();

      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      expect(
        tester.widget<Switch>(find.byType(Switch)).value,
        isTrue,
        reason:
            'a switch left showing a position the server refused is worse than '
            'one that never moved',
      );
      expect(find.text(l10n.setMfaChangeFailed), findsOneWidget);
    });

    // MQA-9: Settings has no Scaffold of its own, so a snackbar raised there was drawn on
    // the hidden screen underneath. Hosted that way, the refusal must still be said.
    testWidgets(
      'a refused write is said under the switch where there is no Scaffold',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        final Dio dio = Dio()
          ..httpClientAdapter = _Routes(enabled: true, writeFails: true);
        await tester.pumpWidget(
          ProviderScope(
            overrides: [dioProvider.overrideWithValue(dio)],
            child: MaterialApp(
              theme: AppTheme.light(),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              home: const Material(child: MfaPreferenceTile()),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.tap(find.byType(Switch));
        await tester.pumpAndSettle();

        expect(
          find.byKey(const Key('settings-row-mfa-failed')),
          findsOneWidget,
        );
        expect(find.text(l10n.setMfaChangeFailed), findsOneWidget);
      },
    );

    testWidgets('disabling lowers the pending challenge', (
      WidgetTester tester,
    ) async {
      // `setPreference` clears `mfaRequiredAt` across this user's sessions server-side.
      // Mobile raises its challenge from an interceptor and the router redirects for as
      // long as it is pending — so without this the user would be held at a code screen
      // for a control they had just switched off.
      final _Routes routes = _Routes(enabled: true, mfaVerified: false);
      await tester.pumpWidget(tile(routes));
      await tester.pumpAndSettle();

      final ProviderContainer container = ProviderScope.containerOf(
        tester.element(find.byType(MfaPreferenceTile)),
      );
      container.read(mfaChallengeProvider).raise('/documents');
      expect(container.read(mfaChallengeProvider).isPending, isTrue);

      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      expect(container.read(mfaChallengeProvider).isPending, isFalse);
    });

    testWidgets('enabling leaves a pending challenge alone', (
      WidgetTester tester,
    ) async {
      // Only the disable path clears it. Enabling says nothing about whether this session
      // has passed a check, and lowering the challenge here would wave a user past one the
      // server is still waiting for.
      final _Routes routes = _Routes(mfaVerified: false);
      await tester.pumpWidget(tile(routes));
      await tester.pumpAndSettle();

      final ProviderContainer container = ProviderScope.containerOf(
        tester.element(find.byType(MfaPreferenceTile)),
      );
      container.read(mfaChallengeProvider).raise('/documents');

      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();

      expect(container.read(mfaChallengeProvider).isPending, isTrue);
    });
  });

  group('WN279-T03 — this sign-in is a different fact from the setting', () {
    testWidgets('an unverified session is told a code is still needed', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(tile(_Routes(enabled: true, mfaVerified: false)));
      await tester.pumpAndSettle();

      expect(find.text(l10n.setMfaVerifyNeeded), findsOneWidget);
    });

    testWidgets('a verified session is told so', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(tile(_Routes(enabled: true)));
      await tester.pumpAndSettle();

      expect(find.text(l10n.setMfaVerifiedNow), findsOneWidget);
    });

    testWidgets('with the setting off, no session line is drawn', (
      WidgetTester tester,
    ) async {
      // There is no check to have passed or failed, so saying anything about one would be
      // noise at best.
      await tester.pumpWidget(tile(_Routes(mfaVerified: false)));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('settings-row-mfa-session')), findsNothing);
    });
  });
}
