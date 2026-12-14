import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_document_queue.dart';
import 'package:mobile/features/session/presentation/widgets/session_stage_tiles.dart';

/// The pieces of web's phone layout the live room copies: the strip for a third person
/// and the signer's Documents panel.
void main() {
  Widget room({
    List<SessionStageTile> strip = const <SessionStageTile>[],
    ValueChanged<String>? onPin,
    List<SessionDocumentRow> documents = const <SessionDocumentRow>[],
    VoidCallback? onSign,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: NotarialSessionScreen(
        state: const NotarialSessionState(),
        notaryName: 'Atty. Reyes',
        strip: strip,
        onPin: onPin,
        documents: documents,
        onSign: onSign,
        onToggle: (_) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        onDone: () {},
      ),
    ),
  );

  testWidgets('a third person is on the strip, and a tap pins them', (
    WidgetTester tester,
  ) async {
    final List<String> pinned = <String>[];
    await tester.pumpWidget(
      room(
        strip: const <SessionStageTile>[
          SessionStageTile(id: 'w1', name: 'Ana Cruz', isMuted: true),
        ],
        onPin: pinned.add,
      ),
    );
    await tester.pump();

    expect(find.text('Ana Cruz'), findsOneWidget);
    await tester.tap(find.byKey(const Key('session-strip-w1')));
    expect(pinned, <String>['w1']);
  });

  testWidgets('the Docs tab lists the documents and closes on a second tap', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      room(
        documents: const <SessionDocumentRow>[
          SessionDocumentRow(
            position: 1,
            name: 'Affidavit.pdf',
            state: SessionDocumentState.yourTurn,
            isCurrent: true,
          ),
        ],
      ),
    );
    await tester.pump();

    await tester.tap(find.byKey(const Key('session-tab-documents')));
    await tester.pumpAndSettle();
    expect(find.text('1 document'), findsOneWidget);
    expect(find.text('Affidavit.pdf'), findsOneWidget);

    await tester.tap(find.byKey(const Key('session-tab-documents')));
    await tester.pumpAndSettle();
    expect(find.text('1 document'), findsNothing);
  });

  testWidgets('a signature that is due says whose turn and on which file', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      room(
        onSign: () {},
        documents: const <SessionDocumentRow>[
          SessionDocumentRow(
            position: 1,
            name: 'Affidavit.pdf',
            state: SessionDocumentState.yourTurn,
            isCurrent: true,
          ),
        ],
      ),
    );
    await tester.pump();

    expect(find.text('Your turn to sign'), findsOneWidget);
    expect(find.text('Affidavit.pdf'), findsOneWidget);
  });
}
