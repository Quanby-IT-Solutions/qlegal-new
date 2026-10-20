import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';

/// MQA-11 (Android accessibility tree, 2026-10-20): the Welcome heading reached screen
/// readers as "Get Your Document Notarized", "Online" and a lone ".", because the accented
/// word is a WidgetSpan. It must be one header reading the whole sentence.
void main() {
  testWidgets('the Welcome heading is one header with the whole sentence', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await tester.binding.setSurfaceSize(const Size(402, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Builder(
          builder: (BuildContext context) => MediaQuery(
            data: MediaQuery.of(context).copyWith(disableAnimations: true),
            child: WelcomeScreen(
              onGetStarted: () {},
              onSignIn: () {},
              showSignIn: true,
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    final AppL10n l10n = AppL10n.of(tester.element(find.byType(WelcomeScreen)));

    final SemanticsNode node = tester.getSemantics(
      find.byKey(const Key('welcome-title')),
    );
    final SemanticsData data = node.getSemanticsData();
    expect(data.label, l10n.onbWelcomeHeadline);
    expect(data.flagsCollection.isHeader, isTrue);
    expect(find.bySemanticsLabel(RegExp(r'^\.$')), findsNothing);
    handle.dispose();
  });
}
