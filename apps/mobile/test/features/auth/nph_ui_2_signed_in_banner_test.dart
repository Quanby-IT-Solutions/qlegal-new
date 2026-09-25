import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/widgets/signed_in_banner.dart';

/// `NPH-UI-2` — the sign-in confirmation is a brief banner along the top.
///
/// It replaced a floating snackbar that covered the Home content. These tests pin the
/// three properties the ticket asked for: it sits above the content rather than over it,
/// it closes itself, and it can be closed sooner.
void main() {
  Widget app() => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: Builder(
        builder: (BuildContext context) => Column(
          children: <Widget>[
            const Text('Home content'),
            TextButton(
              onPressed: () => showSignedInBanner(context),
              child: const Text('sign in'),
            ),
          ],
        ),
      ),
    ),
  );

  Finder banner() => find.byKey(const Key('signed-in-banner'));

  testWidgets('shows above the content, not over it', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(app());
    final double contentTopBefore = tester
        .getTopLeft(find.text('Home content'))
        .dy;

    await tester.tap(find.text('sign in'));
    await tester.pumpAndSettle();

    expect(banner(), findsOneWidget);
    expect(find.text('Welcome back!'), findsOneWidget);
    expect(
      tester.getBottomLeft(banner()).dy,
      lessThanOrEqualTo(tester.getTopLeft(find.text('Home content')).dy),
      reason: 'the banner pushes the content down instead of covering it',
    );
    expect(
      tester.getTopLeft(find.text('Home content')).dy,
      greaterThan(contentTopBefore),
    );
    expect(find.byType(SnackBar), findsNothing);

    // Let the banner's own timer run out, so the test leaves nothing pending.
    await tester.pump(signedInBannerDuration);
    await tester.pumpAndSettle();
  });

  testWidgets('closes itself after three seconds', (WidgetTester tester) async {
    await tester.pumpWidget(app());
    await tester.tap(find.text('sign in'));
    await tester.pumpAndSettle();
    expect(banner(), findsOneWidget);

    await tester.pump(
      signedInBannerDuration - const Duration(milliseconds: 100),
    );
    expect(banner(), findsOneWidget, reason: 'not before its time');

    await tester.pump(const Duration(milliseconds: 200));
    await tester.pumpAndSettle();
    expect(banner(), findsNothing);
  });

  testWidgets('shows once inside a tabbed shell, which nests two scaffolds', (
    WidgetTester tester,
  ) async {
    // Home renders inside the app shell's Scaffold (the one owning the navigation bar),
    // so the banner has two scaffolds it could appear in.
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          bottomNavigationBar: const SizedBox(height: 56),
          body: Scaffold(
            body: Builder(
              builder: (BuildContext context) => TextButton(
                onPressed: () => showSignedInBanner(context),
                child: const Text('sign in'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('sign in'));
    await tester.pumpAndSettle();

    expect(banner(), findsOneWidget);

    await tester.pump(signedInBannerDuration);
    await tester.pumpAndSettle();
    expect(banner(), findsNothing);
  });

  testWidgets('can be closed sooner', (WidgetTester tester) async {
    await tester.pumpWidget(app());
    await tester.tap(find.text('sign in'));
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    expect(banner(), findsNothing);

    // The timer still fires later; it must not disturb anything once the banner is gone.
    await tester.pump(signedInBannerDuration);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
