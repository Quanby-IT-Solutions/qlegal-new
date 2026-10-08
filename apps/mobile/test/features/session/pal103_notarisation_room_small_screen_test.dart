import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_stage.dart';

import '../../support/harness.dart';

/// PAL-103 (CON-DEV-14): the lawyer's notarisation room, where "Session documents &
/// plotting" is the primary button, at 2.0 text on the smallest supported screen.
void main() {
  Future<void> pumpNotarisationRoom(
    WidgetTester tester, {
    double textScale = 2.0,
    Size surfaceSize = kSmallestSupportedScreen,
  }) => pumpComponent(
    tester,
    NotarialSessionScreen(
      state: const NotarialSessionState(phase: ConnectionPhase.connected),
      notaryName: 'Waiting for participants',
      onToggle: (_) {},
      onHelp: () {},
      onLeave: () {},
      onRejoin: () {},
      onDone: () {},
      onManageDocuments: () {},
    ),
    chrome: PumpChrome.page,
    theme: AppTheme.light(),
    textScale: textScale,
    surfaceSize: surfaceSize,
  );

  testWidgets(
    'PAL103-T01: at 375x667 and 2.0 text the room fits and the title is whole',
    (WidgetTester tester) async {
      await pumpNotarisationRoom(tester);
      // An overflow is reported to the test as an error, so reaching here means
      // nothing was cut.
      expect(tester.takeException(), isNull);
      final Rect stage = tester.getRect(find.byType(SessionVideoPlaceholder));
      final Rect title = tester.getRect(find.text('Waiting for participants'));
      expect(
        stage.top <= title.top && title.bottom <= stage.bottom,
        isTrue,
        reason: '$title outside $stage',
      );
    },
  );

  testWidgets(
    'PAL103-T02: at default text on a phone the stage keeps its icon and padding',
    (WidgetTester tester) async {
      await pumpNotarisationRoom(
        tester,
        textScale: 1.0,
        surfaceSize: const Size(402, 874),
      );
      final Finder icon = find.descendant(
        of: find.byType(SessionVideoPlaceholder),
        matching: find.byType(Padding),
      );
      expect(
        tester
            .widgetList<Padding>(icon)
            .any((Padding p) => p.padding == AppLayout.pagePadding),
        isTrue,
      );
    },
  );
}
