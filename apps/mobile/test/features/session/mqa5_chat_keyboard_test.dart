import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_chat_panel.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';

/// MQA-5 F3 — typing in the room's chat.
///
/// Walked on the iPhone 17 simulator, 2026-10-27: tapping "Type a message" raised the
/// keyboard, the chat panel and its field vanished behind it, and the debug build drew
/// "BOTTOM OVERFLOWED BY 51 PIXELS" over the controls. The room is one column that cannot
/// scroll; the keyboard took its height, the header, dock and controls kept theirs, and
/// the stage the chat is drawn in was squeezed to nothing.
void main() {
  Widget room({required bool withChat}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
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
        // The dock as it stood on the device: a signing line and the media message with
        // both of its actions.
        signingStatus:
            'Your signature is recorded. The next signer can go ahead.',
        mediaStatus:
            'Media could not start. Check Camera and Microphone in App settings, '
            'then return and retry. A simulator may not support these devices.',
        onRetryMedia: () {},
        onMediaSettings: () {},
        onOpenChat: () {},
        chat: withChat
            ? SessionChatPanel(
                messages: const [],
                selfUserId: 'me',
                onSend: (String _) async => true,
                onClose: () {},
              )
            : null,
      ),
    ),
  );

  Future<void> keyboardUp(WidgetTester tester, Widget widget) async {
    // iPhone 17 in points, then a keyboard the height the simulator raised.
    tester.view.physicalSize = const Size(402, 874);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(widget);
    await tester.pump();
    tester.view.viewInsets = const FakeViewPadding(bottom: 336);
    await tester.pump();
  }

  testWidgets('the message field stays on screen above the keyboard', (
    WidgetTester tester,
  ) async {
    await keyboardUp(tester, room(withChat: true));

    expect(tester.takeException(), isNull, reason: 'the room overflowed');
    final Finder field = find.byType(TextField);
    expect(field, findsOneWidget);
    final Rect box = tester.getRect(field);
    expect(box.height, greaterThan(0));
    expect(box.bottom, lessThanOrEqualTo(874 - 336));
  });

  testWidgets('with the chat closed the room is left as it was', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(402, 874);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(room(withChat: false));
    await tester.pump();
    expect(tester.takeException(), isNull);
    expect(find.text('Retry media access'), findsOneWidget);
  });
}
