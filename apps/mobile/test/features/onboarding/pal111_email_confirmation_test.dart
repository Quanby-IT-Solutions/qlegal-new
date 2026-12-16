import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/email_confirmation_interceptor.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/http_document_source.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/home/data/client_directory.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/home/presentation/widgets/verification_required_sheet.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/open_slots.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/confirm_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/profile_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../messages/support/qchat_harness.dart';

/// PAL-111 — a phone sign-up starts with its email address unconfirmed.
///
/// The user either enters the emailed code, or defers it ("Verify later", "I'm just
/// exploring") and lands on a limited Home. Everything that needs a confirmed address
/// sends them to the code step first; the server's `EmailVerifiedGuard` is the authority
/// and answers 403 "Email verification required" to the rest.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  const UserProfile unconfirmed = UserProfile(
    id: 'u1',
    name: 'Juan Cruz',
    email: 'juan@example.ph',
    isEmailVerified: false,
  );
  const UserProfile confirmed = UserProfile(
    id: 'u1',
    name: 'Juan Cruz',
    email: 'juan@example.ph',
  );

  late SharedPreferences prefs;
  late InMemorySecureStore vault;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    vault = InMemorySecureStore();
  });

  group('PAL111-T01 — the phone says it is the phone', () {
    test('every request carries X-Qlegal-Client: mobile', () {
      // A source contract, as the neighbouring Origin test is: whether a header is
      // configured is a fact about the file. The server reads it on one route only
      // (POST /auth/sign-up/email), where it starts the account unconfirmed.
      final String source = File('lib/services/api/api_client.dart')
          .readAsStringSync()
          .split('\n')
          .where((String line) => !line.trimLeft().startsWith('//'))
          .join('\n');
      expect(source, contains("'X-Qlegal-Client': 'mobile'"));
      expect(
        source,
        contains("'X-Qlegal-Platform-Id': ApiConstants.platformId"),
      );
    });
  });

  group('PAL111-T02 — a 403 "Email verification required" is its own kind', () {
    // The three bodies the guard's ForbiddenException can arrive as.
    final List<(String, Object)> bodies = <(String, Object)>[
      (
        'Nest envelope',
        <String, Object?>{
          'success': false,
          'error': <String, Object?>{
            'code': 'ForbiddenException',
            'message': 'Email verification required',
          },
        },
      ),
      (
        'flat Nest',
        <String, Object?>{
          'statusCode': 403,
          'message': 'Email verification required',
        },
      ),
      (
        'raw JSON string',
        '{"message":"Email verification required","statusCode":403}',
      ),
    ];

    for (final (String name, Object body) in bodies) {
      test('$name maps to emailUnconfirmed', () {
        final QFailure failure = FailureMapper.fromStatus(403, body: body);
        expect(failure.kind, FailureKind.emailUnconfirmed);
        expect(failure.supportCode, 'QL32');
      });
    }

    test('any other 403 is still a plain refusal', () {
      expect(
        FailureMapper.fromStatus(
          403,
          body: <String, Object?>{
            'error': <String, Object?>{'message': 'MFA required'},
          },
        ).kind,
        FailureKind.forbidden,
      );
      expect(FailureMapper.fromStatus(403).kind, FailureKind.forbidden);
    });

    test('through a real DioException, as the shell interceptor maps it', () {
      final DioException raw = DioException(
        requestOptions: RequestOptions(path: '/api/v1/appointments'),
        type: DioExceptionType.badResponse,
        response: Response<Object?>(
          requestOptions: RequestOptions(path: '/api/v1/appointments'),
          statusCode: 403,
          data: <String, Object?>{
            'success': false,
            'error': <String, Object?>{
              'message': 'Email verification required',
            },
          },
        ),
      );
      expect(FailureMapper.map(raw).kind, FailureKind.emailUnconfirmed);
    });

    test('the user gets the app\'s own words, not the server\'s', () {
      final FailureCopy copy = FailureCopy.of(
        l10n,
        FailureMapper.of(FailureKind.emailUnconfirmed),
      );
      final FailureCopy refusal = FailureCopy.of(
        l10n,
        FailureMapper.of(FailureKind.forbidden),
      );
      expect(copy.title, l10n.shellErrorEmailTitle);
      expect(copy.title, isNot(refusal.title));
      expect(copy.body, isNot(contains('Email verification required')));
    });

    test('the interceptor tells the app, and the request still fails', () async {
      int raised = 0;
      final Dio dio = Dio();
      // Stands in for the shell interceptor, which rejects with the mapped failure inside
      // the DioException; the real mapping is covered above.
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions options, RequestInterceptorHandler h) {
            h.reject(
              DioException(
                requestOptions: options,
                error: FailureMapper.of(FailureKind.emailUnconfirmed),
              ),
              true,
            );
          },
        ),
      );
      dio.interceptors.add(
        EmailConfirmationInterceptor(onRequired: () => raised++),
      );
      await expectLater(
        dio.get<Object?>('http://localhost/api/v1/appointments'),
        throwsA(isA<DioException>()),
      );
      expect(raised, 1);
    });

    test('a different failure does not raise it', () async {
      int raised = 0;
      final Dio dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions options, RequestInterceptorHandler h) {
            h.reject(
              DioException(
                requestOptions: options,
                error: FailureMapper.of(FailureKind.forbidden),
              ),
              true,
            );
          },
        ),
      );
      dio.interceptors.add(
        EmailConfirmationInterceptor(onRequired: () => raised++),
      );
      await expectLater(
        dio.get<Object?>('http://localhost/x'),
        throwsA(isA<DioException>()),
      );
      expect(raised, 0);
    });

    group('the prompt opens the code step once, from the right places', () {
      late int opened;
      late int refreshed;
      late String location;
      late DateTime now;
      EmailConfirmationPrompt prompt() => EmailConfirmationPrompt(
        currentLocation: () => location,
        openCodeStep: () => opened++,
        refreshProfile: () => refreshed++,
        clock: () => now,
      );

      setUp(() {
        opened = 0;
        refreshed = 0;
        location = '/documents';
        now = DateTime.utc(2026, 10, 13, 9);
      });

      test('three 403s from one screen open one code step', () {
        final EmailConfirmationPrompt p = prompt();
        p
          ..raise()
          ..raise()
          ..raise();
        expect(opened, 1);
        expect(refreshed, 3, reason: 'the profile is refreshed every time');
      });

      test('and again once the cooldown has passed', () {
        final EmailConfirmationPrompt p = prompt()..raise();
        now = now.add(const Duration(minutes: 1));
        p.raise();
        expect(opened, 2);
      });

      test('not while the code step, or Annex A, is already on screen', () {
        final EmailConfirmationPrompt p = prompt();
        location = AppRoutes.confirmEmail;
        p.raise();
        location = AppRoutes.verifyEmail;
        p.raise();
        expect(opened, 0);
        expect(refreshed, 2);
      });
    });
  });

  group('PAL111-T03 — Verify email after sign-up', () {
    late _Verifier verifier;
    late List<String> visited;

    setUp(() {
      verifier = _Verifier(onAccept: () {});
      visited = <String>[];
    });

    Future<void> pumpVerify(
      WidgetTester tester, {
      OnboardingIntent intent = OnboardingIntent.notarize,
    }) async {
      await DraftStore(vault).save(SignUpRoute.draftId, <String, String>{
        SignUpRoute.emailKey: 'juan@example.ph',
      });
      final GoRouter router = GoRouter(
        initialLocation: '/onboarding/verify-email',
        routes: <RouteBase>[
          GoRoute(
            path: '/onboarding/verify-email',
            builder: (_, _) => const VerifyEmailRoute(),
          ),
          GoRoute(
            path: '/',
            builder: (_, _) {
              visited.add('/');
              return const Scaffold(body: Text('home screen'));
            },
          ),
          GoRoute(
            path: '/onboarding/identity',
            builder: (_, _) {
              visited.add('/onboarding/identity');
              return const Scaffold(body: Text('identity screen'));
            },
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            draftSecureStorageProvider.overrideWithValue(vault),
            onboardingIntentControllerProvider.overrideWith(
              () => _FixedIntent(intent),
            ),
            onboardingEmailVerifierProvider.overrideWithValue(
              (String _) => verifier,
            ),
            openEmailAppProvider.overrideWithValue(() async {}),
          ],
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
    }

    testWidgets('a code is requested on entry, and the screen never says '
        '"expired" (CON-DEV-10 stays fixed)', (WidgetTester tester) async {
      await pumpVerify(tester);

      expect(verifier.requestCalls, 1);
      expect(find.text('That code has expired'), findsNothing);
      expect(find.text('Verify your email.'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('no second email when a live code already exists', (
      WidgetTester tester,
    ) async {
      verifier.expiresAt = DateTime.now().add(const Duration(minutes: 4));
      await pumpVerify(tester);

      expect(verifier.requestCalls, 0);
      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('a correct code continues to identity verification', (
      WidgetTester tester,
    ) async {
      await pumpVerify(tester);

      await tester.enterText(find.byType(EditableText), '123456');
      await tester.pumpAndSettle();

      expect(verifier.submitted, <String>['123456']);
      expect(find.text('identity screen'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('"Verify later" lands on Home, not on identity, and finishes '
        'onboarding', (WidgetTester tester) async {
      await pumpVerify(tester);

      final Finder later = find.byKey(const Key('verify-email-later'));
      await tester.ensureVisible(later);
      await tester.pumpAndSettle();
      expect(find.text('Verify later'), findsOneWidget);
      await tester.tap(later);
      await tester.pumpAndSettle();

      expect(find.text('home screen'), findsOneWidget);
      expect(visited, isNot(contains('/onboarding/identity')));
      expect(verifier.submitted, isEmpty, reason: 'nothing was verified');
      final ProviderContainer container = ProviderScope.containerOf(
        tester.element(find.byType(MaterialApp)),
      );
      expect(
        container.read(onboardingStateProvider),
        isTrue,
        reason:
            'without it the next launch resumes into Annex A and pulls the user back',
      );
      await tester.pumpWidget(const SizedBox.shrink());
    });
  });

  group('PAL111-T04 — the route rules leave the code step alone', () {
    test('a finished, signed-in account is not swept off /confirm-email', () {
      final RouteDecision decision = RouteRules.resolve(
        location: AppRoutes.confirmEmail,
        isOnboardingDone: true,
        hasSession: true,
        resume: null,
        resumeApplied: true,
      );
      expect(decision.redirect, isNull);
    });

    test(
      'Annex A\'s own Verify email still is (the reason this route exists)',
      () {
        final RouteDecision decision = RouteRules.resolve(
          location: AppRoutes.verifyEmail,
          isOnboardingDone: true,
          hasSession: true,
          resume: null,
          resumeApplied: true,
        );
        expect(decision.redirect, AppRoutes.home);
      },
    );

    test('mid-onboarding with a session is not bounced either', () {
      final RouteDecision decision = RouteRules.resolve(
        location: AppRoutes.confirmEmail,
        isOnboardingDone: false,
        hasSession: true,
        resume: null,
        resumeApplied: true,
      );
      expect(decision.redirect, isNull);
    });

    test('Google sign-up and the hand-off rule are unchanged', () {
      expect(
        RouteRules.afterSignUp(
          intent: OnboardingIntent.notarize,
          isIdentityVerified: false,
        ),
        AppRoutes.identityIntro,
      );
      expect(
        RouteRules.afterSignUp(
          intent: OnboardingIntent.explore,
          isIdentityVerified: false,
        ),
        '/',
      );
      expect(
        RouteRules.afterSignUp(
          intent: OnboardingIntent.notarize,
          isIdentityVerified: true,
        ),
        AppRoutes.home,
      );
      // The Google shortcut hands off through the shared rule and never visits the email
      // step: the server keeps a Google account verified.
      // Since the auth redesign the shortcut lives on the one sign-up page.
      final String page = File(
        'lib/features/onboarding/presentation/screens/sign_up_route.dart',
      ).readAsStringSync();
      final String name = page.substring(
        page.indexOf('Future<void> _goAfterShortcut()'),
        page.indexOf('void _openLegal('),
      );
      expect(name, isNot(contains('AppRoutes.verifyEmail')));
      expect(name, contains('resolveSignUpHandOff'));
    });
  });

  group('PAL111-T05 — held-back data is not asked for', () {
    test('unread count is zero without calling messages', () async {
      final _CountingChat chat = _CountingChat();
      final ProviderContainer container = ProviderContainer(
        overrides: [
          qChatProvider.overrideWithValue(chat),
          dmEventsProvider.overrideWithValue(FakeDmEvents()),
          currentProfileProvider.overrideWith((Ref ref) async => unconfirmed),
        ],
      );
      addTearDown(container.dispose);
      await container.read(currentProfileProvider.future);

      expect(await container.read(unreadConversationsProvider.future), 0);
      expect(chat.conversationCalls, 0);
    });

    test('and the document list makes no request', () async {
      final _CountingSource source = _CountingSource();
      final ProviderContainer container = ProviderContainer(
        overrides: [
          documentSourceProvider.overrideWithValue(source),
          documentCacheStorageProvider.overrideWithValue(InMemorySecureStore()),
          currentProfileProvider.overrideWith((Ref ref) async => unconfirmed),
        ],
      );
      addTearDown(container.dispose);
      await container.read(currentProfileProvider.future);

      await container.read(documentListControllerProvider.future);
      await container.read(documentListControllerProvider.notifier).refresh();
      expect(source.fetches, 0);
    });

    test('a confirmed account is asked for both, as before', () async {
      final _CountingChat chat = _CountingChat();
      final _CountingSource source = _CountingSource();
      final ProviderContainer container = ProviderContainer(
        overrides: [
          qChatProvider.overrideWithValue(chat),
          dmEventsProvider.overrideWithValue(FakeDmEvents()),
          documentSourceProvider.overrideWithValue(source),
          documentCacheStorageProvider.overrideWithValue(InMemorySecureStore()),
          currentProfileProvider.overrideWith((Ref ref) async => confirmed),
        ],
      );
      addTearDown(container.dispose);
      await container.read(currentProfileProvider.future);

      await container.read(unreadConversationsProvider.future);
      await container.read(documentListControllerProvider.future);
      await container.read(documentListControllerProvider.notifier).refresh();
      expect(chat.conversationCalls, 1);
      expect(source.fetches, greaterThan(0));
    });
  });

  group('PAL111-T06 — the profile flag', () {
    test('only an explicit false is "not confirmed"', () {
      UserProfile? read(Map<String, Object?> extra) => UserProfile.fromJson(
        <String, Object?>{'id': 'u', 'name': 'Juan', ...extra},
      );
      expect(
        read(<String, Object?>{'emailVerified': false})!.isEmailVerified,
        isFalse,
      );
      expect(
        read(<String, Object?>{'emailVerified': true})!.isEmailVerified,
        isTrue,
      );
      expect(
        read(<String, Object?>{})!.isEmailVerified,
        isTrue,
        reason:
            'a body that omits the field must not lock a confirmed account out',
      );
    });
  });

  group('PAL111-T07 — Home', () {
    late _Account account;
    late _CountingChat chat;
    late _CountingSource source;
    late _Verifier verifier;
    late GoRouter router;

    setUp(() {
      account = _Account(unconfirmed);
      chat = _CountingChat(
        conversations: <DmConversation>[
          DmConversation(id: 'a', unreadCount: 2),
        ],
      );
      source = _CountingSource();
      verifier = _Verifier(onAccept: () => account.profile = confirmed);
    });

    Future<void> pumpHome(WidgetTester tester) async {
      tester.view.physicalSize = const Size(402, 1800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      router = GoRouter(
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            builder: (_, _) => const Scaffold(
              body: HomeRoute(),
              floatingActionButton: _PlusButton(),
            ),
          ),
          GoRoute(
            path: AppRoutes.confirmEmail,
            builder: (_, _) => const ConfirmEmailRoute(),
          ),
          GoRoute(
            path: AppRoutes.messages,
            builder: (_, _) => const Scaffold(body: Text('messages-screen')),
          ),
          GoRoute(
            path: AppRoutes.identityIntro,
            builder: (_, _) => const Scaffold(body: Text('identity-screen')),
          ),
          GoRoute(
            path: AppRoutes.scan,
            builder: (_, _) => const Scaffold(body: Text('scan-screen')),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            qChatProvider.overrideWithValue(chat),
            dmEventsProvider.overrideWithValue(FakeDmEvents()),
            documentSourceProvider.overrideWithValue(source),
            documentCacheStorageProvider.overrideWithValue(
              InMemorySecureStore(),
            ),
            currentProfileProvider.overrideWith(
              (Ref ref) async => account.profile,
            ),
            onboardingEmailVerifierProvider.overrideWithValue(
              (String _) => verifier,
            ),
            openEmailAppProvider.overrideWithValue(() async {}),
            clientDirectoryProvider.overrideWithValue(const _EmptyDirectory()),
          ],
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
    }

    testWidgets('unconfirmed: the Confirm-your-email card, and no document or '
        'message request', (WidgetTester tester) async {
      await pumpHome(tester);

      expect(find.byKey(const Key('home-confirm-email')), findsOneWidget);
      expect(find.text(l10n.homeConfirmEmailTitle), findsOneWidget);
      expect(source.fetches, 0, reason: '/appointments etc. answer 403');
      expect(chat.conversationCalls, 0, reason: '/messages answers 403');
      // Not a claim about documents nobody was allowed to fetch.
      expect(find.text(l10n.homeEmptyDocumentsTitle), findsNothing);
      // The front door is still there: the directory is public.
      expect(find.byKey(const Key('home-enps-header')), findsOneWidget);
    });

    testWidgets('confirmed: Home is the Home it always was (regression)', (
      WidgetTester tester,
    ) async {
      account.profile = confirmed;
      await pumpHome(tester);

      expect(find.byKey(const Key('home-confirm-email')), findsNothing);
      expect(source.fetches, greaterThan(0));
      // Client home redesign: QChat is the bottom bar's tab, not a Home entry.
      expect(find.byKey(const Key('home-messages')), findsNothing);
    });

    testWidgets('the card opens the code step, which requests a code', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester);

      await tester.tap(find.byKey(const Key('home-confirm-email-action')));
      await tester.pumpAndSettle();

      expect(find.text('Verify your email.'), findsOneWidget);
      expect(find.text('juan@example.ph'), findsOneWidget);
      expect(verifier.requestCalls, 1);
      // Inside the app there is no sign-up form to go back to, and nothing to defer.
      expect(find.text('Change email'), findsNothing);
      expect(find.text('Verify later'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('Start a request goes to the code step before identity '
        'verification, then carries on', (WidgetTester tester) async {
      await pumpHome(tester);

      final Finder start = find.byKey(const Key('test-plus'));
      await tester.tap(start);
      await tester.pumpAndSettle();

      expect(find.text('Verify your email.'), findsOneWidget);
      expect(find.byType(VerificationRequiredSheet), findsNothing);
      expect(find.text('identity-screen'), findsNothing);

      await tester.enterText(find.byType(EditableText), '123456');
      await tester.pumpAndSettle();

      // Confirmed: back on Home, now the full one, and the request the user started
      // continues into the identity explanation it always led to.
      expect(find.byKey(const Key('home-confirm-email')), findsNothing);
      expect(find.byType(VerificationRequiredSheet), findsOneWidget);
      expect(source.fetches, greaterThan(0));
      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('backing out of the code step does not start the request', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester);

      final Finder start = find.byKey(const Key('test-plus'));
      await tester.tap(start);
      await tester.pumpAndSettle();
      await tester.tap(find.byType(QBackControl).first);
      await tester.pumpAndSettle();

      expect(find.byType(VerificationRequiredSheet), findsNothing);
      expect(find.byKey(const Key('home-confirm-email')), findsOneWidget);
    });

    testWidgets('scanning a notary\'s QR (the directory door) still works', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester);

      final Finder scan = find.byKey(const Key('home-scan-action'));
      await tester.ensureVisible(scan);
      await tester.tap(scan);
      await tester.pumpAndSettle();

      expect(find.text('scan-screen'), findsOneWidget);
    });
  });

  group('PAL111-T08 — Documents and Messages', () {
    Widget gate(
      UserProfile profile, {
      required Widget child,
      VoidCallback? onBack,
    }) {
      final GoRouter router = GoRouter(
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            builder: (_, _) => Scaffold(
              body: EmailConfirmationGate(onBack: onBack, child: child),
            ),
          ),
          GoRoute(
            path: AppRoutes.confirmEmail,
            builder: (_, _) => const Scaffold(body: Text('code-step')),
          ),
        ],
      );
      addTearDown(router.dispose);
      return ProviderScope(
        overrides: [
          currentProfileProvider.overrideWith((Ref ref) async => profile),
        ],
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
      );
    }

    testWidgets('unconfirmed: the screen is not built, and one tap opens the '
        'code step', (WidgetTester tester) async {
      int built = 0;
      await tester.pumpWidget(
        gate(
          unconfirmed,
          child: Builder(
            builder: (_) {
              built++;
              return const Text('documents-list');
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(built, 0, reason: 'the screen that would ask is never built');
      expect(find.text('documents-list'), findsNothing);
      expect(find.text(l10n.gateEmailTitle), findsOneWidget);

      await tester.tap(find.byKey(const Key('email-gate-confirm')));
      await tester.pumpAndSettle();
      expect(find.text('code-step'), findsOneWidget);
    });

    testWidgets('confirmed: the screen, untouched', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        gate(confirmed, child: const Text('documents-list')),
      );
      await tester.pumpAndSettle();

      expect(find.text('documents-list'), findsOneWidget);
      expect(find.text(l10n.gateEmailTitle), findsNothing);
    });

    testWidgets('a pushed route gets a Back control', (
      WidgetTester tester,
    ) async {
      int back = 0;
      await tester.pumpWidget(
        gate(
          unconfirmed,
          onBack: () => back++,
          child: const Text('messages-list'),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byType(QBackControl));
      expect(back, 1);
    });
  });

  group('PAL111-T09 — the Profile email row', () {
    Widget profile(UserProfile p, VoidCallback? onConfirm) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: AnalyticsService.disabled(),
        child: Scaffold(
          body: ProfileScreen(
            profile: p,
            onVerifyIdentity: () {},
            onBack: () {},
            onConfirmEmail: onConfirm,
          ),
        ),
      ),
    );

    testWidgets('not confirmed: says so, and opens the code step', (
      WidgetTester tester,
    ) async {
      int opened = 0;
      await tester.pumpWidget(profile(unconfirmed, () => opened++));
      await tester.pumpAndSettle();

      expect(find.text(l10n.proEmailUnconfirmed), findsOneWidget);
      final Finder action = find.byKey(const Key('profile-confirm-email'));
      await tester.ensureVisible(action);
      await tester.tap(action);
      expect(opened, 1);
    });

    testWidgets('confirmed: "Confirmed", and nothing to press', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(profile(confirmed, () {}));
      await tester.pumpAndSettle();

      expect(find.text(l10n.proEmailConfirmed), findsOneWidget);
      expect(find.byKey(const Key('profile-confirm-email')), findsNothing);
    });
  });
}

/// What the server holds for the account, so a code that is accepted changes what the
/// next profile read says.
class _Account {
  _Account(this.profile);

  UserProfile profile;
}

class _Verifier implements EmailVerifier {
  _Verifier({required this.onAccept});

  final void Function() onAccept;

  /// No live code at first, which is what a phone sign-up leaves behind.
  DateTime? expiresAt;
  int requestCalls = 0;
  final List<String> submitted = <String>[];

  @override
  Future<EmailVerificationStatus> status() async =>
      EmailVerificationStatus(isVerified: false, expiresAt: expiresAt);

  @override
  Future<EmailVerificationStatus> requestCode() async {
    requestCalls++;
    expiresAt = DateTime.now().add(const Duration(minutes: 5));
    return EmailVerificationStatus(isVerified: false, expiresAt: expiresAt);
  }

  @override
  Future<bool> submitCode(String code) async {
    submitted.add(code);
    if (code != '123456') return false;
    onAccept();
    return true;
  }
}

class _FixedIntent extends OnboardingIntentController {
  _FixedIntent(this._intent);

  final OnboardingIntent _intent;

  @override
  OnboardingIntent? build() => _intent;
}

class _CountingChat extends FakeQChat {
  _CountingChat({super.conversations});

  int conversationCalls = 0;

  @override
  Future<List<DmConversation>> conversations() async {
    conversationCalls++;
    return super.conversations();
  }
}

class _CountingSource implements DocumentSource {
  int fetches = 0;

  @override
  Future<DocumentList> fetch() async {
    fetches++;
    return const DocumentList(documents: <DocumentSummary>[]);
  }
}

/// The bottom bar's + (`QAppShell`), which is how a request starts since the client home
/// redesign took the hero card off Home.
class _PlusButton extends ConsumerWidget {
  const _PlusButton();

  @override
  Widget build(BuildContext context, WidgetRef ref) => FloatingActionButton(
    key: const Key('test-plus'),
    onPressed: () => startRequest(
      context,
      ref,
      isVerified:
          ref.read(currentProfileProvider).value?.identityStatus.isVerified ??
          false,
    ),
    child: const Icon(Icons.add),
  );
}

class _EmptyDirectory implements ClientDirectory {
  const _EmptyDirectory();

  @override
  Future<List<NotaryOption>> list(AppointmentPurpose purpose) async =>
      const <NotaryOption>[];

  @override
  Future<LawyerOpenSlots> openSlots(
    String enpId,
    AppointmentPurpose purpose,
  ) async => const LawyerOpenSlots(slots: <DateTime>[]);
}
