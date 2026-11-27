import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

/// FLOW-4 (PAL-191) — the ended panel says how the act actually stood.
///
/// Traced on staging 10/27: a REN meeting whose 30-minute block ran out was ended by the
/// system with nothing signed, and the phone said "Everyone has signed. Your notary is
/// completing the notarisation now." The server writes the same `ended` for that and for
/// a notary's normal end, so the phone decides from its own signing state.
void main() {
  group('the outcome rule', () {
    test('complete, or any sealed document, is signed', () {
      expect(SessionOutcome.of(SigningStage.complete), SessionOutcome.signed);
      expect(
        SessionOutcome.of(SigningStage.signDocument, anySealed: true),
        SessionOutcome.signed,
      );
    });

    test('a part still owed is unfinished', () {
      for (final SigningStage stage in <SigningStage>[
        SigningStage.waitingForTurn,
        SigningStage.awaitingPlot,
        SigningStage.acknowledge,
        SigningStage.signDocument,
        SigningStage.documentSigned,
        SigningStage.signBookEntry,
      ]) {
        expect(
          SessionOutcome.of(stage),
          SessionOutcome.unfinished,
          reason: stage.name,
        );
      }
    });

    test('declined is declined; nothing known claims nothing', () {
      expect(SessionOutcome.of(SigningStage.declined), SessionOutcome.declined);
      for (final SigningStage stage in <SigningStage>[
        SigningStage.unknown,
        SigningStage.noDocument,
        SigningStage.notAssigned,
        SigningStage.viewOnly,
      ]) {
        expect(
          SessionOutcome.of(stage),
          SessionOutcome.unknown,
          reason: stage.name,
        );
      }
    });
  });

  group('the ended panel', () {
    late int helped;

    Future<void> pump(WidgetTester tester, {SessionOutcome? outcome}) async {
      helped = 0;
      await tester.binding.setSurfaceSize(const Size(375, 667));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: outcome == null
                ? NotarialSessionScreen(
                    state: const NotarialSessionState().ended(),
                    notaryName: 'Atty. Reyes',
                    onToggle: (SessionControl _) {},
                    onHelp: () => helped++,
                    onLeave: () {},
                    onRejoin: () {},
                    onDone: () {},
                  )
                : NotarialSessionScreen(
                    state: const NotarialSessionState().ended(),
                    notaryName: 'Atty. Reyes',
                    endedOutcome: outcome,
                    onToggle: (SessionControl _) {},
                    onHelp: () => helped++,
                    onLeave: () {},
                    onRejoin: () {},
                    onDone: () {},
                  ),
          ),
        ),
      );
      await tester.pump();
    }

    void expectNoSigningClaim() {
      expect(find.textContaining('Everyone has signed'), findsNothing);
      expect(find.textContaining('completing your document'), findsNothing);
      expect(
        find.byKey(const Key('session-processing-checklist')),
        findsNothing,
      );
    }

    testWidgets('signed keeps the checklist', (WidgetTester tester) async {
      await pump(tester, outcome: SessionOutcome.signed);
      expect(
        find.byKey(const Key('session-processing-checklist')),
        findsOneWidget,
      );
      expect(find.textContaining('Everyone has signed'), findsOneWidget);
    });

    testWidgets('unfinished says so, and offers help', (
      WidgetTester tester,
    ) async {
      await pump(tester, outcome: SessionOutcome.unfinished);
      expect(find.text('Your session is finished'), findsOneWidget);
      expect(
        find.textContaining("Signing wasn't finished before the session ended"),
        findsOneWidget,
      );
      expectNoSigningClaim();
      await tester.tap(find.byKey(const Key('session-ended-help')));
      expect(helped, 1);
      expect(
        find.byKey(const Key('session-ended-action')).hitTestable(),
        findsOneWidget,
      );
    });

    testWidgets('declined says it could not be notarised', (
      WidgetTester tester,
    ) async {
      await pump(tester, outcome: SessionOutcome.declined);
      expect(
        find.text(
          "Someone declined this document, so it couldn't be notarised.",
        ),
        findsOneWidget,
      );
      expectNoSigningClaim();
      expect(find.byKey(const Key('session-ended-help')), findsNothing);
    });

    testWidgets('not said, or unknown, claims nothing', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      expect(
        find.text('Check your documents for how your request stands.'),
        findsOneWidget,
      );
      expectNoSigningClaim();
      expect(find.byKey(const Key('session-ended-help')), findsNothing);
    });
  });
}
