import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SF-27, SF-28, FR-SUP-01..03, FR-SUP-06, NFR-OFF-04 — the persistent affordance.
void main() {
  late List<Uri> dialled;
  late List<SupportContext> chats;

  setUp(() {
    dialled = <Uri>[];
    chats = <SupportContext>[];
  });

  /// The app as `main.dart` really mounts it.
  ///
  /// `ProviderScope` sits **above** `MaterialApp`, not inside it, and that placement is
  /// load-bearing rather than stylistic: the support sheet is pushed with
  /// `showGeneralDialog`, so its route is mounted by the navigator and would sit outside a
  /// scope placed lower down. Testing it any other way would prove a tree the app does not
  /// have — which is how this was found.
  Future<void> pumpApp(
    WidgetTester tester, {
    SupportContact? contact,
    bool isOffline = false,
    Widget? screen,
  }) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          if (contact != null)
            supportContactProvider.overrideWithValue(contact),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => SupportScope(
            isOffline: isOffline,
            dialler: (Uri uri) async {
              dialled.add(uri);
              return true;
            },
            onOpenChat: (SupportContext context) async => chats.add(context),
            child: child ?? const SizedBox.shrink(),
          ),
          home: Scaffold(body: screen ?? const _PlainScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  group('SF-27 / SF-28 — present, sized, and never hidden', () {
    testWidgets('it renders on an ordinary screen', (
      WidgetTester tester,
    ) async {
      await pumpApp(tester);

      // VD-29: the floating pill is removed from every page.
      expect(find.bySemanticsLabel('Get help'), findsNothing);
    });

    testWidgets('it meets the SF-10 target floor and is labelled', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpApp(tester);

      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
      // FR-SUP-06: reachable by screen reader, in the focus order.
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

      handle.dispose();
    });

    testWidgets('scrolling the page does not take it away', (
      WidgetTester tester,
    ) async {
      // SF-28: "MUST NOT be hidden behind a menu, gesture or scroll". The affordance is
      // outside the scrollable, so scrolling to the bottom of a long screen leaves it
      // exactly where it was.
      await pumpApp(tester, screen: const _LongScrollingScreen());

      // VD-29: the floating pill is removed from every page.
      await tester.drag(find.byType(ListView), const Offset(0, -600));
      await tester.pump();

      expect(find.text('Get help'), findsNothing);
    });

    testWidgets('it survives a modal — FR-SUP-01 names this case', (
      WidgetTester tester,
    ) async {
      // "including modal and full-screen states such as camera capture and the video
      // session". The scope wraps the Navigator, so a route pushed on top does not cover
      // it. A wrapper inside a screen would fail exactly here.
      await pumpApp(tester, screen: const _ScreenWithDialog());

      await tester.tap(find.text('Open dialog'));
      await tester.pumpAndSettle();

      expect(find.text('A modal is open'), findsOneWidget);
      // VD-29: the floating pill is removed from every page.
      expect(find.bySemanticsLabel('Get help'), findsNothing);
    });
  });

  group('the sheet — Annex A screen 11 treatment', () {
    testWidgets('one tap opens chat and call', (WidgetTester tester) async {
      await pumpApp(tester);

      SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
      await tester.pumpAndSettle();
      await tester.pumpAndSettle();

      expect(find.text('Need help?'), findsOneWidget);
      expect(find.text("We're here for you!"), findsOneWidget);
      expect(find.text('Chat with us'), findsOneWidget);
      expect(find.text('Call us'), findsOneWidget);
    });

    testWidgets('chat opens with the context attached (FR-SUP-03)', (
      WidgetTester tester,
    ) async {
      await pumpApp(tester);

      SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
      await tester.pumpAndSettle();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Chat with us'));
      await tester.pumpAndSettle();

      // The user is not asked where they are — the payload already says.
      expect(chats, hasLength(1));
      expect(chats.single.toPayload().containsKey('route'), isTrue);
    });
  });

  group('FR-SUP-02 — Call, in both states of open item #9', () {
    testWidgets('unconfigured: it explains, and chat remains (SF-26)', (
      WidgetTester tester,
    ) async {
      await pumpApp(
        tester,
        contact: const SupportContact(hotline: '', hours: ''),
      );

      SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
      await tester.pumpAndSettle();
      await tester.pumpAndSettle();

      // The card stays — a channel that vanishes leaves the user wondering whether they
      // missed it — and says plainly why, in the app's own language, with no raw state.
      expect(find.text('Call us'), findsOneWidget);
      expect(
        find.textContaining("isn't set up in this version yet"),
        findsOneWidget,
      );
      // The forward path: chat is still one tap away, so this is not a dead end.
      expect(find.text('Chat with us'), findsOneWidget);
      expect(dialled, isEmpty);
    });

    testWidgets('configured: tapping Call produces the tel: intent', (
      WidgetTester tester,
    ) async {
      await pumpApp(
        tester,
        contact: const SupportContact(
          hotline: '(02) 8888 1234',
          hours: 'Mon - Fri, 8AM - 5PM',
        ),
      );

      SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
      await tester.pumpAndSettle();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Call us'));
      await tester.pumpAndSettle();

      expect(dialled, <Uri>[Uri(scheme: 'tel', path: '0288881234')]);
    });

    testWidgets('configured: the hours are shown beside the number', (
      WidgetTester tester,
    ) async {
      await pumpApp(
        tester,
        contact: const SupportContact(
          hotline: '(02) 8888 1234',
          hours: 'Mon - Fri, 8AM - 5PM',
        ),
      );

      SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
      await tester.pumpAndSettle();
      await tester.pumpAndSettle();

      expect(find.textContaining('(02) 8888 1234'), findsOneWidget);
      expect(find.textContaining('Mon - Fri, 8AM - 5PM'), findsOneWidget);
    });
  });

  group('NFR-OFF-04 — offline, the phone still works', () {
    testWidgets('the number is shown and still dialable', (
      WidgetTester tester,
    ) async {
      // `tel:` needs no network, which is why the number is compiled in rather than
      // fetched. Offline changes what is said, never whether the call can be placed.
      await pumpApp(
        tester,
        isOffline: true,
        contact: const SupportContact(
          hotline: '(02) 8888 1234',
          hours: 'Mon - Fri, 8AM - 5PM',
        ),
      );

      SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
      await tester.pumpAndSettle();
      await tester.pumpAndSettle();

      expect(find.textContaining('still call us'), findsOneWidget);
      expect(find.textContaining('(02) 8888 1234'), findsOneWidget);

      await tester.tap(find.text('Call us'));
      await tester.pumpAndSettle();

      expect(dialled, hasLength(1));
    });
  });

  group('SF-29 — proactive help after the same step fails twice', () {
    testWidgets('it appears without being looked for, and can be dismissed', (
      WidgetTester tester,
    ) async {
      late WidgetRef capturedRef;
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            builder: (BuildContext context, Widget? child) => Consumer(
              builder: (BuildContext context, WidgetRef ref, Widget? _) {
                capturedRef = ref;
                return SupportScope(
                  dialler: (Uri uri) async => true,
                  onOpenChat: (SupportContext c) async {},
                  child: child ?? const SizedBox.shrink(),
                );
              },
            ),
            home: const Scaffold(body: _PlainScreen()),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Having trouble'), findsNothing);

      final SupportContextController controller = capturedRef.read(
        supportContextControllerProvider.notifier,
      );
      controller.recordFailure('id-capture');
      await tester.pump();
      expect(
        find.textContaining('Having trouble'),
        findsNothing,
        reason: 'one failure is not a pattern',
      );

      controller.recordFailure('id-capture');
      await tester.pumpAndSettle();
      expect(find.textContaining('Having trouble'), findsOneWidget);
      // **One way to help, not two stacked** (MQA-8, 2026-10-23). The pill was lifted by a
      // fixed guess at the banner's height and landed on the banner's own Get help button
      // (Android, sign-in offline). The banner is a help control, so the pill steps aside.
      expect(
        find.text('Get help'),
        findsOneWidget,
        reason: "the banner's own Get help button",
      );

      // Dismissible: proactive help that cannot be waved away becomes an obstacle.
      await tester.tap(find.textContaining('keep trying'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Having trouble'), findsNothing);
      // VD-29: no floating pill returns after the banner is dismissed.
      expect(find.text('Get help'), findsNothing);
    });
  });

  group('the sheet survives every scale', () {
    testWidgets('through the FND-2 harness', (WidgetTester tester) async {
      // The sheet is the text-bearing surface, so it is what the harness measures. The
      // floating button is a fixed-size control already covered by the SF-10 and SF-30
      // guidelines above.
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-4/support-sheet',
        builder: (BuildContext context) => ProviderScope(
          child: SupportSheet(
            isOffline: false,
            onDismiss: () {},
            onOpenChat: (SupportContext c) async {},
            onDial: (Uri uri) async => true,
          ),
        ),
      );
    });
  });
}

class _PlainScreen extends StatelessWidget {
  const _PlainScreen();

  @override
  Widget build(BuildContext context) =>
      const Center(child: Text('An ordinary screen'));
}

class _LongScrollingScreen extends StatelessWidget {
  const _LongScrollingScreen();

  @override
  Widget build(BuildContext context) =>
      ListView(children: <Widget>[for (int i = 0; i < 40; i++) Text('Row $i')]);
}

class _ScreenWithDialog extends StatelessWidget {
  const _ScreenWithDialog();

  @override
  Widget build(BuildContext context) => Center(
    child: QButton.primary(
      label: 'Open dialog',
      onPressed: () => showDialog<void>(
        context: context,
        builder: (BuildContext context) =>
            const AlertDialog(content: Text('A modal is open')),
      ),
    ),
  );
}
