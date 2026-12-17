import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';

/// Pressing a row sets off at once; nothing is read first.
///
/// Reported against the Help tab, which is a kept-alive branch and answers instantly:
/// "when i press the card ... when it transitions to the next screen its not smooth it
/// just like the content is being delayed". It was not the transition. The row asked
/// `/attachments` how many documents the appointment had **before** pushing anything, so
/// the press navigated nowhere until the network came back and the slide started late.
///
/// The preview draws from what the row already carries — title, status, date — so there is
/// nothing to wait for. This holds the read open for ever and still expects the screen.
void main() {
  const DocumentSummary row = DocumentSummary(
    id: 'apt-1',
    title: 'Deed of Sale',
    status: PlainStatus.notarized,
    kind: DocumentRowKind.appointment,
  );

  testWidgets('the preview is on screen before the attachments read answers', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    final _HangingReader reader = _HangingReader();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          documentListControllerProvider.overrideWith(() => _FixedList(row)),
          ienSigningReaderProvider.overrideWithValue(reader),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(body: DocumentListRoute(onGetHelp: () {})),
        ),
      ),
    );
    await tester.pumpAndSettle();

    if (find
        .byKey(const Key('requests-history-button'))
        .evaluate()
        .isNotEmpty) {
      // Requests History: finished requests are listed on the History page.
      await tester.tap(find.byKey(const Key('requests-history-button')));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.text('Deed of Sale').first);
    // One frame, then the route transition. No `runAsync`, so the read cannot have
    // answered — and it never will.
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));

    expect(
      find.byType(DocumentPreviewScreen),
      findsOneWidget,
      reason: 'the press must not wait on the network before it navigates',
    );
    expect(reader.asked, 1, reason: 'the question is asked, just not first');
  });
}

class _FixedList extends DocumentListController {
  _FixedList(this.row);
  final DocumentSummary row;

  @override
  Future<DocumentList> build() async =>
      DocumentList(documents: <DocumentSummary>[row], isStale: false);
}

/// Answers the attachments read never, which is the point.
class _HangingReader implements IenSigningReader {
  int asked = 0;

  @override
  Future<AppointmentSigning> read(String appointmentId) {
    asked++;
    return Completer<AppointmentSigning>().future;
  }
}
