import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/terms_acceptance_interceptor.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/terms_acceptance_client.dart';
import 'package:mobile/features/onboarding/data/terms_consent_memory.dart';
import 'package:mobile/features/onboarding/presentation/screens/terms_acceptance_route.dart';
import 'package:mobile/features/onboarding/presentation/terms_acceptance.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// SHIP-13 — mobile never recorded the Terms and Privacy acceptance.
///
/// `PlatformEntryGuard` answers `403 Terms acceptance required` to every call outside a
/// short exempt list until `users.termsAcceptedAt` is set, and the phone had no way to set
/// it. These tests pin the step that does: shown first when the profile owes it, one
/// request on accept, identity verification when the server asks for it, a net for a 403
/// that slipped past, and no step for an account that has already accepted.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Map<String, Object?> profileJson({
    Object? termsAcceptedAt,
    bool includeTerms = true,
    String role = 'client',
  }) => <String, Object?>{
    'id': 'u1',
    'name': 'Juan Cruz',
    'email': 'juan@example.ph',
    'role': role,
    if (includeTerms) 'termsAcceptedAt': termsAcceptedAt,
  };

  group('SHIP13-T01 — the profile says whether the acceptance is owed', () {
    test('termsAcceptedAt null on a gated role is owed', () {
      expect(UserProfile.fromJson(profileJson())!.owesTermsAcceptance, isTrue);
      expect(
        UserProfile.fromJson(profileJson(role: 'enp'))!.owesTermsAcceptance,
        isTrue,
      );
    });

    test('a timestamp is accepted', () {
      final UserProfile p = UserProfile.fromJson(
        profileJson(termsAcceptedAt: '2026-10-20T08:00:00.000Z'),
      )!;
      expect(p.owesTermsAcceptance, isFalse);
    });

    test('a body without the field is not treated as owing', () {
      expect(
        UserProfile.fromJson(
          profileJson(includeTerms: false),
        )!.owesTermsAcceptance,
        isFalse,
      );
    });

    test('a role the guard does not gate is never owing', () {
      expect(
        UserProfile.fromJson(profileJson(role: 'admin'))!.owesTermsAcceptance,
        isFalse,
      );
    });
  });

  group('SHIP13-T02 — the route rules', () {
    RouteDecision resolve(String location, {required bool termsPending}) =>
        RouteRules.resolve(
          location: location,
          isOnboardingDone: true,
          hasSession: true,
          resume: null,
          resumeApplied: true,
          termsPending: termsPending,
        );

    test(
      '(a) an account that owes the acceptance is sent to the step first',
      () {
        for (final String where in <String>[
          AppRoutes.home,
          AppRoutes.documents,
          AppRoutes.messages,
          AppRoutes.settings,
        ]) {
          expect(
            resolve(where, termsPending: true).redirect,
            AppRoutes.termsAcceptance,
            reason: where,
          );
        }
      },
    );

    test(
      'the step, identity verification and the documents stay reachable',
      () {
        for (final String where in <String>[
          AppRoutes.termsAcceptance,
          AppRoutes.identityIntro,
          AppRoutes.idCapture,
          AppRoutes.liveness,
          AppRoutes.onboardingSuccess,
          AppRoutes.confirmEmail,
          '${AppRoutes.settingsLegal}/terms',
        ]) {
          expect(
            resolve(where, termsPending: true).redirect,
            isNull,
            reason: where,
          );
        }
      },
    );

    test('(c) an account that has accepted never sees the step', () {
      expect(resolve(AppRoutes.home, termsPending: false).redirect, isNull);
      expect(
        resolve(AppRoutes.documents, termsPending: false).redirect,
        isNull,
      );
    });

    test('without a session the step is not offered', () {
      final RouteDecision d = RouteRules.resolve(
        location: AppRoutes.home,
        isOnboardingDone: true,
        hasSession: false,
        resume: null,
        resumeApplied: true,
        termsPending: true,
      );
      expect(d.redirect, AppRoutes.login);
    });
  });

  group('SHIP13-T03 — the 403 is its own failure', () {
    final List<(String, Object)> bodies = <(String, Object)>[
      (
        'flat Nest',
        <String, Object?>{
          'statusCode': 403,
          'message': 'Terms acceptance required',
        },
      ),
      (
        'Nest envelope',
        <String, Object?>{
          'success': false,
          'error': <String, Object?>{'message': 'Terms acceptance required'},
        },
      ),
      ('raw JSON', '{"message":"Terms acceptance required","statusCode":403}'),
    ];
    for (final (String name, Object body) in bodies) {
      test('$name maps to termsRequired', () {
        final QFailure f = FailureMapper.fromStatus(403, body: body);
        expect(f.kind, FailureKind.termsRequired);
        expect(f.supportCode, 'QL33');
      });
    }

    test('the platform-entry identity refusal is its own kind', () {
      final QFailure f = FailureMapper.fromStatus(
        403,
        body: <String, Object?>{
          'defined': false,
          'code': 'FORBIDDEN',
          'status': 403,
          'message':
              'Complete identity verification before entering the platform.',
        },
      );
      expect(f.kind, FailureKind.identityUnverified);
      expect(f.supportCode, 'QL34');
      final FailureCopy copy = FailureCopy.of(l10n, f);
      expect(copy.title, l10n.shellErrorIdentityTitle);
    });

    test('the email and plain refusals are unchanged', () {
      expect(
        FailureMapper.fromStatus(
          403,
          body: <String, Object?>{'message': 'Email verification required'},
        ).kind,
        FailureKind.emailUnconfirmed,
      );
      expect(FailureMapper.fromStatus(403).kind, FailureKind.forbidden);
    });

    test('(d) the user reads the app\'s words, not the server\'s', () {
      final FailureCopy copy = FailureCopy.of(
        l10n,
        FailureMapper.of(FailureKind.termsRequired),
      );
      expect(copy.title, l10n.shellErrorTermsTitle);
      expect(copy.title, isNot(l10n.shellErrorForbiddenTitle));
      expect(copy.body, isNot(contains('Terms acceptance required')));
    });

    test('the interceptor tells the app and the request still fails', () async {
      int raised = 0;
      final Dio dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (RequestOptions o, RequestInterceptorHandler h) =>
                h.reject(
                  DioException(
                    requestOptions: o,
                    error: FailureMapper.of(FailureKind.termsRequired),
                  ),
                  true,
                ),
          ),
        )
        ..interceptors.add(
          TermsAcceptanceInterceptor(onRequired: () => raised++),
        );
      await expectLater(
        dio.get<Object?>('http://localhost/api/v1/documents'),
        throwsA(isA<DioException>()),
      );
      expect(raised, 1);
    });

    test('a different failure does not raise it', () async {
      int raised = 0;
      final Dio dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (RequestOptions o, RequestInterceptorHandler h) =>
                h.reject(
                  DioException(
                    requestOptions: o,
                    error: FailureMapper.of(FailureKind.forbidden),
                  ),
                  true,
                ),
          ),
        )
        ..interceptors.add(
          TermsAcceptanceInterceptor(onRequired: () => raised++),
        );
      await expectLater(
        dio.get<Object?>('http://localhost/x'),
        throwsA(isA<DioException>()),
      );
      expect(raised, 0);
    });

    group('the prompt opens the step once, from the right places', () {
      late int opened;
      late int refreshed;
      late String location;
      late DateTime now;
      TermsAcceptancePrompt prompt() => TermsAcceptancePrompt(
        currentLocation: () => location,
        openStep: () => opened++,
        refreshProfile: () => refreshed++,
        clock: () => now,
      );

      setUp(() {
        opened = 0;
        refreshed = 0;
        location = '/documents';
        now = DateTime.utc(2026, 10, 20, 9);
      });

      test('three 403s from one screen open one step', () {
        final TermsAcceptancePrompt p = prompt();
        p
          ..raise()
          ..raise()
          ..raise();
        expect(opened, 1);
        expect(refreshed, 3);
      });

      test('and again once the cooldown has passed', () {
        final TermsAcceptancePrompt p = prompt()..raise();
        now = now.add(const Duration(minutes: 1));
        p.raise();
        expect(opened, 2);
      });

      test(
        'not while the step, identity verification or the documents are up',
        () {
          final TermsAcceptancePrompt p = prompt();
          for (final String where in <String>[
            AppRoutes.termsAcceptance,
            AppRoutes.identityIntro,
            '${AppRoutes.settingsLegal}/privacy',
          ]) {
            location = where;
            p.raise();
          }
          expect(opened, 0);
          expect(refreshed, 3);
        },
      );
    });
  });

  group('SHIP13-T04 — the request', () {
    Dio dioAnswering(int status, Object? body) {
      final Dio dio = Dio();
      dio.httpClientAdapter = _Adapter(status, body);
      // Stands in for the shell interceptor, which maps the refusal and keeps the response.
      dio.interceptors.add(
        InterceptorsWrapper(
          onError: (DioException e, ErrorInterceptorHandler h) => h.reject(
            DioException(
              requestOptions: e.requestOptions,
              response: e.response,
              type: e.type,
              error: FailureMapper.map(e),
            ),
            true,
          ),
        ),
      );
      return dio;
    }

    test('200 is accepted', () async {
      final TermsAcceptance r = await HttpTermsAcceptanceClient(
        dioAnswering(200, <String, Object?>{'acceptedAt': '2026-10-20'}),
      ).accept();
      expect(r, TermsAcceptance.accepted);
    });

    test('(b) the identity refusal is a result, not an error', () async {
      final TermsAcceptance r = await HttpTermsAcceptanceClient(
        dioAnswering(403, <String, Object?>{
          'defined': false,
          'code': 'FORBIDDEN',
          'status': 403,
          'message':
              'Complete identity verification before entering the platform.',
        }),
      ).accept();
      expect(r, TermsAcceptance.identityRequired);
    });

    test('any other refusal still throws', () async {
      await expectLater(
        HttpTermsAcceptanceClient(
          dioAnswering(403, <String, Object?>{'message': 'Something else'}),
        ).accept(),
        throwsA(isA<DioException>()),
      );
      await expectLater(
        HttpTermsAcceptanceClient(dioAnswering(500, null)).accept(),
        throwsA(isA<DioException>()),
      );
    });
  });

  group('SHIP13-T05 — the step in an app', () {
    late _FakeTerms terms;
    late bool accepted;
    late int profileReads;
    late ProviderContainer container;
    late IdentityStatus identity;

    setUp(() {
      terms = _FakeTerms();
      accepted = false;
      profileReads = 0;
      identity = IdentityStatus.unverified;
    });

    /// A router that applies the real rules, reading the same provider the app's does.
    Future<GoRouter> pump(
      WidgetTester tester, {
      required bool owes,
      SharedPreferences? prefs,
    }) async {
      await tester.binding.setSurfaceSize(const Size(402, 874));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      accepted = !owes;
      terms.onAccept = () => accepted = true;
      container = ProviderContainer(
        overrides: [
          currentProfileProvider.overrideWith((Ref ref) {
            profileReads++;
            return Future<UserProfile?>.value(
              UserProfile(
                id: 'u1',
                name: 'Juan Cruz',
                email: 'juan@example.ph',
                role: 'client',
                owesTermsAcceptance: !accepted,
                identityStatus: identity,
              ),
            );
          }),
          termsAcceptanceClientProvider.overrideWithValue(terms),
          if (prefs != null) sharedPreferencesProvider.overrideWithValue(prefs),
          profileClientProvider.overrideWithValue(
            const UnavailableProfileClient(),
          ),
        ],
        retry: (int _, Object _) => null,
      );
      addTearDown(container.dispose);
      await container.read(currentProfileProvider.future);

      final ValueNotifier<int> refresh = ValueNotifier<int>(0);
      container.listen(
        isTermsAcceptancePendingProvider,
        (_, _) => refresh.value++,
      );
      container.listen(
        isIdentityUnderReviewProvider,
        (_, _) => refresh.value++,
      );
      final GoRouter router = GoRouter(
        initialLocation: AppRoutes.home,
        refreshListenable: refresh,
        redirect: (BuildContext _, GoRouterState state) => RouteRules.resolve(
          location: state.matchedLocation,
          isOnboardingDone: true,
          hasSession: true,
          resume: null,
          resumeApplied: true,
          termsPending: container.read(isTermsAcceptancePendingProvider),
          identityUnderReview: container.read(isIdentityUnderReviewProvider),
        ).redirect,
        routes: <RouteBase>[
          GoRoute(
            path: AppRoutes.home,
            builder: (_, _) => const Scaffold(body: Text('home-screen')),
          ),
          GoRoute(
            path: AppRoutes.termsAcceptance,
            builder: (_, _) => const TermsAcceptanceRoute(),
          ),
          GoRoute(
            path: AppRoutes.identityIntro,
            builder: (_, _) => const Scaffold(body: Text('identity-screen')),
          ),
          GoRoute(
            path: AppRoutes.onboardingSuccess,
            builder: (_, _) => const Scaffold(body: Text('review-screen')),
          ),
          GoRoute(
            path: '${AppRoutes.settingsLegal}/:document',
            builder: (_, GoRouterState s) =>
                Scaffold(body: Text('legal-${s.pathParameters['document']}')),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
            builder: (BuildContext context, Widget? child) => AnalyticsScope(
              service: AnalyticsService.disabled(),
              child: child!,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return router;
    }

    Future<void> tickAndAccept(WidgetTester tester) async {
      // Scrolled to, as a thumb would: the under-review notice (MQA-2) pushes both below
      // the fold of a 402x874 phone.
      await tester.ensureVisible(find.byKey(const Key('terms-gate-agree')));
      await tester.tap(find.byKey(const Key('terms-gate-agree')));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('terms-gate-accept')));
      await tester.tap(find.byKey(const Key('terms-gate-accept')));
      await tester.pumpAndSettle();
    }

    testWidgets('(a) the step is shown first, and accepting calls the endpoint '
        'once and proceeds', (WidgetTester tester) async {
      await pump(tester, owes: true);

      expect(find.text(l10n.termsGateTitle), findsOneWidget);
      // The app is NotarioPH here; the body names it, not the sibling brand (MQA-1 F7).
      expect(
        find.textContaining('NotarioPH needs your agreement'),
        findsOneWidget,
      );
      expect(find.textContaining('Quanby Legal'), findsNothing);
      expect(find.text('home-screen'), findsNothing);
      expect(terms.calls, 0);

      await tickAndAccept(tester);

      expect(terms.calls, 1);
      expect(find.text('home-screen'), findsOneWidget);
      expect(find.text(l10n.termsGateTitle), findsNothing);
      expect(
        container.read(isTermsAcceptancePendingProvider),
        isFalse,
        reason: 'the profile was re-read, so termsAcceptedAt is set',
      );
      expect(profileReads, greaterThanOrEqualTo(2));
    });

    testWidgets('the button waits for the consent box', (
      WidgetTester tester,
    ) async {
      await pump(tester, owes: true);

      await tester.tap(
        find.byKey(const Key('terms-gate-accept')),
        warnIfMissed: false,
      );
      await tester.pumpAndSettle();
      expect(terms.calls, 0);
      expect(find.text(l10n.termsGateAcceptDisabled), findsOneWidget);
    });

    testWidgets('the documents can be read from the step and the user comes '
        'back to it', (WidgetTester tester) async {
      final GoRouter router = await pump(tester, owes: true);

      await tester.tap(find.byKey(const Key('terms-gate-read-terms')));
      await tester.pumpAndSettle();
      expect(find.text('legal-terms'), findsOneWidget);

      router.pop();
      await tester.pumpAndSettle();
      expect(find.text(l10n.termsGateTitle), findsOneWidget);

      await tester.tap(find.byKey(const Key('terms-gate-read-privacy')));
      await tester.pumpAndSettle();
      expect(find.text('legal-privacy'), findsOneWidget);
    });

    testWidgets('(b) a refusal for unverified identity goes to identity '
        'verification', (WidgetTester tester) async {
      terms.result = TermsAcceptance.identityRequired;
      await pump(tester, owes: true);

      await tickAndAccept(tester);

      expect(terms.calls, 1);
      expect(find.text('identity-screen'), findsOneWidget);
      expect(find.text('home-screen'), findsNothing);
    });

    // MQA-2 pass, 2026-10-27, Miguel's iPhone: after the selfie went to manual review,
    // "Go to NotarioPH" led to this step, Accept was refused (403 "Complete identity
    // verification before entering the platform.") and the step sent him back to the
    // identity steps, which ended at the same pending screen: a loop with no way to wait.
    testWidgets(
      'MQA-2: an account under review waits on the review screen, never '
      'the terms step',
      (WidgetTester tester) async {
        identity = IdentityStatus.pending;
        terms.result = TermsAcceptance.identityRequired;
        await pump(tester, owes: true);

        expect(find.text('review-screen'), findsOneWidget);
        expect(find.byKey(const Key('terms-gate-accept')), findsNothing);
        expect(terms.calls, 0);
      },
    );

    testWidgets('MQA-2: a review that starts after the step opened goes to the '
        'review screen, not back through verification', (
      WidgetTester tester,
    ) async {
      terms.result = TermsAcceptance.identityRequired;
      await pump(tester, owes: true);
      expect(find.byKey(const Key('terms-gate-accept')), findsOneWidget);

      identity = IdentityStatus.pending;
      await tickAndAccept(tester);

      expect(terms.calls, 1);
      expect(find.text('identity-screen'), findsNothing);
      expect(find.text('review-screen'), findsOneWidget);
    });

    // MQA-13 AG (iOS walk, 2026-11-09): the server records the acceptance only after
    // identity is verified, so an account that agreed and left the identity check was
    // asked to tick the box again on every launch.
    group('MQA13-AG the phone remembers the agreement', () {
      testWidgets('agreeing while identity is unverified is kept, and the next '
          'visit goes straight to the identity check without the box', (
        WidgetTester tester,
      ) async {
        SharedPreferences.setMockInitialValues(<String, Object>{});
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        terms.result = TermsAcceptance.identityRequired;

        await pump(tester, owes: true, prefs: prefs);
        await tickAndAccept(tester);
        expect(find.text('identity-screen'), findsOneWidget);
        expect(TermsConsentMemory(prefs).givenBy('u1'), isNotNull);

        // A relaunch: a new step, nothing tapped.
        await pump(tester, owes: true, prefs: prefs);
        expect(terms.calls, 2, reason: 'sent again on arrival, not re-asked');
        expect(find.text('identity-screen'), findsOneWidget);
      });

      testWidgets('back from the identity check, the step offers it instead of '
          'the box', (WidgetTester tester) async {
        SharedPreferences.setMockInitialValues(<String, Object>{});
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        await TermsConsentMemory(
          prefs,
        ).remember('u1', DateTime.utc(2026, 11, 9));
        terms.result = TermsAcceptance.identityRequired;

        final GoRouter router = await pump(tester, owes: true, prefs: prefs);
        expect(find.text('identity-screen'), findsOneWidget);
        router.pop();
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('terms-gate-agree')), findsNothing);
        expect(find.text(l10n.termsGateVerifyIdentity), findsOneWidget);
        expect(terms.calls, 1, reason: 'once per visit, never a loop');
      });

      testWidgets('once the server records it, the phone forgets it', (
        WidgetTester tester,
      ) async {
        SharedPreferences.setMockInitialValues(<String, Object>{});
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        await TermsConsentMemory(
          prefs,
        ).remember('u1', DateTime.utc(2026, 11, 9));

        await pump(tester, owes: true, prefs: prefs);
        expect(find.text('home-screen'), findsOneWidget);
        expect(TermsConsentMemory(prefs).givenBy('u1'), isNull);
      });

      test('another account on the phone reads nothing', () async {
        SharedPreferences.setMockInitialValues(<String, Object>{});
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        await TermsConsentMemory(
          prefs,
        ).remember('u1', DateTime.utc(2026, 11, 9));
        expect(TermsConsentMemory(prefs).givenBy('u2'), isNull);
      });
    });

    testWidgets('a failed acceptance says so on the step and can be retried', (
      WidgetTester tester,
    ) async {
      terms.failure = FailureMapper.of(FailureKind.server);
      await pump(tester, owes: true);

      await tickAndAccept(tester);

      expect(find.byKey(const Key('terms-gate-error')), findsOneWidget);
      expect(find.text(l10n.termsGateTitle), findsOneWidget);

      terms.failure = null;
      await tester.tap(find.byKey(const Key('terms-gate-accept')));
      await tester.pumpAndSettle();
      expect(terms.calls, 2);
      expect(find.text('home-screen'), findsOneWidget);
    });

    testWidgets('(c) an account that has accepted never sees the step', (
      WidgetTester tester,
    ) async {
      await pump(tester, owes: false);

      expect(find.text('home-screen'), findsOneWidget);
      expect(find.text(l10n.termsGateTitle), findsNothing);
      expect(terms.calls, 0);
    });

    testWidgets('(d) a 403 "Terms acceptance required" from another call opens '
        'the step, not a generic error', (WidgetTester tester) async {
      // A stale profile: it says accepted, the server says otherwise.
      final GoRouter router = await pump(tester, owes: false);
      expect(find.text('home-screen'), findsOneWidget);

      final TermsAcceptancePrompt prompt = TermsAcceptancePrompt(
        currentLocation: () =>
            router.routerDelegate.currentConfiguration.uri.toString(),
        openStep: () => router.go(AppRoutes.termsAcceptance),
        refreshProfile: () => container.invalidate(currentProfileProvider),
      );
      final Dio dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (RequestOptions o, RequestInterceptorHandler h) =>
                h.reject(
                  DioException(
                    requestOptions: o,
                    response: Response<Object?>(
                      requestOptions: o,
                      statusCode: 403,
                      data: <String, Object?>{
                        'statusCode': 403,
                        'message': 'Terms acceptance required',
                      },
                    ),
                    error: FailureMapper.fromStatus(
                      403,
                      body: <String, Object?>{
                        'message': 'Terms acceptance required',
                      },
                    ),
                  ),
                  true,
                ),
          ),
        )
        ..interceptors.add(
          TermsAcceptanceInterceptor(onRequired: prompt.raise),
        );

      // Dio's request future needs the real event loop, which the test binding's fake
      // clock does not give it.
      await tester.runAsync(
        () => expectLater(
          dio.get<Object?>('http://localhost/api/v1/documents'),
          throwsA(isA<DioException>()),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.termsGateTitle), findsOneWidget);
      expect(find.text('home-screen'), findsNothing);
    });
  });
}

class _FakeTerms implements TermsAcceptanceClient {
  int calls = 0;
  TermsAcceptance result = TermsAcceptance.accepted;
  Object? failure;
  void Function()? onAccept;

  @override
  Future<TermsAcceptance> accept() async {
    calls++;
    final Object? f = failure;
    if (f != null) throw f;
    if (result == TermsAcceptance.accepted) onAccept?.call();
    return result;
  }
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.status, this.body);

  final int status;
  final Object? body;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    return ResponseBody.fromString(
      body == null ? '' : _json(body),
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>['application/json'],
      },
    );
  }

  static String _json(Object? o) => o is Map
      ? '{${o.entries.map((MapEntry<Object?, Object?> e) => '"${e.key}":"${e.value}"').join(',')}}'
      : '$o';

  @override
  void close({bool force = false}) {}
}
