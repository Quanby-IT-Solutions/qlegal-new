import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';

/// MQA-5 F4 — the room at large text on a small phone.
///
/// Walked on an iPhone SE (375x667) at text size AX2 (about 194%), 2026-10-27: the
/// header, the dock and the controls took nearly the whole height and the notary's video
/// was a strip of a few points. The dock was capped at 40% of the *screen*, but at that
/// size the header and the controls had already taken most of it, so 40% of the screen
/// was most of what was left. Miguel's call: cap the dock so the video keeps a real share.
void main() {
  Widget room({double textScale = 2}) => MaterialApp(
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
    home: Scaffold(
      body: SessionLiveView(
        state: const NotarialSessionState(),
        notaryName: 'Atty. Maria Reyes',
        onToggle: (SessionControl _) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        hasCamera: false,
        hasMicrophone: true,
        canShareScreen: false,
        isShowingScreenShare: false,
        unreadMessages: 0,
        signingStatusIsError: false,
        signingStatus:
            'The notary is still setting up where the signatures go. Your button '
            'appears here the moment it is ready.',
        mediaStatus:
            'Camera did not start. Other participants cannot see you. Retry media '
            'access to try again.',
        onSign: () {},
        onRetryMedia: () {},
        onMediaSettings: () {},
        video: const ColoredBox(
          key: Key('notary-video'),
          color: Color(0xFF00FF00),
        ),
      ),
    ),
  );

  Future<void> onSmallPhone(WidgetTester tester, Widget widget) async {
    tester.view.physicalSize = const Size(375, 667);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(widget);
    await tester.pump();
  }

  testWidgets('the video keeps at least as much height as the dock', (
    WidgetTester tester,
  ) async {
    await onSmallPhone(tester, room());
    expect(tester.takeException(), isNull);
    final double video = tester
        .getSize(find.byKey(const Key('notary-video')))
        .height;
    final double dock = tester
        .getSize(find.byKey(const Key('session-action-dock')))
        .height;
    expect(
      video,
      greaterThanOrEqualTo(dock),
      reason: 'video $video, dock $dock',
    );
  });

  testWidgets('the dock still scrolls to every action', (
    WidgetTester tester,
  ) async {
    await onSmallPhone(tester, room());
    await tester.scrollUntilVisible(
      find.byKey(const Key('session-sign-action')),
      40,
      scrollable: find.descendant(
        of: find.byKey(const Key('session-action-dock')),
        matching: find.byType(Scrollable),
      ),
    );
    await tester.tap(find.byKey(const Key('session-sign-action')));
  });
}
