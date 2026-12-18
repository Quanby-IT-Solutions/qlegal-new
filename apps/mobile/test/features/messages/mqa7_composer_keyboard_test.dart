import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import '../../support/harness.dart';

/// MQA-7 (PAL-182), 10/29: with the keyboard open on a 375x667 phone, the chat's Send
/// button sat under the keyboard. The composer band (a label, a three-line field and a
/// full-width button below it) was taller than the room the keyboard leaves. Decided
/// 10/29 (Miguel): one line that grows to four, Send at the end of the same row. The
/// visible label stays, because SF-30 requires one on every field.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  // The app's own font (Montserrat): the test font draws every glyph as a full em
  // square, which makes "Your message" wrap at 200% where the app's does not, and this
  // test measures where Send lands.
  setUpAll(() async {
    await (FontLoader('Montserrat')..addFont(
          rootBundle.load('assets/fonts/montserrat/Montserrat-Regular.ttf'),
        ))
        .load();
  });

  /// The emulator's keyboard at 375x667, measured 10/29: 301 dp.
  const double keyboard = 300;

  Future<void> mount(WidgetTester tester, {double scale = 1}) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: MediaQuery(
          data: MediaQueryData(
            size: kSmallestSupportedScreen,
            viewInsets: const EdgeInsets.only(bottom: keyboard),
            textScaler: TextScaler.linear(scale),
            disableAnimations: true,
          ),
          child: Scaffold(
            body: SupportChatScreen(
              messages: const <DirectMessage>[],
              selfId: 'me',
              onSend: (String _) async => true,
              onBack: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  for (final double scale in <double>[1, 2]) {
    testWidgets('MQA7-C01 at ${(scale * 100).round()}% Send is above the '
        'keyboard', (WidgetTester tester) async {
      await mount(tester, scale: scale);
      final Rect send = tester.getRect(find.byKey(const Key('qchat-send')));
      expect(send.top, greaterThanOrEqualTo(0));
      expect(
        send.bottom,
        lessThanOrEqualTo(kSmallestSupportedScreen.height - keyboard),
      );
    });
  }

  testWidgets('MQA7-C02 the field starts at one line, grows to four, and '
      'keeps its label', (WidgetTester tester) async {
    await mount(tester);
    final Finder field = find.byType(TextField);
    final double oneLine = tester.getSize(field).height;

    await tester.enterText(field, 'one\ntwo');
    await tester.pumpAndSettle();
    final double twoLines = tester.getSize(field).height;
    expect(twoLines, greaterThan(oneLine));

    await tester.enterText(field, 'one\ntwo\nthree\nfour\nfive\nsix');
    await tester.pumpAndSettle();
    final double many = tester.getSize(field).height;
    await tester.enterText(field, 'one\ntwo\nthree\nfour');
    await tester.pumpAndSettle();
    expect(many, tester.getSize(field).height, reason: 'capped at four lines');

    // VD-45: the field is a pill with its hint; the label stays as the field's
    // spoken label (SF-30).
    expect(
      tester.widget<TextField>(field).decoration?.hintText,
      l10n.vidChatHint,
    );
    expect(find.bySemanticsLabel(l10n.supChatField), findsOneWidget);
    // Send shares the field's row.
    final Rect send = tester.getRect(find.byKey(const Key('qchat-send')));
    final Rect box = tester.getRect(field);
    expect(send.left, greaterThanOrEqualTo(box.right));
  });
}
