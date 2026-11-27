import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/widgets/signed_in_banner.dart';

/// `NPH-UI-2` — the sign-in confirmation lies over the top of the screen and never moves
/// the page.
///
/// It began as a floating snackbar over the Home content, then became a `MaterialBanner`,
/// which pushed Home down and let it jump back when it closed. These tests pin what the
/// ticket settled on: the content stays exactly where it was, the banner sits at the top,
/// it closes itself, it can be closed sooner, and a second sign-in replaces it.
void main() {
  Widget app({bool nested = false}) {
    Widget page = Builder(
      builder: (BuildContext context) => Column(
        children: <Widget>[
          const SizedBox(height: 300),
          const Text('Home content'),
          TextButton(
            onPressed: () => showSignedInBanner(context),
            child: const Text('sign in'),
          ),
        ],
      ),
    );
    // Home renders inside the app shell's own Scaffold, which owns the navigation bar.
    if (nested) {
      page = Scaffold(
        bottomNavigationBar: const SizedBox(height: 56),
        body: Scaffold(body: page),
      );
    } else {
      page = Scaffold(body: page);
    }
    return MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: page,
    );
  }

  Finder banner() => find.byKey(const Key('signed-in-banner'));

  // One frame, not `pumpAndSettle`: settling waits out the button's ink ripple, and that
  // time would count against the banner's three seconds.
  Future<void> signIn(WidgetTester tester) async {
    await tester.tap(find.text('sign in'));
    await tester.pump();
  }

  Future<void> drain(WidgetTester tester) async {
    await tester.pump(signedInBannerDuration);
    await tester.pumpAndSettle();
  }

  testWidgets('lies at the top and does not move the content', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(app());
    final Offset before = tester.getTopLeft(find.text('Home content'));

    await signIn(tester);

    expect(banner(), findsOneWidget);
    expect(find.text('Welcome back!'), findsOneWidget);
    expect(tester.getTopLeft(banner()).dy, lessThan(100));
    expect(
      tester.getTopLeft(find.text('Home content')),
      before,
      reason: 'the page must not jump when the banner appears',
    );
    expect(find.byType(MaterialBanner), findsNothing);
    expect(find.byType(SnackBar), findsNothing);

    await drain(tester);
    expect(
      tester.getTopLeft(find.text('Home content')),
      before,
      reason: 'nor when it leaves',
    );
  });

  testWidgets('closes itself after three seconds', (WidgetTester tester) async {
    await tester.pumpWidget(app());
    await signIn(tester);

    await tester.pump(
      signedInBannerDuration - const Duration(milliseconds: 100),
    );
    expect(banner(), findsOneWidget, reason: 'not before its time');

    await tester.pump(const Duration(milliseconds: 200));
    expect(banner(), findsNothing);
  });

  testWidgets('can be closed sooner', (WidgetTester tester) async {
    await tester.pumpWidget(app());
    await signIn(tester);

    await tester.tap(find.byTooltip('Close'));
    await tester.pump();
    expect(banner(), findsNothing);

    // The timer still fires later; it must not disturb anything once the banner is gone.
    await drain(tester);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a second sign-in replaces the banner rather than stacking', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(app());
    await signIn(tester);
    await signIn(tester);

    expect(banner(), findsOneWidget);
    await drain(tester);
    expect(banner(), findsNothing);
  });

  testWidgets('shows once inside a tabbed shell, which nests two scaffolds', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(app(nested: true));
    await signIn(tester);

    expect(banner(), findsOneWidget);
    await drain(tester);
    expect(banner(), findsNothing);
  });
}
