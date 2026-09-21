import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

/// `WN-090` — a refused join said the wrong thing.
///
/// Every closed gate collapsed into INT-04's copy: "Joining a session from the app isn't
/// finished yet." For a session that had simply ended, or a guest missing the Google
/// account the backend requires, that is a false statement about the product delivered in
/// place of the true one about the appointment.
void main() {
  Widget lobby({LobbyGate? gate}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: SessionLobbyScreen(
      readiness: const SessionReadiness(),
      scheduledAt: DateTime(2026, 1, 1),
      isAvailable: false,
      gate: gate,
      onJoin: () {},
      onReschedule: () {},
      onRecheck: () {},
      onConfirmSelfView: () {},
      onConfirmAudio: () {},
      onBack: () {},
      onGetHelp: () {},
    ),
  );

  group('WN090-T01 — a refused gate never borrows INT-04\'s copy', () {
    // **This group used to be about the guest Google gate.** The backend removed that
    // requirement on 2026-09-10 (`a99bfb2d`, "remove Google account requirement for guest
    // sessions"), so `guest_requires_google` can no longer be returned and the phone no
    // longer maps it. What the group was really guarding survives unchanged: a closed gate
    // must say something true about the appointment, not something false about the product.
    testWidgets('a refused gate is said out loud', (WidgetTester tester) async {
      await tester.pumpWidget(lobby(gate: LobbyGate.identityRequired));
      await tester.pump();

      expect(find.text("We can't let you into this session"), findsOneWidget);
      // The false claim is gone: the app's video support is finished; this user's account
      // is what is not.
      expect(
        find.textContaining("isn't finished yet"),
        findsNothing,
        reason: 'the product was blamed for an account-level requirement',
      );
    });
  });

  group('WN090-T02 — other gates are general, never wrong', () {
    testWidgets('an ended session is not described as an unfinished feature', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(lobby(gate: LobbyGate.ended));
      await tester.pump();

      expect(find.text("We can't let you into this session"), findsOneWidget);
      expect(find.textContaining("isn't finished yet"), findsNothing);
    });

    testWidgets('an unrecognised gate is still refused, and still honest', (
      WidgetTester tester,
    ) async {
      // A kind this build does not know is not an open door, and not a licence to invent
      // a reason for it either.
      await tester.pumpWidget(lobby(gate: LobbyGate.unrecognised));
      await tester.pump();

      expect(find.text("We can't let you into this session"), findsOneWidget);
    });
  });

  group('WN090-T03 — a failed join keeps its own words', () {
    testWidgets('no gate means the join failed, which is a different thing', (
      WidgetTester tester,
    ) async {
      // **The meaning of this branch changed** (`WN-193`). It used to mean "INT-04 is
      // unwired" and said the feature was not finished; INT-04 is wired now, so it means
      // the join did not go through — a server that is down, a network that dropped. The
      // distinction WN-090 drew still holds: a closed gate and a failed join are not the
      // same refusal and must not share a sentence.
      await tester.pumpWidget(lobby());
      await tester.pump();

      expect(find.text("We couldn't start your session"), findsOneWidget);
      expect(
        find.textContaining("isn't finished yet"),
        findsNothing,
        reason: 'the copy outlived the gap it described',
      );
      expect(find.text("We can't let you into this session"), findsNothing);
    });
  });

  group('WN090-T04 — every refusal still offers a person (SF-26)', () {
    testWidgets('help is the primary action in all three cases', (
      WidgetTester tester,
    ) async {
      for (final LobbyGate? gate in <LobbyGate?>[
        LobbyGate.identityRequired,
        LobbyGate.ended,
        null,
      ]) {
        await tester.pumpWidget(lobby(gate: gate));
        await tester.pump();
        expect(
          find.text('Get help with this'),
          findsOneWidget,
          reason: 'gate: $gate',
        );
      }
    });
  });
}
