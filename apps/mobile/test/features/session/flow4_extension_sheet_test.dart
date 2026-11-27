import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_extension_card.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// FLOW-4 walk, 10/29 — the "Add 30 minutes" card was a title above two rows of controls.
///
/// On the emulator (375x667) the dock between the video and the call controls is about
/// 300 px, so only the card's title and first line showed and its three ways to pay needed
/// scrolling inside it. Miguel's call: the card rises as a sheet in place of the controls,
/// the video stays above it, and "Later" brings the controls back.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  Widget card(List<String> taps) => SessionExtensionCard(
    extension: const MeetingExtension(
      owed: true,
      amountPhp: 50,
      channel: ExtensionChannel.choose,
    ),
    isNotary: false,
    onPayOnline: () => taps.add('online'),
    onPayDirect: () => taps.add('direct'),
    onPayCash: () => taps.add('cash'),
  );

  Widget room({Widget? extension, double textScale = 1}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    builder: (BuildContext context, Widget? child) => MediaQuery(
      data: MediaQuery.of(
        context,
      ).copyWith(textScaler: TextScaler.linear(textScale)),
      child: child!,
    ),
    // The room's own SafeArea, as `NotarialSessionScreen` draws it.
    home: Scaffold(
      body: SafeArea(
        child: SessionLiveView(
          state: const NotarialSessionState(timeLeft: Duration.zero),
          notaryName: 'Atty. Maria Reyes',
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          hasCamera: true,
          hasMicrophone: true,
          canShareScreen: false,
          isShowingScreenShare: false,
          unreadMessages: 0,
          signingStatusIsError: false,
          extension: extension,
          video: const ColoredBox(
            key: Key('notary-video'),
            color: Color(0xFF00FF00),
          ),
        ),
      ),
    ),
  );

  Future<void> onSmallPhone(WidgetTester tester, Widget widget) async {
    tester.view.physicalSize = const Size(375, 667);
    tester.view.devicePixelRatio = 1;
    // As measured on the emulator 10/29: the status bar on top; at the bottom the
    // navigation bar plus the help pill's gutter, which the room's SafeArea leaves.
    // The first build passed without these and clipped "Pay cash" on the device.
    tester.view.padding = const FakeViewPadding(top: 24, bottom: 104);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(widget);
    await tester.pumpAndSettle();
  }

  final List<String> labels = <String>[
    l10n.vidExtPayOnline,
    l10n.vidExtPayDirect,
    l10n.vidExtPayCash,
  ];

  testWidgets('FLOW4-SH01 every way to pay shows at once, controls give way', (
    WidgetTester tester,
  ) async {
    final List<String> taps = <String>[];
    await onSmallPhone(tester, room(extension: card(taps)));
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('session-extension-sheet')), findsOneWidget);
    expect(find.byKey(const Key('session-controls')), findsNothing);
    for (final String label in labels) {
      final Rect r = tester.getRect(
        find
            .ancestor(of: find.text(label), matching: find.byType(QButton))
            .first,
      );
      final Rect sheet = tester.getRect(
        find.byKey(const Key('session-extension-sheet')),
      );
      // Whole, inside the sheet, with no scrolling (Miguel 10/29: a thin strip of
      // video so all three show).
      expect(r.bottom, lessThanOrEqualTo(sheet.bottom), reason: '$label $r');
      await tester.tap(find.text(label));
    }
    expect(taps, <String>['online', 'direct', 'cash']);
    final Rect later = tester.getRect(
      find.byKey(const Key('session-extension-later')),
    );
    expect(later.bottom, lessThanOrEqualTo(667 - 104));
    // A strip of the call stays above the sheet.
    expect(
      tester.getSize(find.byKey(const Key('notary-video'))).height,
      greaterThanOrEqualTo(40),
    );
  });

  testWidgets('FLOW4-SH02 at 200% the sheet scrolls to each way to pay', (
    WidgetTester tester,
  ) async {
    final List<String> taps = <String>[];
    await onSmallPhone(tester, room(extension: card(taps), textScale: 2));
    expect(tester.takeException(), isNull);
    for (final String label in labels) {
      await tester.scrollUntilVisible(
        find.text(label),
        40,
        scrollable: find.descendant(
          of: find.byKey(const Key('session-extension-sheet')),
          matching: find.byType(Scrollable),
        ),
      );
      await tester.tap(find.text(label));
    }
    expect(taps, <String>['online', 'direct', 'cash']);
  });

  testWidgets('FLOW4-SH03 Later brings the controls back; the card waits in '
      'the dock; the next owed block raises it again', (
    WidgetTester tester,
  ) async {
    final List<String> taps = <String>[];
    Widget? extension = card(taps);
    late StateSetter set;
    await onSmallPhone(
      tester,
      StatefulBuilder(
        builder: (BuildContext context, StateSetter setState) {
          set = setState;
          return room(extension: extension);
        },
      ),
    );
    await tester.tap(find.text(l10n.vidExtLater));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-extension-sheet')), findsNothing);
    expect(find.byKey(const Key('session-controls')), findsOneWidget);
    expect(find.byKey(const Key('session-extension-card')), findsOneWidget);

    // Paid: the card goes. The next block's card rises as a sheet again.
    set(() => extension = null);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-extension-card')), findsNothing);
    set(() => extension = card(taps));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('session-extension-sheet')), findsOneWidget);
    expect(find.byKey(const Key('session-controls')), findsNothing);
  });
}
