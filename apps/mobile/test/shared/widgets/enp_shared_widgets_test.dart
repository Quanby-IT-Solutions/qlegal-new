import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// ENP phase 0: the shared foundation widgets (spec §6.1).
void main() {
  Future<void> pump(
    WidgetTester tester,
    Widget child, {
    Size size = const Size(390, 844),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: child,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  group('theme tokens', () {
    test('grey surfaces, hairline and card radius', () {
      final ColorScheme scheme = AppTheme.light().colorScheme;
      expect(AppTheme.light().scaffoldBackgroundColor, const Color(0xFFFFFFFF));
      expect(scheme.surfaceContainer, const Color(0xFFF3F3F3));
      expect(scheme.surfaceContainerLow, const Color(0xFFF8F8F8));
      expect(scheme.surfaceContainerHigh, const Color(0xFFEDEDED));
      expect(scheme.outlineVariant, const Color(0xFFDCDCDC));
      expect(scheme.outline, const Color(0xFF64748B));
    });

    test('FORM RULE input: outlined, radius 12, 48 dp, #2455CE focus ring', () {
      final InputDecorationThemeData theme =
          AppTheme.light().inputDecorationTheme;
      final OutlineInputBorder focused =
          theme.focusedBorder! as OutlineInputBorder;
      expect(focused.borderRadius, BorderRadius.circular(12));
      expect(focused.borderSide.color, const Color(0xFF2455CE));
      expect(focused.borderSide.width, 2);
      final OutlineInputBorder error = theme.errorBorder! as OutlineInputBorder;
      expect(error.borderSide.color, const Color(0xFFB00020));
      // 16 dp padding either side of a text line keeps every field at or above 48 dp.
      expect(
        theme.contentPadding,
        const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      );
    });
  });

  testWidgets('QKpiCard draws a 2x2 grid and a 3-cell strip, cells tap', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await pump(
      tester,
      Column(
        children: <Widget>[
          QKpiCard(
            cells: <QKpiCell>[
              QKpiCell(
                label: 'Awaiting action',
                value: '3',
                onTap: () => taps++,
              ),
              const QKpiCell(label: 'Upcoming', value: '5'),
              const QKpiCell(label: 'Qredits', value: '1,240'),
              const QKpiCell(label: 'Quoted', value: '12'),
            ],
          ),
          const SizedBox(height: 16),
          const QKpiCard(
            columns: 3,
            cells: <QKpiCell>[
              QKpiCell(label: 'Total', value: '9'),
              QKpiCell(label: 'Awaiting', value: '2'),
              QKpiCell(label: 'Booked', value: '4'),
            ],
          ),
        ],
      ),
    );
    expect(find.text('Awaiting action'), findsOneWidget);
    expect(find.text('1,240'), findsOneWidget);
    expect(find.text('Booked'), findsOneWidget);
    await tester.tap(find.text('Awaiting action'));
    expect(taps, 1);
    // 2x2: the second row starts below the first.
    expect(
      tester.getTopLeft(find.text('Qredits')).dy,
      greaterThan(tester.getTopLeft(find.text('Awaiting action')).dy),
    );
    // Strip: one row.
    expect(
      tester.getTopLeft(find.text('Total')).dy,
      tester.getTopLeft(find.text('Booked')).dy,
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('QEntityRow shows tile, title, detail, status and taps', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await pump(
      tester,
      QEntityRow(
        title: 'Affidavit of Loss',
        detail: 'From Maria Santos',
        statusLabel: 'Quote sent',
        statusTone: QStatusTone.warning,
        stamp: '16 Dec 2026',
        semanticLabel: 'Affidavit of Loss, Quote sent',
        onTap: () => taps++,
      ),
    );
    expect(find.text('Affidavit of Loss'), findsOneWidget);
    expect(find.text('From Maria Santos'), findsOneWidget);
    expect(find.text('Quote sent'), findsOneWidget);
    expect(find.text('16 Dec 2026'), findsOneWidget);
    await tester.tap(find.byType(QEntityRow));
    await tester.pump();
    expect(taps, 1);
  });

  group('QStatusBadge ENP mapping', () {
    test('statuses map to the five tones', () {
      expect(QStatusBadge.enpTone('open'), QStatusTone.inProgress);
      expect(QStatusBadge.enpTone('in_session'), QStatusTone.inProgress);
      expect(QStatusBadge.enpTone('pending'), QStatusTone.warning);
      expect(QStatusBadge.enpTone('quote_sent'), QStatusTone.warning);
      expect(QStatusBadge.enpTone('completed'), QStatusTone.success);
      expect(QStatusBadge.enpTone('declined'), QStatusTone.error);
      expect(QStatusBadge.enpTone('cancelled'), QStatusTone.neutral);
      expect(QStatusBadge.enpTone('something_new'), QStatusTone.neutral);
    });

    testWidgets('the factory draws the label', (WidgetTester tester) async {
      await pump(
        tester,
        QStatusBadge.enp(label: 'Completed', status: 'completed'),
      );
      expect(find.text('Completed'), findsOneWidget);
    });
  });

  testWidgets('search bar reports typing; filter badge counts; sheet has Reset '
      'and Apply', (WidgetTester tester) async {
    String typed = '';
    int resets = 0;
    int applies = 0;
    await pump(
      tester,
      Builder(
        builder: (BuildContext context) => QSearchFilterBar(
          hint: 'Search templates',
          onChanged: (String v) => typed = v,
          activeFilters: 2,
          onFilter: () => showQFilterSheet(
            context: context,
            title: 'Filters',
            onReset: () => resets++,
            onApply: () => applies++,
            builder: (_) => const Text('Notarial act'),
          ),
        ),
      ),
    );
    await tester.enterText(find.byKey(const Key('q-search-field')), 'jurat');
    expect(typed, 'jurat');
    expect(find.text('2'), findsOneWidget);
    await tester.tap(find.byKey(const Key('q-filter-button')));
    await tester.pumpAndSettle();
    expect(find.text('Notarial act'), findsOneWidget);
    await tester.tap(find.byKey(const Key('q-filter-reset')));
    await tester.pump();
    expect(resets, 1);
    await tester.tap(find.byKey(const Key('q-filter-apply')));
    await tester.pumpAndSettle();
    expect(applies, 1);
    expect(find.text('Notarial act'), findsNothing);
  });

  testWidgets('skeletons settle (no endless animation)', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      const Column(children: <Widget>[QSkeletonKpi(), QSkeletonRows()]),
    );
    expect(find.byKey(const Key('q-skeleton-kpi')), findsOneWidget);
    expect(find.byKey(const Key('q-skeleton-rows')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('vertical stepper: done collapses, current expands, locked says '
      'why', (WidgetTester tester) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await pump(
      tester,
      const QVerticalStepper(
        steps: <QStepperStep>[
          QStepperStep(
            title: 'Signers',
            state: QStepState.done,
            summary: '2 signers saved',
          ),
          QStepperStep(
            title: 'Signature fields',
            state: QStepState.current,
            child: Text('Place fields in QSign'),
          ),
          QStepperStep(
            title: 'Prepare session',
            state: QStepState.locked,
            lockReason: 'Place the signature fields first',
          ),
        ],
      ),
    );
    expect(find.text('2 signers saved'), findsOneWidget);
    expect(find.text('Place fields in QSign'), findsOneWidget);
    expect(find.text('Place the signature fields first'), findsOneWidget);
    expect(
      find.bySemanticsLabel(RegExp('Step 2 of 3, Signature fields, current')),
      findsOneWidget,
    );
    expect(
      find.bySemanticsLabel(
        RegExp('Step 3 of 3, Prepare session, locked: Place the signature'),
      ),
      findsOneWidget,
    );
    handle.dispose();
  });

  testWidgets('sticky footer holds its actions on a hairline', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      QStickyFooter(
        children: <Widget>[
          OutlinedButton(onPressed: () {}, child: const Text('Back')),
          FilledButton(onPressed: () {}, child: const Text('Next')),
        ],
      ),
    );
    expect(find.byKey(const Key('q-sticky-footer')), findsOneWidget);
    // The theme gives buttons the 56 dp action height.
    expect(tester.getSize(find.byType(FilledButton)).height, 56);
  });

  testWidgets('QFormField: label above, required marker, error below', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      Builder(
        builder: (BuildContext context) => QFormField(
          label: 'Affiant full name',
          required: true,
          error: 'Enter the affiant name',
          child: TextField(decoration: QFormField.decoration(context)),
        ),
      ),
    );
    final double labelY = tester.getTopLeft(find.textContaining('Affiant')).dy;
    final double fieldY = tester.getTopLeft(find.byType(TextField)).dy;
    final double errorY = tester
        .getTopLeft(find.text('Enter the affiant name'))
        .dy;
    expect(labelY, lessThan(fieldY));
    expect(errorY, greaterThan(fieldY));
    expect(find.byIcon(Icons.error_outline), findsOneWidget);
    expect(
      tester.getSize(find.byType(TextField)).height,
      greaterThanOrEqualTo(48),
    );
  });
}
