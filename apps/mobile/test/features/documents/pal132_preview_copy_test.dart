import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';

/// PAL-132 — the "Preview unavailable" panel words itself by purpose and status.
void main() {
  Widget screen({required PlainStatus status, required bool consultation}) =>
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: DocumentPreviewScreen(
          document: PreviewDocument(
            id: 'apt-1',
            title: 'Request',
            pageCount: 1,
            status: status,
            isConsultation: consultation,
          ),
          onBack: () {},
          onDelete: null,
          onGetHelp: () {},
        ),
      );

  Future<AppL10n> pump(
    WidgetTester tester, {
    required PlainStatus status,
    required bool consultation,
  }) async {
    tester.view.physicalSize = const Size(402, 874);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(screen(status: status, consultation: consultation));
    await tester.pumpAndSettle();
    return l10n;
  }

  for (final bool consultation in <bool>[false, true]) {
    final String purpose = consultation ? 'consultation' : 'notarisation';
    testWidgets('a cancelled $purpose shows no "you can still proceed" line', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await pump(
        tester,
        status: PlainStatus.cancelled,
        consultation: consultation,
      );
      expect(find.text(l10n.docPreviewUnavailableReassurance), findsNothing);
      expect(find.text(l10n.docPreviewUnavailableBody), findsNothing);
      expect(find.text(l10n.docPreviewClosedBody), findsOneWidget);
    });
  }

  testWidgets(
    'a consultation never mentions a notarized copy or notarization',
    (WidgetTester tester) async {
      for (final PlainStatus status in <PlainStatus>[
        PlainStatus.consultationBooked,
        PlainStatus.waitingForNotary,
        PlainStatus.cancelled,
      ]) {
        await pump(tester, status: status, consultation: true);
        final Iterable<String> texts = tester
            .widgetList<Text>(find.byType(Text))
            .map((Text t) => (t.data ?? '').toLowerCase());
        for (final String t in texts) {
          expect(t, isNot(contains('notariz')), reason: '$status: $t');
          expect(t, isNot(contains('notaris')), reason: '$status: $t');
        }
      }
    },
  );

  testWidgets('a live notarisation request keeps its copy', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(
      tester,
      status: PlainStatus.waitingForNotary,
      consultation: false,
    );
    expect(find.text(l10n.docPreviewUnavailableBody), findsOneWidget);
    expect(find.text(l10n.docPreviewUnavailableReassurance), findsOneWidget);
  });

  testWidgets('the Cancelled chip is not the pending clock', (
    WidgetTester tester,
  ) async {
    await pump(tester, status: PlainStatus.cancelled, consultation: false);
    final Iterable<IconData?> icons = tester
        .widgetList<Icon>(find.byType(Icon))
        .map((Icon i) => i.icon);
    expect(icons, isNot(contains(Icons.schedule)));
    expect(icons, contains(Icons.cancel_outlined));
  });
}
