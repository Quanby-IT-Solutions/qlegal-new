import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/enp_client_invite.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/enp_client_invite_route.dart';
import 'package:mobile/features/request/presentation/screens/enp_client_invite_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/session_mode_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// Client home redesign (Vencent): the ENP invite QR's page is one profile card with an
/// "Upload +" pill, Upload opens the session mode sheet directly (no "Add document"
/// stepper), and closing that sheet asks "Cancel this upload?" first.
void main() {
  const ResolvedEnpClientInvite withPhoto = ResolvedEnpClientInvite(
    outcome: EnpClientInviteOutcome.ready,
    enpId: 'enp-1',
    enpDisplayName: 'Atty. Maria Santos',
    photoUrl: 'https://cdn.example.ph/enp-1.jpg',
  );
  const ResolvedEnpClientInvite noPhoto = ResolvedEnpClientInvite(
    outcome: EnpClientInviteOutcome.ready,
    enpId: 'enp-1',
    enpDisplayName: 'Atty. Maria Santos',
  );

  Widget app(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  Widget screen(
    ResolvedEnpClientInvite invite, {
    void Function(ResolvedEnpClientInvite)? onUpload,
  }) => EnpClientInviteScreen(
    invite: invite,
    onContinue: onUpload ?? (ResolvedEnpClientInvite _) {},
    onFindNotary: () {},
    onRetry: () {},
  );

  group('the invite card', () {
    testWidgets('a photo fills the inset 4:3 tile', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app(screen(withPhoto)));
      await tester.pump();

      expect(find.text('Invite from a notary'), findsOneWidget);
      expect(find.byKey(const Key('enp-invite-eyebrow')), findsOneWidget);
      final Image image = tester.widget<Image>(
        find.byKey(const Key('directory-photo-image')),
      );
      expect((image.image as NetworkImage).url, withPhoto.photoUrl);
      expect(image.fit, BoxFit.cover);
      expect(image.filterQuality, FilterQuality.medium);
      final Size tile = tester.getSize(
        find.byKey(const Key('enp-invite-photo')),
      );
      final Size card = tester.getSize(
        find.byKey(const Key('enp-invite-state')),
      );
      expect(tile.width, card.width - 16);
      expect(tile.width / tile.height, closeTo(4 / 3, 0.01));
    });

    testWidgets('no photo: the blue placeholder, never initials', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app(screen(noPhoto)));
      await tester.pump();

      expect(
        find.byKey(const Key('directory-photo-placeholder')),
        findsOneWidget,
      );
      expect(find.byKey(const Key('directory-photo-image')), findsNothing);
      expect(find.text('AS'), findsNothing);
    });

    testWidgets(
      'name, ENP pill, title and Upload; no heading, Continue or Find',
      (WidgetTester tester) async {
        final List<ResolvedEnpClientInvite> uploads =
            <ResolvedEnpClientInvite>[];
        await tester.pumpWidget(app(screen(noPhoto, onUpload: uploads.add)));
        await tester.pump();

        expect(find.text('Atty. Maria Santos'), findsOneWidget);
        expect(find.byKey(const Key('directory-role-enp')), findsOneWidget);
        expect(find.text('Electronic Notary Public'), findsOneWidget);
        expect(find.text('Send your documents to this notary'), findsNothing);
        expect(find.byKey(const Key('enp-invite-continue')), findsNothing);
        expect(find.byKey(const Key('enp-invite-find-notary')), findsNothing);
        expect(find.text('Upload'), findsOneWidget);

        await tester.ensureVisible(find.byKey(const Key('enp-invite-upload')));
        await tester.pump();
        await tester.tap(find.byKey(const Key('enp-invite-upload')));
        await tester.pump();
        expect(uploads.single.enpId, 'enp-1');
      },
    );

    testWidgets('the location row shows only when the invite has one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app(screen(noPhoto)));
      await tester.pump();
      expect(find.byKey(const Key('enp-invite-location')), findsNothing);
      expect(find.byKey(const Key('enp-invite-location-pin')), findsNothing);

      await tester.pumpWidget(
        app(
          screen(
            const ResolvedEnpClientInvite(
              outcome: EnpClientInviteOutcome.ready,
              enpId: 'enp-1',
              enpDisplayName: 'Atty. Maria Santos',
              location: 'Quezon City',
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.text('Quezon City'), findsOneWidget);
      expect(find.byKey(const Key('enp-invite-location-pin')), findsOneWidget);
    });

    test('the contract has no location, so a parsed invite carries none', () {
      final ResolvedEnpClientInvite parsed =
          ResolvedEnpClientInvite.fromJson(<String, Object?>{
            'token': 'abcdefgh',
            'enpId': 'enp-1',
            'enpDisplayName': 'Atty. Maria Santos',
            'photoUrl': null,
          });
      expect(parsed.isReady, isTrue);
      expect(parsed.location, isNull);
    });
  });

  group('the session mode sheet with a chosen ENP', () {
    Future<List<SessionMode?>> openSheet(WidgetTester tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final List<SessionMode?> answers = <SessionMode?>[];
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
          ],
          child: app(
            Builder(
              builder: (BuildContext context) => TextButton(
                onPressed: () async => answers.add(
                  await showSessionModeSheet(
                    context,
                    enp: const SessionModeEnp(name: 'Atty. Maria Santos'),
                  ),
                ),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      return answers;
    }

    Finder cancelSheet() => find.byType(CupertinoActionSheet);

    testWidgets('shows who the client is booking with', (
      WidgetTester tester,
    ) async {
      await openSheet(tester);
      final Finder header = find.byKey(const Key('session-mode-enp-header'));
      expect(header, findsOneWidget);
      expect(
        find.descendant(of: header, matching: find.text('Booking with')),
        findsOneWidget,
      );
      expect(
        find.descendant(of: header, matching: find.text('Atty. Maria Santos')),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: header,
          matching: find.byKey(const Key('directory-role-enp')),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: header,
          matching: find.byKey(const Key('directory-photo-placeholder')),
        ),
        findsOneWidget,
      );
      // The existing options are all still there.
      for (final SessionMode mode in SessionMode.principalSelectable) {
        expect(
          find.byKey(Key('session-mode-card-${mode.name}')),
          findsOneWidget,
        );
      }
    });

    testWidgets('an outside tap asks first; Keep going returns to the sheet', (
      WidgetTester tester,
    ) async {
      final List<SessionMode?> answers = await openSheet(tester);
      await tester.tapAt(const Offset(195, 40));
      await tester.pumpAndSettle();

      expect(cancelSheet(), findsOneWidget);
      expect(find.text('Cancel this upload?'), findsOneWidget);
      expect(
        find.text(
          "Atty. Maria Santos will be removed. You'll need to scan their QR code "
          'again to send them documents.',
        ),
        findsOneWidget,
      );
      final CupertinoActionSheet sheet = tester.widget(cancelSheet());
      expect(sheet.cancelButton, isNull);
      final CupertinoActionSheetAction keep = tester.widget(
        find.byKey(const Key('session-mode-keep-going')),
      );
      final CupertinoActionSheetAction cancel = tester.widget(
        find.byKey(const Key('session-mode-cancel-upload')),
      );
      expect(keep.isDefaultAction, isTrue);
      expect(cancel.isDestructiveAction, isTrue);

      await tester.tap(find.text('Keep going'));
      await tester.pumpAndSettle();
      expect(cancelSheet(), findsNothing);
      expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
      expect(answers, isEmpty);
    });

    testWidgets('an outside tap, then Cancel upload, closes with no mode', (
      WidgetTester tester,
    ) async {
      final List<SessionMode?> answers = await openSheet(tester);
      await tester.tapAt(const Offset(195, 40));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel upload'));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('session-mode-sheet')), findsNothing);
      expect(answers, <SessionMode?>[null]);
    });

    testWidgets('system Back asks first', (WidgetTester tester) async {
      final List<SessionMode?> answers = await openSheet(tester);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();

      expect(cancelSheet(), findsOneWidget);
      expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
      await tester.tap(find.text('Cancel upload'));
      await tester.pumpAndSettle();
      expect(answers, <SessionMode?>[null]);
    });

    testWidgets('a swipe down asks first, and the sheet stays', (
      WidgetTester tester,
    ) async {
      final List<SessionMode?> answers = await openSheet(tester);
      await tester.fling(
        find.byKey(const Key('session-mode-enp-header')),
        const Offset(0, 300),
        1500,
      );
      await tester.pumpAndSettle();

      expect(cancelSheet(), findsOneWidget);
      await tester.tap(find.text('Keep going'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
      expect(answers, isEmpty);
    });

    testWidgets(
      'without an ENP the sheet is unchanged: no header, closes quietly',
      (WidgetTester tester) async {
        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        final List<SessionMode?> answers = <SessionMode?>[];
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              draftSecureStorageProvider.overrideWithValue(
                InMemorySecureStore(),
              ),
            ],
            child: app(
              Builder(
                builder: (BuildContext context) => TextButton(
                  onPressed: () async =>
                      answers.add(await showSessionModeSheet(context)),
                  child: const Text('open'),
                ),
              ),
            ),
          ),
        );
        await tester.tap(find.text('open'));
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('session-mode-enp-header')), findsNothing);

        await tester.tapAt(const Offset(195, 40));
        await tester.pumpAndSettle();
        expect(cancelSheet(), findsNothing);
        expect(answers, <SessionMode?>[null]);
      },
    );
  });

  group('Upload, wired', () {
    UserProfile verified() => UserProfile.fromJson(<String, Object?>{
      'id': 'u1',
      'name': 'Juan Dela Cruz',
      'email': 'juan@example.ph',
      'role': 'client',
      'identityStatus': 'verified',
      'emailVerified': true,
      'phone': '+639171234567',
    })!;

    late ProviderContainer container;

    Future<GoRouter> pumpRoute(WidgetTester tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final GoRouter router = GoRouter(
        initialLocation: '/join/enp/abcdefgh',
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            builder: (_, _) => const Scaffold(body: Text('home')),
          ),
          GoRoute(
            path: '/request',
            builder: (_, _) => const Scaffold(body: Text('stepper')),
          ),
          GoRoute(
            path: '/join/enp/:token',
            builder: (BuildContext context, GoRouterState state) => Scaffold(
              body: EnpClientInviteRoute(
                token: state.pathParameters['token'],
                onFindNotary: () => context.go('/request'),
                onDone: () => context.go('/'),
              ),
            ),
          ),
        ],
      );
      addTearDown(router.dispose);
      container = ProviderContainer(
        overrides: [
          draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
          currentProfileProvider.overrideWith((Ref ref) async => verified()),
          resolvedEnpClientInviteProvider(
            'abcdefgh',
          ).overrideWith((Ref ref) async => withPhoto),
        ],
      );
      addTearDown(container.dispose);
      await container.read(currentProfileProvider.future);
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();
      return router;
    }

    String at(GoRouter r) => r.routerDelegate.currentConfiguration.uri.path;

    testWidgets('skips the stepper and carries the ENP into the upload', (
      WidgetTester tester,
    ) async {
      final GoRouter router = await pumpRoute(tester);
      await tester.tap(find.byKey(const Key('enp-invite-upload')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('session-mode-sheet')), findsOneWidget);
      expect(find.byKey(const Key('session-mode-enp-name')), findsOneWidget);

      await tester.tap(
        find.byKey(
          Key(
            'session-mode-card-${SessionMode.principalSelectable.first.name}',
          ),
        ),
      );
      await tester.pump();
      await tester.tap(find.byKey(const Key('session-mode-continue')));
      await tester.pumpAndSettle();

      expect(at(router), '/');
      expect(find.text('stepper'), findsNothing);
      final RequestDraft draft = container
          .read(requestDraftControllerProvider)
          .requireValue;
      expect(draft.notaryId, 'enp-1');
      expect(draft.notaryName, 'Atty. Maria Santos');
      expect(draft.mode, SessionMode.principalSelectable.first);
      expect(container.read(serviceSheetDocumentsPhaseProvider), isTrue);
      expect(container.read(serviceSheetModeDoneProvider), isTrue);
      expect(container.read(serviceSelectSheetVisibilityProvider), isTrue);
    });

    testWidgets('Cancel upload takes the ENP off and goes back', (
      WidgetTester tester,
    ) async {
      final GoRouter router = await pumpRoute(tester);
      await tester.tap(find.byKey(const Key('enp-invite-upload')));
      await tester.pumpAndSettle();
      expect(
        container.read(requestDraftControllerProvider).requireValue.notaryId,
        'enp-1',
      );

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel upload'));
      await tester.pumpAndSettle();

      expect(at(router), '/');
      final RequestDraft draft = container
          .read(requestDraftControllerProvider)
          .requireValue;
      expect(draft.notaryId, isNull);
      expect(draft.notaryName, isNull);
      expect(container.read(serviceSheetDocumentsPhaseProvider), isFalse);
      expect(container.read(serviceSelectSheetVisibilityProvider), isFalse);
    });
  });
}
