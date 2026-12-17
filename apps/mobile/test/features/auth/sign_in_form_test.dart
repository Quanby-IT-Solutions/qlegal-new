import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

void main() {
  Widget app({String? initialEmail}) => ProviderScope(
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: LoginScreen(initialEmail: initialEmail ?? ''),
    ),
  );

  testWidgets('prefill, password reveal, and validation are user-visible', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(app(initialEmail: 'juan@example.ph'));
    await tester.pumpAndSettle();

    final BuildContext context = tester.element(
      find.byKey(const Key('login-title')),
    );
    final AppL10n l10n = context.l10n;
    final Finder email = find.bySemanticsIdentifier('login-email-input');
    final Finder password = find.bySemanticsIdentifier('login-password-input');
    expect(find.text(l10n.authEmailHint), findsOneWidget);
    expect(find.text(l10n.authPasswordHint), findsOneWidget);
    // What a screen reader is handed: the field's merged node (MQA-11), whose value is the
    // edit box's own, not a copy set on the wrapper.
    expect(
      tester.getSemantics(email).getSemanticsData().value,
      'juan@example.ph',
    );

    // Reached, not assumed on screen: the form now offers both ways in as pinned
    // actions, and on a surface shorter than any phone that region reaches the fields.
    await tester.ensureVisible(password);
    await tester.pumpAndSettle();
    await tester.tap(password);
    tester.testTextInput.enterText('abc12');
    await tester.pump();
    expect(
      tester
          .getSemantics(password)
          .getSemanticsData()
          .flagsCollection
          .isObscured,
      isTrue,
    );
    await tester.tap(find.byTooltip(l10n.onbPasswordShow));
    await tester.pump();
    expect(find.byTooltip(l10n.onbPasswordHide), findsOneWidget);
    expect(
      tester
          .getSemantics(password)
          .getSemanticsData()
          .flagsCollection
          .isObscured,
      isFalse,
    );
    expect(tester.getSemantics(password).getSemanticsData().value, 'abc12');

    await tester.ensureVisible(find.byKey(const Key('login-primary')));

    await tester.pump();

    await tester.tap(find.byKey(const Key('login-primary')));
    await tester.pump();
    expect(find.text(l10n.signInPasswordTooShort(6)), findsOneWidget);
  });

  testWidgets('sign-in survives 100 / 150 / 200 %', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verify(
      tester,
      name: 'auth-1/sign-in',
      chrome: PumpChrome.page,
      surfaceSize: const Size(390, 844),
      checkGuardRail: false,
      builder: (_) => const ProviderScope(child: LoginScreen()),
    );
  });

  testWidgets('390x844 keeps final prompt above the action', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(app());
    await tester.pumpAndSettle();

    final Rect title = tester.getRect(find.byKey(const Key('login-title')));
    final Rect action = tester.getRect(find.byKey(const Key('login-primary')));
    expectInsideTask2Surface(title);
    expectInsideTask2Surface(action);

    // The support row is the last thing on the page and the action is above it, which is
    // the reference's order. Reached rather than assumed on screen: the placeholder font
    // wraps further than a device ever will.
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -2000));
    await tester.pumpAndSettle();
    final Rect finalPrompt = tester.getRect(
      find.byKey(const Key('login-last-content')),
    );
    expectInsideTask2Surface(finalPrompt);
    expectVerticallySeparated(action, finalPrompt);
    expect(action.bottom, lessThanOrEqualTo(finalPrompt.top));
    expect(tester.takeException(), isNull);
  });

  testWidgets('402x874 shows the sign-up action without scrolling', (
    WidgetTester tester,
  ) async {
    // NPH-OB-7 AC5. After the wider Montserrat, "Create an account" wrapped out of
    // sight on an iPhone 17 Pro. Nothing is dragged here: the point is what a user sees
    // before touching the screen. The test font and the absent support pill do not
    // reproduce that squeeze, so the geometry below passes either way; the dropped
    // eyebrow is what pins the fix, and the device measurement is the evidence.
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(app());
    await tester.pumpAndSettle();

    final Rect lastContent = tester.getRect(
      find.byKey(const Key('login-last-content')),
    );
    expect(lastContent.bottom, lessThanOrEqualTo(874));
    expect(find.text('Sign up').hitTestable(), findsOneWidget);
    for (final String eyebrow in <String>[
      'ANYWHERE IN THE PHILIPPINES',
      'Anywhere in the Philippines',
    ]) {
      expect(
        find.text(eyebrow),
        findsNothing,
        reason: 'the eyebrow was dropped to make the room',
      );
    }
  });

  testWidgets('a five-character password is refused before it is sent', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(app());
    await tester.pumpAndSettle();
    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('login-email-field')),
        matching: find.byType(TextField),
      ),
      'juan@example.ph',
    );
    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('login-password-field')),
        matching: find.byType(TextField),
      ),
      'abc12',
    );
    await tester.ensureVisible(find.byKey(const Key('login-primary')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('login-primary')));
    await tester.pumpAndSettle();

    expect(
      find.textContaining('at least 6 characters'),
      findsAtLeastNWidgets(1),
    );
  });
}
