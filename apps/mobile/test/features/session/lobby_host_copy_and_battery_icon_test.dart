import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

import '../../support/harness.dart';

/// A lobby defect from the 2026-10-14 lawyer pass: the lawyer was greeted with the
/// client's "Your notary is now available".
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
          ),
          scheduledAt: DateTime(2026, 10, 14, 10),
          onJoin: () {},
          onReschedule: () {},
          onRecheck: () {},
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
}
