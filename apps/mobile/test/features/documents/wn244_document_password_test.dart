import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// `WN-244` — the sealed PDF's password had nowhere to appear.
///
/// DocOnChain locks the notarised document, so the viewer the system sheet opens asks for
/// a password. The roster has carried `documentPassword` since `WN-218` and the app parsed
/// everything on that response except this one field, so the only place it existed was the
/// notary's registry on the web — which a client has no route to. A client could open the
/// sheet, meet the prompt, and stop there.
void main() {
  Widget screen({
    Future<String?> Function()? onOpen,
    Future<void> Function(String password)? onCopyPassword,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: DocumentPreviewScreen(
      document: const PreviewDocument(
        id: 'apt-1',
        title: 'Deed of Sale',
        pageCount: 1,
      ),
      onBack: () {},
      onRename: (String _) {},
      onDelete: () async {},
      onGetHelp: () {},
      onOpen: onOpen,
      onCopyPassword: onCopyPassword,
    ),
  );

  group('the roster keeps the password the server sends', () {
    test('it is read off the wire', () {
      final MeetingDocumentSigners roster =
          MeetingDocumentSigners.fromJson(<String, Object?>{
            'signers': <Object?>[],
            'notarizedPdfReady': true,
            'documentPassword': 'hunter2',
          });

      expect(roster.documentPassword, 'hunter2');
      expect(roster.isPasswordProtected, isTrue);
    });

    test('an absent or blank password is not a password', () {
      expect(
        MeetingDocumentSigners.fromJson(<String, Object?>{
          'signers': <Object?>[],
        }).isPasswordProtected,
        isFalse,
      );
      expect(
        MeetingDocumentSigners.fromJson(<String, Object?>{
          'signers': <Object?>[],
          'documentPassword': '   ',
        }).isPasswordProtected,
        isFalse,
      );
    });
  });

  testWidgets('the password is shown after the document is handed over', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(screen(onOpen: () async => 'hunter2'));

    // Nothing to show before an open: the password is not known until the roster answers.
    expect(find.text('hunter2'), findsNothing);

    await tester.tap(find.text(l10n.docPreviewOpen));
    await tester.pumpAndSettle();

    expect(find.text(l10n.docPreviewPasswordHeading), findsOneWidget);
    expect(find.text('hunter2'), findsOneWidget);
    // Already on the clipboard on the way to the sheet, so the prompt can be pasted into.
    expect(find.text(l10n.docPreviewPasswordCopied), findsOneWidget);
  });

  testWidgets('an unsealed document grows no password panel', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(screen(onOpen: () async => null));

    await tester.tap(find.text(l10n.docPreviewOpen));
    await tester.pumpAndSettle();

    expect(find.text(l10n.docPreviewPasswordHeading), findsNothing);
  });

  testWidgets('copying again goes through the seam, not a platform channel', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final List<String> copied = <String>[];
    await tester.pumpWidget(
      screen(
        onOpen: () async => 'hunter2',
        onCopyPassword: (String password) async => copied.add(password),
      ),
    );

    await tester.tap(find.text(l10n.docPreviewOpen));
    await tester.pumpAndSettle();
    // The panel sits below the open control in a scrolling box.
    await tester.ensureVisible(find.text(l10n.docPreviewPasswordCopy));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.docPreviewPasswordCopy));
    await tester.pumpAndSettle();

    expect(copied, <String>['hunter2']);
  });
}
