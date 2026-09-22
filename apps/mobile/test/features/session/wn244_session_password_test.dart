import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

/// `WN-244` — the password belongs beside the control that hands the file over.
///
/// The session is the surface `WN-240` built so a signer would not have to leave it to
/// reach their document. Sending them away again to find the password that opens it gives
/// back exactly what that ticket bought: the sealed PDF opens a viewer asking for a
/// password, and the only other place it appears is the notary's registry on the web.
void main() {
  Widget screen({
    VoidCallback? onViewDocument,
    String? documentPassword,
    bool copied = false,
    Future<void> Function(String password)? onCopyDocumentPassword,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      ),
      child: Scaffold(
        body: NotarialSessionScreen(
          state: const NotarialSessionState(),
          notaryName: 'Atty. Vega',
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
          onViewDocument: onViewDocument,
          documentPassword: documentPassword,
          documentPasswordCopied: copied,
          onCopyDocumentPassword: onCopyDocumentPassword,
        ),
      ),
    ),
  );

  testWidgets('it sits with the view control, in the session', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(
      screen(onViewDocument: () {}, documentPassword: 'hunter2'),
    );

    expect(find.text(l10n.delViewDocument), findsOneWidget);
    expect(find.text(l10n.docPreviewPasswordHeading), findsOneWidget);
    expect(find.text('hunter2'), findsOneWidget);
  });

  testWidgets('no password, no panel', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(screen(onViewDocument: () {}));

    expect(find.text(l10n.delViewDocument), findsOneWidget);
    expect(find.text(l10n.docPreviewPasswordHeading), findsNothing);
  });

  testWidgets('it says whether the clipboard already holds it', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(
      screen(onViewDocument: () {}, documentPassword: 'hunter2'),
    );
    expect(find.text(l10n.docPreviewPasswordBody), findsOneWidget);

    await tester.pumpWidget(
      screen(onViewDocument: () {}, documentPassword: 'hunter2', copied: true),
    );
    expect(find.text(l10n.docPreviewPasswordCopied), findsOneWidget);
  });

  testWidgets('copying goes through the seam', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final List<String> copied = <String>[];
    await tester.pumpWidget(
      screen(
        onViewDocument: () {},
        documentPassword: 'hunter2',
        onCopyDocumentPassword: (String p) async => copied.add(p),
      ),
    );

    await tester.ensureVisible(find.text(l10n.docPreviewPasswordCopy));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.docPreviewPasswordCopy));
    await tester.pumpAndSettle();

    expect(copied, <String>['hunter2']);
  });
}
