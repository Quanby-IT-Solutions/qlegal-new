import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/others/presentation/screens/others_route.dart';

/// VD-26 — the Others tab: account card, grouped menu, separators inset to the label.
void main() {
  Future<void> pump(WidgetTester tester, {bool verified = true}) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: OthersScreen(
          name: 'Gener Vencent Delute',
          email: 'gener@example.test',
          isVerified: verified,
          textScale: AppTextScale.normal,
          locale: const Locale('en'),
          hapticEnabled: true,
          soundEnabled: false,
          onHapticChanged: (bool _) {},
          onSoundChanged: (bool _) {},
          onOpenProfile: () {},
          onAppearance: () {},
          onLanguage: null,
          onNotifications: () {},
          onDeleteAccount: () {},
          onHelp: () {},
          onContact: () {},
          onLegal: () {},
          onSignOut: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('sections and rows, in order', (WidgetTester tester) async {
    await pump(tester);
    final List<String> expected = <String>[
      'Others',
      'Gener Vencent Delute',
      'APPEARANCE',
      'Text size',
      'Appearance',
      'Language',
      'SOUNDS AND VIBRATION',
      'Vibration',
      'Sounds',
      'NOTIFICATIONS AND PRIVACY',
      'Notifications',
      'MFA',
      'Delete my account',
      'ABOUT US',
      'Terms and Privacy Notice',
      'Contact us',
      'Help me',
      'Sign out',
    ];
    final List<double> tops = <double>[
      for (final String label in expected)
        tester.getTopLeft(find.text(label).first).dy,
    ];
    for (int i = 1; i < tops.length; i++) {
      expect(
        tops[i],
        greaterThan(tops[i - 1]),
        reason: '${expected[i]} comes after ${expected[i - 1]}',
      );
    }
    expect(find.text('Normal'), findsOneWidget);
    expect(find.text('Light'), findsOneWidget);
    expect(find.text('English'), findsOneWidget);
    expect(find.byType(Switch), findsNWidgets(2));
  });

  testWidgets('the Verified chip shows only when verified', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    expect(find.byKey(const Key('others-verified-chip')), findsOneWidget);
    await pump(tester, verified: false);
    expect(find.byKey(const Key('others-verified-chip')), findsNothing);
  });

  testWidgets('each row has a separator starting where its label starts', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    final Finder dividers = find.byKey(const Key('others-divider'));
    expect(dividers, findsNWidgets(7));
    for (final String label in <String>[
      'Text size',
      'Vibration',
      'MFA',
      'Contact us',
      'Help me',
      'Sign out',
    ]) {
      final double labelLeft = tester.getTopLeft(find.text(label)).dx;
      final Iterable<double> lefts = tester
          .widgetList(dividers)
          .map((Widget w) => tester.getTopLeft(find.byWidget(w)).dx);
      expect(
        lefts.any((double dx) => (dx - labelLeft).abs() < 0.5),
        isTrue,
        reason: label,
      );
      expect(labelLeft, greaterThan(tester.getTopLeft(find.text('Others')).dx));
    }
  });

  testWidgets('each section is its own rounded card, header outside it', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    final Finder cards = find.byKey(const Key('others-card'));
    // Appearance, Sounds, Notifications, About, and Help me / Sign out.
    expect(cards, findsNWidgets(5));
    final List<Rect> rects = <Rect>[
      for (int i = 0; i < 5; i++) tester.getRect(cards.at(i)),
    ];
    final List<List<String>> rows = <List<String>>[
      <String>['Text size', 'Appearance', 'Language'],
      <String>['Vibration', 'Sounds'],
      <String>['Notifications', 'MFA', 'Delete my account'],
      <String>['Terms and Privacy Notice', 'Contact us'],
      <String>['Help me', 'Sign out'],
    ];
    for (int i = 0; i < 5; i++) {
      final Container card = tester.widget<Container>(cards.at(i));
      final BoxDecoration deco = card.decoration! as BoxDecoration;
      expect(deco.color, const Color(0xFFFFFFFF));
      expect(deco.borderRadius, BorderRadius.circular(16));
      for (final String label in rows[i]) {
        final Rect r = tester.getRect(find.text(label));
        expect(r.top, greaterThanOrEqualTo(rects[i].top), reason: label);
        expect(r.bottom, lessThanOrEqualTo(rects[i].bottom), reason: label);
        // Inner horizontal padding: the label starts inside the card.
        expect(r.left, greaterThan(rects[i].left), reason: label);
      }
      // The card keeps the page gutter on the right.
      expect(rects[i].right, lessThanOrEqualTo(400 - 16));
      expect(rects[i].left, greaterThanOrEqualTo(16));
    }
    // Headers sit above their card, outside it.
    final List<String> headers = <String>[
      'APPEARANCE',
      'SOUNDS AND VIBRATION',
      'NOTIFICATIONS AND PRIVACY',
      'ABOUT US',
    ];
    for (int i = 0; i < headers.length; i++) {
      final Rect h = tester.getRect(find.text(headers[i]));
      expect(h.bottom, lessThanOrEqualTo(rects[i].top), reason: headers[i]);
      expect(
        find.descendant(of: cards.at(i), matching: find.text(headers[i])),
        findsNothing,
      );
    }
    // Gap from a card's end to the next header, and to the last card: 16.
    for (int i = 1; i < 4; i++) {
      final double gap =
          tester.getRect(find.text(headers[i])).top - rects[i - 1].bottom;
      expect(gap, closeTo(16, 0.01), reason: headers[i]);
    }
    expect(rects[4].top - rects[3].bottom, closeTo(16, 0.01));
    // The account card is not one of the section cards.
    expect(
      find.descendant(
        of: cards,
        matching: find.byKey(const Key('others-account-card')),
      ),
      findsNothing,
    );
  });

  testWidgets(
    'no divider after the last row of a card, and dividers end at the card edge',
    (WidgetTester tester) async {
      await pump(tester);
      final Finder cards = find.byKey(const Key('others-card'));
      final List<int> expected = <int>[2, 1, 2, 1, 1];
      for (int i = 0; i < 5; i++) {
        final Finder inCard = find.descendant(
          of: cards.at(i),
          matching: find.byKey(const Key('others-divider')),
        );
        expect(inCard, findsNWidgets(expected[i]), reason: 'card $i');
        final Rect card = tester.getRect(cards.at(i));
        for (int j = 0; j < expected[i]; j++) {
          final Rect d = tester.getRect(inCard.at(j));
          expect(d.right, closeTo(card.right - 1, 1.5), reason: 'card $i');
        }
      }
      // The divider under a row sits above the next row, never under the last row.
      for (final String last in <String>[
        'Language',
        'Sounds',
        'Delete my account',
        'Contact us',
        'Sign out',
      ]) {
        final Rect row = tester.getRect(find.text(last));
        final Iterable<Rect> below = tester
            .widgetList(find.byKey(const Key('others-divider')))
            .map((Widget w) => tester.getRect(find.byWidget(w)))
            .where((Rect d) => d.top >= row.bottom && d.top < row.bottom + 20);
        expect(below, isEmpty, reason: last);
      }
    },
  );

  group('Vencent follow-ups 2026-12-16: Others cards at 390', () {
    Future<void> pump390(WidgetTester tester) async {
      tester.view.physicalSize = const Size(390, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: OthersScreen(
            name: 'Gener Vencent Delute',
            email: 'gener@example.test',
            isVerified: true,
            textScale: AppTextScale.normal,
            locale: const Locale('en'),
            hapticEnabled: true,
            soundEnabled: false,
            onHapticChanged: (bool _) {},
            onSoundChanged: (bool _) {},
            onOpenProfile: () {},
            onAppearance: () {},
            onLanguage: null,
            onNotifications: () {},
            onDeleteAccount: () {},
            onHelp: () {},
            onContact: () {},
            onLegal: () {},
            onSignOut: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    List<Rect> cards(WidgetTester tester) => <Rect>[
      for (final Element e in find.byKey(const Key('others-card')).evaluate())
        tester.getRect(find.byElementPredicate((Element x) => x == e)),
    ];

    testWidgets('every card, the Account card included, has the same width', (
      WidgetTester tester,
    ) async {
      await pump390(tester);
      final Rect account = tester.getRect(
        find.byKey(const Key('others-account-card')),
      );
      final List<Rect> rest = cards(tester);
      expect(rest, isNotEmpty);
      for (final Rect r in rest) {
        expect(r.left, account.left);
        expect(r.right, account.right);
      }
      expect(account.left, 16);
      expect(account.right, 374);
    });

    testWidgets('cards are more compact: 12px inner padding', (
      WidgetTester tester,
    ) async {
      await pump390(tester);
      final Rect account = tester.getRect(
        find.byKey(const Key('others-account-card')),
      );
      final Rect avatar = tester.getRect(find.byType(CircleAvatar).first);
      expect(avatar.left - account.left, 12);
      final Rect appearance = tester.getRect(
        find.byKey(const Key('others-row-appearance')),
      );
      final Rect card = cards(tester).first;
      expect(appearance.left - card.left, closeTo(13, 0.01));
    });

    testWidgets("16px from a card's bottom to the next section title", (
      WidgetTester tester,
    ) async {
      await pump390(tester);
      final Rect account = tester.getRect(
        find.byKey(const Key('others-account-card')),
      );
      final Rect appearanceTitle = tester.getRect(find.text('APPEARANCE'));
      expect(appearanceTitle.top - account.bottom, closeTo(16, 0.01));
      final List<Rect> rest = cards(tester);
      final Rect sounds = tester.getRect(find.text('SOUNDS AND VIBRATION'));
      expect(sounds.top - rest.first.bottom, closeTo(16, 0.01));
    });
  });
}
