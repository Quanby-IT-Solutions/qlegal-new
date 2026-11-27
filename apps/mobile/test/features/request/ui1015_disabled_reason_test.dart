import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/features/request/presentation/widgets/request_document_step.dart';

/// UI pass 1015 finding 6: a disabled Continue on a request step said what the intro card
/// above it already said. It now says what is missing, and the intro appears only once.
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  Widget app(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  testWidgets('UI1015-T01 Add document: Continue says "Add a document"', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      app(
        RequestDocumentStep(
          draft: const RequestDraft(),
          onAdvance: () {},
          onAddDocument: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Add a document to continue.'), findsOneWidget);
    expect(find.text(l10n.docAddIntro), findsOneWidget);
  });

  testWidgets('UI1015-T02 Act step: Continue names the missing choice', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      app(
        // The step pins Continue (MQA-13 Z), so it is given the bounded page the
        // wizard gives it, not an unbounded scroll view.
        RequestActStep(onChosen: (_) {}, onContinue: () {}),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(l10n.reqActNeeded), findsOneWidget);
    expect(find.text(l10n.reqActIntro), findsOneWidget);
  });

  testWidgets('UI1015-T03 Mode step: Continue names the missing choice', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      app(
        RequestModeStep(
          purpose: AppointmentPurpose.notarization,
          onChosen: (_) {},
          onContinue: () {},
          onRecordingChanged: (_) {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(l10n.reqModeNeeded), findsOneWidget);
    expect(find.text(l10n.reqModeIntro), findsOneWidget);
  });
}
