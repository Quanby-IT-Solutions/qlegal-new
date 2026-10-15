import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Two lobby defects from the 2026-10-14 lawyer pass: the lawyer was greeted with the
/// client's "Your notary is now available", and the Battery row kept a warning triangle
/// beside the word "Ready".
void main() {
  Future<void> pumpLobby(WidgetTester tester, {required bool isHost}) =>
      pumpComponent(
        tester,
        SessionLobbyScreen(
          readiness: SessionReadiness(
            results: const <CheckResult>[
              CheckResult.passed(ReadinessCheck.camera),
              CheckResult.passed(ReadinessCheck.microphone),
            ],
            hasConfirmedSelfView: true,
            hasConfirmedAudio: true,
          ),
          scheduledAt: DateTime(2026, 10, 14, 10),
          onJoin: () {},
          onReschedule: () {},
          onRecheck: () {},
          onConfirmSelfView: () {},
          onConfirmAudio: () {},
          onBack: () {},
          isHost: isHost,
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );

  testWidgets('the lawyer gets lawyer copy', (tester) async {
    await pumpLobby(tester, isHost: true);
    expect(find.text('Your session is ready'), findsOneWidget);
    expect(
      find.text('Check your setup, then join your client.'),
      findsOneWidget,
    );
    expect(find.textContaining('Your notary is now available'), findsNothing);
  });

  testWidgets('the client keeps the client copy', (tester) async {
    await pumpLobby(tester, isHost: false);
    expect(find.text('Your notary session is ready!'), findsOneWidget);
    expect(find.text('Your notary is now available.'), findsOneWidget);
  });

  Future<List<String>> iconsFor(WidgetTester tester, CheckResult r) async {
    await pumpComponent(
      tester,
      SessionLobbyCheckRow(
        result: r,
        onOpenSettings: null,
        onVerifyIdentity: null,
        isVerifying: false,
        stacksContent: true,
      ),
      chrome: PumpChrome.component,
      theme: AppTheme.light(),
    );
    return tester
        .widgetList<QIcon>(find.byType(QIcon))
        .map((QIcon i) => i.asset)
        .toList();
  }

  testWidgets('a passed Battery row shows a success icon, not a warning', (
    tester,
  ) async {
    final icons = await iconsFor(
      tester,
      const CheckResult.passed(ReadinessCheck.battery),
    );
    expect(icons, contains(QIcons.success));
    expect(icons, isNot(contains(QIcons.warning)));
  });

  testWidgets('an unknown Battery row still shows the warning icon', (
    tester,
  ) async {
    final icons = await iconsFor(
      tester,
      const CheckResult.unknown(ReadinessCheck.battery),
    );
    expect(icons, contains(QIcons.warning));
  });
}
