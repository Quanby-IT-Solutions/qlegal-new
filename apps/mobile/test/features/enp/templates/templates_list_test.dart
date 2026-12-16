import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/enp/presentation/templates/enp_templates_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';
import 'package:mobile/features/enp/presentation/templates/templates_dialogs.dart';

import 'fakes.dart';
import 'harness.dart';

/// Spec §4.6 A (mockup 07): the Templates list.
void main() {
  int count(NotarialAct a) =>
      legalTemplatesEn.where((TemplateInfo t) => t.act == a).length;

  testWidgets(
    'the catalogue is the web catalogue: 23 templates, grouped by act with counts',
    (WidgetTester tester) async {
      expect(legalTemplatesEn.length, 23);
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, const EnpTemplatesScreen());

      expect(find.text('Templates'), findsWidgets);
      expect(find.byKey(const Key('tpl-seg-templates')), findsOneWidget);
      expect(find.byKey(const Key('tpl-seg-mine')), findsOneWidget);
      expect(find.byKey(const Key('tpl-seg-saved')), findsOneWidget);
      expect(find.text('All 23'), findsOneWidget);
      expect(find.text('Jurat ${count(NotarialAct.jurat)}'), findsOneWidget);
      expect(find.text('JURAT · ${count(NotarialAct.jurat)}'), findsOneWidget);
      expect(
        find.text('ACKNOWLEDGMENT · ${count(NotarialAct.acknowledgment)}'),
        findsOneWidget,
      );
      expect(find.text('OATH AND AFFIRMATION · 1'), findsOneWidget);
      expect(find.text('COPY CERTIFICATION · 2'), findsOneWidget);
      expect(find.text('Affidavit of Loss'), findsOneWidget);
      // Groups longer than three collapse to three rows plus "Show all n".
      expect(find.text('Show all ${count(NotarialAct.jurat)}'), findsOneWidget);
      expect(
        find.byKey(const Key('tpl-row-affidavit-of-discrepancy')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('tpl-row-affidavit-of-desistance')),
        findsNothing,
      );
    },
  );

  testWidgets('Show all expands a group and Show less collapses it again', (
    WidgetTester tester,
  ) async {
    final TemplatesHarness h = TemplatesHarness();
    await h.pump(tester, const EnpTemplatesScreen());
    await tester.tap(find.byKey(const Key('tpl-toggle-jurat')));
    await tester.pumpAndSettle();
    expect(
      find.byKey(const Key('tpl-row-affidavit-of-desistance')),
      findsOneWidget,
    );
    expect(find.text('Show less'), findsOneWidget);
    await tester.tap(find.byKey(const Key('tpl-toggle-jurat')));
    await tester.pumpAndSettle();
    expect(
      find.byKey(const Key('tpl-row-affidavit-of-desistance')),
      findsNothing,
    );
  });

  testWidgets(
    'search matches title and description; no match offers Clear filters',
    (WidgetTester tester) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, const EnpTemplatesScreen());

      await tester.enterText(find.byKey(const Key('q-search-field')), 'deed');
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('tpl-row-deed-of-absolute-sale')),
        findsOneWidget,
      );
      expect(find.byKey(const Key('tpl-row-affidavit-of-loss')), findsNothing);

      // A word that only the description has.
      await tester.enterText(
        find.byKey(const Key('q-search-field')),
        'procurement',
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('tpl-row-omnibus-sworn-statement')),
        findsOneWidget,
      );

      await tester.enterText(find.byKey(const Key('q-search-field')), 'zzzz');
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('tpl-no-match')), findsOneWidget);
      expect(find.text('No templates match'), findsOneWidget);
      await tester.tap(find.byKey(const Key('tpl-clear-filters')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('tpl-no-match')), findsNothing);
      expect(
        find.byKey(const Key('tpl-row-affidavit-of-loss')),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'the filter sheet narrows by notarial act and sorts A to Z; chips remove them',
    (WidgetTester tester) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, const EnpTemplatesScreen());

      await tester.tap(find.byKey(const Key('q-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('tpl-act-acknowledgment')));
      await tester.tap(find.byKey(const Key('tpl-sort-name')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('q-filter-apply')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('tpl-group-jurat')), findsNothing);
      expect(
        find.text('ACKNOWLEDGMENT · ${count(NotarialAct.acknowledgment)}'),
        findsOneWidget,
      );
      expect(find.text('Name A–Z'), findsOneWidget);
      // A filtered list shows every match, in name order: Contract of Lease comes first.
      final double lease = tester
          .getTopLeft(find.byKey(const Key('tpl-row-contract-of-lease')))
          .dy;
      final double sale = tester
          .getTopLeft(find.byKey(const Key('tpl-row-deed-of-absolute-sale')))
          .dy;
      expect(lease, lessThan(sale));

      // Reset inside the sheet clears both.
      await tester.tap(find.byKey(const Key('q-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('q-filter-reset')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('q-filter-apply')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('tpl-group-jurat')), findsOneWidget);
    },
  );

  testWidgets(
    'a local draft shows a Draft pill and a Continue card with its step',
    (WidgetTester tester) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.store.save(
        'affidavit-of-loss',
        <String, dynamic>{'affiantName': 'Juan'},
        1,
        DateTime(2026, 12, 16, 9, 40),
      );
      await h.pump(tester, const EnpTemplatesScreen());

      expect(find.text('Draft'), findsOneWidget);
      expect(find.text('Continue Affidavit of Loss'), findsOneWidget);
      expect(find.textContaining('step 2 of 4'), findsOneWidget);
      expect(find.textContaining('Draft saved on this phone'), findsOneWidget);
    },
  );

  testWidgets('a template row opens its detail page with what you will need', (
    WidgetTester tester,
  ) async {
    final TemplatesHarness h = TemplatesHarness();
    await h.pump(tester, const EnpTemplatesScreen());
    await tester.tap(find.byKey(const Key('tpl-row-affidavit-of-loss')));
    await tester.pumpAndSettle();

    expect(find.text("What you'll need"), findsOneWidget);
    expect(find.text('Government-issued IDs'), findsOneWidget);
    expect(find.byKey(const Key('tpl-start')), findsOneWidget);
    expect(find.byKey(const Key('tpl-sample')), findsOneWidget);
    expect(find.byKey(const Key('tpl-resume')), findsNothing);
  });

  testWidgets(
    'My templates and Saved read their lists from the API; offline disables upload',
    (WidgetTester tester) async {
      final FakeTemplatesClient client = FakeTemplatesClient()
        ..personal = <PersonalTemplate>[
          PersonalTemplate(
            id: 'p1',
            title: 'My lease',
            description: 'Condo',
            updatedAt: DateTime(2026, 12, 1),
          ),
        ]
        ..saved = <SavedDocument>[
          SavedDocument(
            id: 's1',
            templateId: 'affidavit-of-loss',
            title: 'Lost license',
            data: const <String, dynamic>{},
            updatedAt: DateTime(2026, 12, 2),
          ),
        ];
      final TemplatesHarness h = TemplatesHarness(
        client: client,
        offline: true,
      );
      await h.pump(tester, const EnpTemplatesScreen());

      await tester.tap(find.byKey(const Key('tpl-seg-mine')));
      await tester.pumpAndSettle();
      expect(find.text('My lease'), findsOneWidget);
      expect(find.text('1 of 5 used'), findsOneWidget);
      expect(find.byKey(const Key('tpl-offline')), findsOneWidget);
      expect(
        tester
            .widget<TemplatesRoundButton>(find.byKey(const Key('tpl-upload')))
            .onPressed,
        isNull,
      );

      await tester.tap(find.byKey(const Key('tpl-seg-saved')));
      await tester.pumpAndSettle();
      expect(find.text('Lost license'), findsOneWidget);
      expect(find.text('Affidavit of Loss'), findsOneWidget);
      expect(client.calls, containsAll(<String>['listPersonal', 'listSaved']));
    },
  );
}
