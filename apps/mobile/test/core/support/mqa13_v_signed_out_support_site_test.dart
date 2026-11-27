import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// MQA-13 V (iOS, 2026-11-06): signed out, the help sheet offered nothing to act on. No
/// hotline is configured (open item #9), and chat needs a session, so the user the
/// sheet is shown to after failed sign-ins (SF-29) had no way to reach support.
///
/// Written-to support now lives at support.notario.ph rather than an in-app ticket form,
/// so the signed-out sheet offers the help centre, which needs no sign-in in the app.
void main() {
  Future<void> pumpSheet(
    WidgetTester tester, {
    SupportChatOpener? chat,
    VoidCallback? openSite,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: SupportSheet(
              isOffline: false,
              onDismiss: () {},
              onOpenChat: chat,
              onOpenSupportSite: openSite,
              onDial: (Uri uri) async => true,
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('signed out, the sheet offers the help centre', (
    WidgetTester tester,
  ) async {
    int opened = 0;
    await pumpSheet(tester, openSite: () => opened++);

    expect(find.text('Visit our help centre'), findsOneWidget);
    await tester.tap(find.text('Visit our help centre'));
    expect(opened, 1);
  });

  testWidgets(
    'signed in, chat is the channel and no help-centre tile is added',
    (WidgetTester tester) async {
      await pumpSheet(tester, chat: (SupportContext c) async {});

      expect(find.text('Visit our help centre'), findsNothing);
    },
  );

  test('the help centre is support.notario.ph, over https', () {
    expect(supportSiteUri.toString(), 'https://support.notario.ph');
  });

  test('the in-app support message form is gone', () {
    expect(RouteRegistry.byPath('/support/message'), isNull);
  });
}
