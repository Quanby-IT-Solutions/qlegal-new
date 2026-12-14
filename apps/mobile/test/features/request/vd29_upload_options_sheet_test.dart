import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/request/presentation/widgets/upload_options_sheet.dart';

/// VD-29 B — the upload options sheet: exactly two rows and no title.
void main() {
  Future<DocumentSource? Function()> pump(
    WidgetTester tester,
    List<DocumentSource?> answers,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Builder(
          builder: (BuildContext context) => Scaffold(
            body: TextButton(
              onPressed: () async {
                answers.add(await showUploadOptionsSheet(context));
              },
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    return () => answers.last;
  }

  testWidgets('shows exactly two options and no title or format help', (
    WidgetTester tester,
  ) async {
    await pump(tester, <DocumentSource?>[]);
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('upload-options-sheet')), findsOneWidget);
    expect(find.text('Take a photo'), findsOneWidget);
    expect(find.text('Choose from files'), findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(UploadOptionsSheet),
        matching: find.byType(InkWell),
      ),
      findsNWidgets(2),
    );
    expect(find.textContaining('Supported formats'), findsNothing);
    expect(find.textContaining('Choose how'), findsNothing);

    await tester.tapAt(const Offset(400, 40));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('upload-options-sheet')), findsNothing);
  });

  testWidgets('each option answers its existing source', (
    WidgetTester tester,
  ) async {
    final List<DocumentSource?> answers = <DocumentSource?>[];
    await pump(tester, answers);
    for (final (String key, DocumentSource expected)
        in <(String, DocumentSource)>[
          ('upload-option-camera', DocumentSource.photos),
          ('upload-option-files', DocumentSource.deviceFile),
        ]) {
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(Key(key)));
      await tester.pumpAndSettle();
      expect(answers.last, expected);
    }
  });
}
