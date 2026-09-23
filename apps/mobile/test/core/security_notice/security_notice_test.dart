import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security_notice/security_notice_barrel.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_typography.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// Annex A / FR-ON-07 / SEC-07 — the data-security notice component.
void main() {
  late int learnMoreTaps;

  // The notice's DoD is "rendered side-by-side with Annex A", so the evidence has to be
  // legible: `flutter test`'s placeholder font draws every glyph as a filled box.
  String? evidenceFamily;
  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  setUp(() => learnMoreTaps = 0);

  /// The notice as ONB-7 will mount it: strings from the catalogue, nothing defaulted.
  Widget notice(BuildContext context) => QSecurityNotice(
    title: context.l10n.securityNoticeTitle,
    body: context.l10n.securityNoticeBody,
    learnMoreLabel: context.l10n.securityNoticeAction,
    onLearnMore: () => learnMoreTaps++,
  );

  group('it reproduces Annex A', () {
    testWidgets('the approved copy, verbatim', (WidgetTester tester) async {
      await pumpComponent(tester, Builder(builder: notice));

      // Transcribed from `12-security-notice.png` under DES-33 and asserted here, so a
      // later edit to the catalogue shows up as a conformance failure rather than as a
      // quiet drift from a binding reference (DES-36).
      expect(find.text('Your data is safe with us.'), findsOneWidget);
      expect(
        find.text(
          'We use industry-standard security to protect your information and documents.',
        ),
        findsOneWidget,
      );
      expect(find.text('Learn more about security'), findsOneWidget);
    });

    testWidgets('on the approved deep-purple surface with white copy', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, Builder(builder: notice));

      // DES-12: the treatment comes from the brand tokens, and the hero gradient's dark
      // end is the deep purple Annex A shows.
      final DefaultTextStyle style = DefaultTextStyle.of(
        tester.element(find.text('Your data is safe with us.')),
      );
      expect(style.style.color, AppPalette.white);
      expect(AppTextColors.onBrand, AppPalette.white);
    });

    testWidgets('with the circled forward arrow', (WidgetTester tester) async {
      await pumpComponent(tester, Builder(builder: notice));

      expect(find.byIcon(Icons.arrow_forward), findsOneWidget);
    });
  });

  group('"Learn more" leads somewhere (SF-26)', () {
    testWidgets('tapping it fires the callback', (WidgetTester tester) async {
      await pumpComponent(tester, Builder(builder: notice));

      await tester.tap(find.text('Learn more about security'));
      await tester.pump();

      expect(learnMoreTaps, 1);
    });

    testWidgets('it is announced as a control, not read as decoration', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(tester, Builder(builder: notice));

      expect(
        find.bySemanticsLabel('Learn more about security'),
        findsOneWidget,
      );

      handle.dispose();
    });

    testWidgets('with nowhere to go, no action is drawn at all', (
      WidgetTester tester,
    ) async {
      // The onboarding mount passed an empty callback: a control that did nothing on tap.
      await pumpComponent(
        tester,
        Builder(
          builder: (BuildContext context) => QSecurityNotice(
            title: context.l10n.securityNoticeTitle,
            body: context.l10n.securityNoticeBody,
          ),
        ),
      );

      expect(find.text('Learn more about security'), findsNothing);
      expect(find.byIcon(Icons.arrow_forward), findsNothing);
      expect(find.text('Your data is safe with us.'), findsOneWidget);
    });

    testWidgets('the shield is decorative and stays silent (DES-11)', (
      WidgetTester tester,
    ) async {
      // A screen reader announcing "image" before a security statement is noise in front
      // of the one message that has to land.
      await pumpComponent(tester, Builder(builder: notice));

      expect(find.byType(ExcludeSemantics), findsWidgets);
    });
  });

  group('the component defaults no copy', () {
    testWidgets('a notice with no title is refused', (
      WidgetTester tester,
    ) async {
      // DES-32: a default here would be a Developer-authored regulatory claim.
      expect(
        () => QSecurityNotice(
          title: '',
          body: 'x',
          learnMoreLabel: 'y',
          onLearnMore: () {},
        ),
        throwsAssertionError,
      );
      expect(
        () => QSecurityNotice(
          title: 'x',
          body: '',
          learnMoreLabel: 'y',
          onLearnMore: () {},
        ),
        throwsAssertionError,
      );
    });
  });

  group('it survives every scale', () {
    testWidgets('through the FND-2 harness', (WidgetTester tester) async {
      // SF-03 matters most here: truncating a security statement is the least acceptable
      // truncation in the app.
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-5/security-notice',
        builder: notice,
        fontFamily: evidenceFamily,
      );
    });

    testWidgets('and under the longest-string sample', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'fnd-5/security-notice',
        builder: notice,
        fontFamily: evidenceFamily,
      );
    });
  });
}
