import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_loss_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_absolute_sale_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_fill_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';

import 'fakes.dart';
import 'harness.dart';

/// Spec §4.6 C (mockups 08, 08b): the step engine, validation, draft, preview, save.
void main() {
  Widget loss({SavedDocument? saved, Values? initial, bool restored = false}) =>
      TemplateFillScreen(
        info: templateInfo('affidavit-of-loss')!,
        spec: affidavitOfLossSpec(),
        saved: saved,
        initial: initial,
        restoredDraft: restored,
      );

  Future<void> type(WidgetTester t, String key, String text) async {
    await t.enterText(find.byKey(Key('tpl-input-$key')), text);
    await t.pump();
  }

  Future<void> next(WidgetTester t) async {
    await t.tap(find.byKey(const Key('tpl-next')));
    await t.pumpAndSettle();
  }

  testWidgets(
    'walks the four steps with labels above, the step line, and progress',
    (WidgetTester tester) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, loss());

      expect(find.text('Affidavit of Loss'), findsOneWidget);
      expect(find.text('Step 1 of 4 · Affiant'), findsOneWidget);
      expect(findRich('Affiant full name'), findsOneWidget);
      expect(find.text('Next: Lost item'), findsOneWidget);
      expect(find.text('Saved on this phone'), findsOneWidget);

      await type(tester, 'affiantName', 'Juan Sample');
      await next(tester);
      expect(find.text('Step 2 of 4 · Lost item'), findsOneWidget);
      expect(find.text('Search and report'), findsOneWidget);
      expect(find.text('Next: Signing'), findsOneWidget);

      await tester.tap(find.byKey(const Key('tpl-back')));
      await tester.pumpAndSettle();
      expect(find.text('Step 1 of 4 · Affiant'), findsOneWidget);
      expect(
        tester
            .widget<EditableText>(
              find.descendant(
                of: find.byKey(const Key('tpl-input-affiantName')),
                matching: find.byType(EditableText),
              ),
            )
            .controller
            .text,
        'Juan Sample',
      );
    },
  );

  testWidgets(
    'a required field blocks Next, shows the error and the count, and focuses it',
    (WidgetTester tester) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(
        tester,
        loss(
          initial: <String, dynamic>{
            ...affidavitOfLossSpec().defaults(),
            'affiantName': 'Juan',
          },
        ),
      );

      await next(tester); // step 2
      await next(tester); // date of loss empty
      expect(find.text('Step 2 of 4 · Lost item'), findsOneWidget);
      expect(find.text('This field is required.'), findsOneWidget);
      expect(find.text('1 field needs attention'), findsOneWidget);
      expect(find.byIcon(Icons.error_outline), findsWidgets);

      // Fix it with the date picker; the error and the banner go, and Next works.
      await tester.tap(find.byKey(const Key('tpl-input-dateOfLoss')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(find.text('This field is required.'), findsNothing);
      expect(find.text('1 field needs attention'), findsNothing);
      await next(tester);
      expect(find.text('Step 3 of 4 · Signing'), findsOneWidget);
    },
  );

  testWidgets('legal age takes digits only', (WidgetTester tester) async {
    final TemplatesHarness h = TemplatesHarness();
    await h.pump(tester, loss());
    await type(tester, 'legalAge', '3x5');
    expect(
      tester
          .widget<EditableText>(
            find.descendant(
              of: find.byKey(const Key('tpl-input-legalAge')),
              matching: find.byType(EditableText),
            ),
          )
          .controller
          .text,
      '35',
    );
  });

  testWidgets('typing autosaves a draft to the phone and the status follows', (
    WidgetTester tester,
  ) async {
    final TemplatesHarness h = TemplatesHarness();
    await h.pump(tester, loss());
    await type(tester, 'city', 'Manila');
    expect(find.text('Saving…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    expect(find.text('Saved on this phone'), findsOneWidget);
    expect((await h.store.load('affidavit-of-loss'))?.values['city'], 'Manila');
  });

  testWidgets('a restored draft says so, and Undo starts a blank form', (
    WidgetTester tester,
  ) async {
    final TemplatesHarness h = TemplatesHarness();
    await h.pump(
      tester,
      loss(
        restored: true,
        initial: <String, dynamic>{
          ...affidavitOfLossSpec().defaults(),
          'city': 'Cebu',
        },
      ),
    );
    expect(find.text('Draft restored'), findsOneWidget);
    await tester.tap(find.text('Undo'));
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<EditableText>(
            find.descendant(
              of: find.byKey(const Key('tpl-input-city')),
              matching: find.byType(EditableText),
            ),
          )
          .controller
          .text,
      '',
    );
  });

  testWidgets('Clear all fields asks first, then blanks every answer', (
    WidgetTester tester,
  ) async {
    final TemplatesHarness h = TemplatesHarness();
    await h.pump(
      tester,
      loss(
        initial: <String, dynamic>{
          ...affidavitOfLossSpec().defaults(),
          'city': 'Cebu',
        },
      ),
    );
    await tester.tap(find.byKey(const Key('tpl-menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Clear all fields'));
    await tester.pumpAndSettle();
    expect(find.text('Clear all fields?'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<EditableText>(
            find.descendant(
              of: find.byKey(const Key('tpl-input-city')),
              matching: find.byType(EditableText),
            ),
          )
          .controller
          .text,
      'Cebu',
    );

    await tester.tap(find.byKey(const Key('tpl-menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Clear all fields'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('tpl-confirm')));
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<EditableText>(
            find.descendant(
              of: find.byKey(const Key('tpl-input-city')),
              matching: find.byType(EditableText),
            ),
          )
          .controller
          .text,
      '',
    );
  });

  testWidgets('leaving asks, keeps the draft, and goes back on Leave', (
    WidgetTester tester,
  ) async {
    final TemplatesHarness h = TemplatesHarness();
    await h.pump(
      tester,
      Builder(
        builder: (BuildContext c) => Scaffold(
          body: TextButton(
            onPressed: () => Navigator.of(
              c,
            ).push<void>(MaterialPageRoute<void>(builder: (_) => loss())),
            child: const Text('open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await type(tester, 'city', 'Cebu');

    await tester.tap(find.byKey(const Key('tpl-fill-back')));
    await tester.pumpAndSettle();
    expect(find.text('Leave this document?'), findsOneWidget);
    expect(find.text('Your draft stays on this phone.'), findsOneWidget);
    await tester.tap(find.text('Keep editing'));
    await tester.pumpAndSettle();
    expect(find.text('Affidavit of Loss'), findsOneWidget);

    await tester.tap(find.byKey(const Key('tpl-fill-back')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('tpl-confirm')));
    await tester.pumpAndSettle();
    expect(find.text('open'), findsOneWidget);
    expect((await h.store.load('affidavit-of-loss'))?.values['city'], 'Cebu');
  });

  testWidgets(
    'a Saved document with edits asks Save / Don\'t save / Cancel; Save updates it on the server',
    (WidgetTester tester) async {
      final SavedDocument doc = SavedDocument(
        id: 'sd-9',
        templateId: 'affidavit-of-loss',
        title: 'Lost license',
        data: <String, dynamic>{
          ...affidavitOfLossSpec().defaults(),
          'city': 'Cebu',
        },
        updatedAt: DateTime(2026, 12, 1),
      );
      final FakeTemplatesClient client = FakeTemplatesClient()
        ..saved = <SavedDocument>[doc];
      final TemplatesHarness h = TemplatesHarness(client: client);
      await h.pump(
        tester,
        Builder(
          builder: (BuildContext c) => Scaffold(
            body: TextButton(
              onPressed: () => Navigator.of(c).push<void>(
                MaterialPageRoute<void>(
                  builder: (_) => loss(saved: doc, initial: doc.data),
                ),
              ),
              child: const Text('open'),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      expect(find.text('Lost license'), findsOneWidget);
      expect(find.text('All changes saved'), findsOneWidget);

      await type(tester, 'city', 'Davao');
      expect(find.text('Unsaved changes'), findsOneWidget);
      await tester.tap(find.byKey(const Key('tpl-fill-back')));
      await tester.pumpAndSettle();
      expect(find.text('Save changes before leaving?'), findsOneWidget);
      await tester.tap(find.byKey(const Key('tpl-leave-save')));
      await tester.pumpAndSettle();
      expect(client.calls, contains('updateSaved:sd-9::data'));
      expect(find.text('open'), findsOneWidget);
      // The working draft of the template was not touched by editing a saved document.
      expect(await h.store.load('affidavit-of-loss'), isNull);
    },
  );

  testWidgets(
    'the last step previews; the preview shows filled and empty blanks and counts the empty ones',
    (WidgetTester tester) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(
        tester,
        loss(
          initial: <String, dynamic>{
            ...affidavitOfLossSpec().defaults(),
            'affiantName': 'Juan Sample',
            'dateOfLoss': '2026-06-01',
          },
          // Open at the last step.
        ),
      );
      for (int i = 0; i < 3; i++) {
        await next(tester);
      }
      expect(find.text('Preview'), findsWidgets);
      await tester.tap(find.byKey(const Key('tpl-next')));
      await tester.pumpAndSettle();

      expect(findRich('AFFIDAVIT OF LOSS'), findsOneWidget);
      expect(findRich('Juan Sample'), findsWidgets);
      expect(findRich('1st of June, 2026'), findsOneWidget);
      expect(find.textContaining('still empty'), findsOneWidget);
      expect(find.textContaining('Tap a highlighted blank'), findsOneWidget);
    },
  );

  testWidgets(
    'tapping an empty field in the preview list jumps to that field on its step',
    (WidgetTester tester) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, loss());
      await tester.tap(find.byKey(const Key('tpl-preview')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('tpl-empty-banner')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('tpl-empty-reportingTo')));
      await tester.pumpAndSettle();
      // Back on the form, on the step that holds "Reporting to" (Lost item).
      expect(find.text('Step 2 of 4 · Lost item'), findsOneWidget);
      expect(find.byKey(const Key('tpl-input-reportingTo')), findsOneWidget);
    },
  );

  group('repeatable groups: sellers in the deed', () {
    Widget deed() => TemplateFillScreen(
      info: templateInfo('deed-of-absolute-sale')!,
      spec: deedOfAbsoluteSaleSpec(),
    );

    testWidgets(
      'Add seller, the spouse field for a married seller, Remove asks to confirm',
      (WidgetTester tester) async {
        final TemplatesHarness h = TemplatesHarness();
        await h.pump(tester, deed());
        // Execution step: REN needs no place field.
        expect(find.byKey(const Key('tpl-input-executionPlace')), findsNothing);
        await next(tester);
        expect(find.text('Step 2 of 5 · Sellers'), findsOneWidget);
        expect(find.text('Seller 1'), findsOneWidget);
        expect(find.byKey(const Key('tpl-remove-sellers-0')), findsNothing);
        expect(
          find.byKey(const Key('tpl-input-sellers.0.spouseName')),
          findsNothing,
        );

        await tester.tap(find.byKey(const Key('tpl-add-sellers')));
        await tester.pumpAndSettle();
        expect(find.text('Seller 2'), findsOneWidget);
        // With several sellers the pronoun choice is gone (they always read "their").
        expect(find.byKey(const Key('tpl-input-sellerPronoun')), findsNothing);

        await tester.tap(
          find.byKey(const Key('tpl-input-sellers.1.civilStatus')),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('tpl-option-married')));
        await tester.pumpAndSettle();
        expect(
          find.byKey(const Key('tpl-input-sellers.1.spouseName')),
          findsOneWidget,
        );

        await tester.tap(find.byKey(const Key('tpl-remove-sellers-1')));
        await tester.pumpAndSettle();
        expect(find.text('Remove this entry?'), findsOneWidget);
        await tester.tap(find.byKey(const Key('tpl-confirm')));
        await tester.pumpAndSettle();
        expect(find.text('Seller 2'), findsNothing);
        expect(
          find.byKey(const Key('tpl-input-sellerPronoun')),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'a seller\'s required fields block Next with the per-item error keys',
      (WidgetTester tester) async {
        final TemplatesHarness h = TemplatesHarness();
        await h.pump(tester, deed());
        await next(tester);
        await next(tester);
        expect(find.text('Step 2 of 5 · Sellers'), findsOneWidget);
        expect(find.text('2 fields need attention'), findsOneWidget);
        await type(tester, 'sellers.0.name', 'Ana Cruz');
        await type(tester, 'sellers.0.address', 'Cebu');
        await next(tester);
        expect(find.text('Step 3 of 5 · Buyers'), findsOneWidget);
      },
    );

    testWidgets('price figures group as typed and the words fill in', (
      WidgetTester tester,
    ) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, deed());
      // Jump straight to the property step with valid parties.
      final Values v = deedOfAbsoluteSaleSpec().defaults();
      for (final String l in <String>['sellers', 'buyers']) {
        (v[l] as List<dynamic>)[0] = <String, String>{
          'name': 'A B',
          'citizenship': 'Filipino',
          'civilStatus': 'single',
          'spouseName': '',
          'address': 'X',
        };
      }
      await h.pump(
        tester,
        TemplateFillScreen(
          info: templateInfo('deed-of-absolute-sale')!,
          spec: deedOfAbsoluteSaleSpec(),
          initial: v,
          step: 3,
        ),
      );
      await type(tester, 'priceInFigures', '4200000');
      expect(
        tester
            .widget<EditableText>(
              find.descendant(
                of: find.byKey(const Key('tpl-input-priceInFigures')),
                matching: find.byType(EditableText),
              ),
            )
            .controller
            .text,
        '4,200,000',
      );
      expect(
        tester
            .widget<EditableText>(
              find.descendant(
                of: find.byKey(const Key('tpl-input-priceInWords')),
                matching: find.byType(EditableText),
              ),
            )
            .controller
            .text,
        'FOUR MILLION TWO HUNDRED THOUSAND PESOS',
      );
    });
  });
}
