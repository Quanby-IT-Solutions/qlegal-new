import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/enp/presentation/templates/enp_templates_screen.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_loss_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_fill_screen.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';

import 'fakes.dart';
import 'harness.dart';

/// Spec §4.6: My templates + upload, Saved, and the Save and use sheet.
void main() {
  PersonalTemplate personal(String id, String title) => PersonalTemplate(
    id: id,
    title: title,
    description: 'desc',
    updatedAt: DateTime(2026, 12, 1),
  );

  Future<void> openTab(WidgetTester t, String tab) async {
    await t.tap(find.byKey(Key('tpl-seg-$tab')));
    await t.pumpAndSettle();
  }

  group('My templates', () {
    testWidgets('empty state offers Upload Word document and Blank document', (
      WidgetTester tester,
    ) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, const EnpTemplatesScreen());
      await openTab(tester, 'mine');
      expect(
        find.text(
          'No templates yet. Upload a Word document or start a blank one.',
        ),
        findsOneWidget,
      );
      expect(find.byKey(const Key('tpl-empty-upload')), findsOneWidget);
      expect(find.byKey(const Key('tpl-empty-blank')), findsOneWidget);
    });

    testWidgets(
      'Blank document names it, creates it on the server, and opens it',
      (WidgetTester tester) async {
        final TemplatesHarness h = TemplatesHarness();
        await h.pump(tester, const EnpTemplatesScreen());
        await openTab(tester, 'mine');
        await tester.tap(find.byKey(const Key('tpl-empty-blank')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('tpl-title-confirm')));
        await tester.pumpAndSettle();
        expect(
          find.text('Enter a title.'),
          findsOneWidget,
        ); // empty title refused
        await tester.enterText(
          find.byKey(const Key('tpl-title-input')),
          'Service agreement',
        );
        await tester.tap(find.byKey(const Key('tpl-title-confirm')));
        await tester.pumpAndSettle();
        expect(h.client.calls, contains('createBlank:Service agreement'));
        expect(find.text('Service agreement'), findsWidgets);
        expect(find.byKey(const Key('tpl-viewer-text')), findsOneWidget);
      },
    );

    testWidgets(
      'a row opens the document as readable text; formatting stays on the web',
      (WidgetTester tester) async {
        final FakeTemplatesClient client = FakeTemplatesClient()
          ..personal = <PersonalTemplate>[personal('p1', 'My lease')];
        final TemplatesHarness h = TemplatesHarness(client: client);
        await h.pump(tester, const EnpTemplatesScreen());
        await openTab(tester, 'mine');
        await tester.tap(find.byKey(const Key('tpl-mine-p1')));
        await tester.pumpAndSettle();
        expect(client.calls, contains('getPersonal:p1'));
        expect(
          tester
              .widget<SelectableText>(find.byKey(const Key('tpl-viewer-text')))
              .data,
          'Hello world',
        );
        expect(find.textContaining('happens on the web'), findsOneWidget);
      },
    );

    testWidgets('Rename and Delete go to the server after their dialogs', (
      WidgetTester tester,
    ) async {
      final FakeTemplatesClient client = FakeTemplatesClient()
        ..personal = <PersonalTemplate>[personal('p1', 'My lease')];
      final TemplatesHarness h = TemplatesHarness(client: client);
      await h.pump(tester, const EnpTemplatesScreen());
      await openTab(tester, 'mine');

      await tester.tap(find.byKey(const Key('tpl-mine-menu-p1')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Rename'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('tpl-title-input')),
        'Lease v2',
      );
      await tester.tap(find.byKey(const Key('tpl-title-confirm')));
      await tester.pumpAndSettle();
      expect(client.calls, contains('updatePersonal:p1:Lease v2'));
      expect(find.text('Lease v2'), findsOneWidget);

      await tester.tap(find.byKey(const Key('tpl-mine-menu-p1')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete'));
      await tester.pumpAndSettle();
      expect(find.text('Delete "Lease v2"?'), findsOneWidget);
      expect(find.text("This can't be undone."), findsOneWidget);
      await tester.tap(find.byKey(const Key('tpl-confirm')));
      await tester.pumpAndSettle();
      expect(client.calls, contains('deletePersonal:p1'));
      expect(find.text('Lease v2'), findsNothing);
    });

    testWidgets(
      'Upload: a .doc is refused, a .docx uploads with its title and description',
      (WidgetTester tester) async {
        final TemplatesHarness h = TemplatesHarness();
        await h.pump(tester, const EnpTemplatesScreen());

        await tester.tap(find.byKey(const Key('tpl-upload')));
        await tester.pumpAndSettle();
        expect(find.text('Upload Word template'), findsWidgets);

        // Nothing chosen yet.
        await tester.tap(find.byKey(const Key('tpl-upload-submit')));
        await tester.pumpAndSettle();
        expect(find.text('Choose a Word document first.'), findsOneWidget);

        h.pick = (name: 'old.doc', bytes: Uint8List(10));
        await tester.tap(find.byKey(const Key('tpl-pick-docx')));
        await tester.pumpAndSettle();
        expect(
          find.textContaining("Old .doc files aren't supported"),
          findsOneWidget,
        );

        h.pick = (
          name: 'Deed_of_Sale-final.docx',
          bytes: Uint8List.fromList(<int>[1, 2, 3]),
        );
        await tester.tap(find.byKey(const Key('tpl-pick-docx')));
        await tester.pumpAndSettle();
        expect(find.text('Deed_of_Sale-final.docx'), findsOneWidget);
        expect(
          tester
              .widget<TextField>(find.byKey(const Key('tpl-upload-title')))
              .controller!
              .text,
          'Deed of Sale-final',
        );
        await tester.enterText(
          find.byKey(const Key('tpl-upload-desc')),
          'Template for sales',
        );
        await tester.tap(find.byKey(const Key('tpl-upload-submit')));
        await tester.pumpAndSettle();

        expect(
          h.client.calls,
          contains(
            'createFromDocx:Deed of Sale-final:Deed_of_Sale-final.docx:Template for sales',
          ),
        );
        expect(h.client.lastUpload, <int>[1, 2, 3]);
      },
    );

    testWidgets('a failed upload keeps the sheet with the server message', (
      WidgetTester tester,
    ) async {
      final FakeTemplatesClient client = FakeTemplatesClient()
        ..failWith = StateError('boom');
      final TemplatesHarness h = TemplatesHarness(client: client);
      h.pick = (name: 'a.docx', bytes: Uint8List(4));
      await h.pump(tester, const EnpTemplatesScreen());
      await tester.tap(find.byKey(const Key('tpl-upload')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('tpl-pick-docx')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('tpl-upload-submit')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('tpl-upload-error')), findsOneWidget);
      expect(find.byKey(const Key('tpl-upload-submit')), findsOneWidget);
    });

    testWidgets('a load failure shows the error view with Retry', (
      WidgetTester tester,
    ) async {
      final FakeTemplatesClient client = FakeTemplatesClient()
        ..failWith = StateError('down');
      final TemplatesHarness h = TemplatesHarness(client: client);
      await h.pump(tester, const EnpTemplatesScreen());
      await openTab(tester, 'mine');
      expect(find.byKey(const Key('tpl-list-error')), findsOneWidget);
    });
  });

  group('Saved', () {
    SavedDocument saved(String id, {String templateId = 'affidavit-of-loss'}) =>
        SavedDocument(
          id: id,
          templateId: templateId,
          title: 'Doc $id',
          data: <String, dynamic>{
            ...affidavitOfLossSpec().defaults(),
            'city': 'Cebu',
          },
          updatedAt: DateTime(2026, 12, 2),
        );

    testWidgets('lists with the slot count, empty state when none', (
      WidgetTester tester,
    ) async {
      final TemplatesHarness h = TemplatesHarness();
      await h.pump(tester, const EnpTemplatesScreen());
      await openTab(tester, 'saved');
      expect(find.byKey(const Key('tpl-empty-text')), findsOneWidget);
      expect(find.text('0 of 5 used'), findsOneWidget);
    });

    testWidgets(
      'a row opens the saved copy in the fill-in; Rename and Delete reach the server',
      (WidgetTester tester) async {
        final FakeTemplatesClient client = FakeTemplatesClient()
          ..saved = <SavedDocument>[saved('a'), saved('b')];
        final TemplatesHarness h = TemplatesHarness(client: client);
        await h.pump(tester, const EnpTemplatesScreen());
        await openTab(tester, 'saved');
        expect(find.text('2 of 5 used'), findsOneWidget);

        await tester.tap(find.byKey(const Key('tpl-saved-menu-b')));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Rename'));
        await tester.pumpAndSettle();
        await tester.enterText(
          find.byKey(const Key('tpl-title-input')),
          'Renamed',
        );
        await tester.tap(find.byKey(const Key('tpl-title-confirm')));
        await tester.pumpAndSettle();
        expect(client.calls, contains('updateSaved:b:Renamed'));

        await tester.tap(find.byKey(const Key('tpl-saved-menu-b')));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Delete'));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('tpl-confirm')));
        await tester.pumpAndSettle();
        expect(client.calls, contains('deleteSaved:b'));

        await tester.tap(find.byKey(const Key('tpl-saved-a')));
        await tester.pumpAndSettle();
        expect(find.byType(TemplateFillScreen), findsOneWidget);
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
      },
    );
  });

  group('Save and use sheet', () {
    Future<void> openSheet(
      WidgetTester tester,
      TemplatesHarness h, {
      Map<String, dynamic>? values,
    }) async {
      await h.pump(
        tester,
        TemplateFillScreen(
          info: templateInfo('affidavit-of-loss')!,
          spec: affidavitOfLossSpec(),
          initial: <String, dynamic>{
            ...affidavitOfLossSpec().defaults(),
            'affiantName': 'Juan Sample',
            ...?values,
          },
        ),
      );
      await tester.tap(find.byKey(const Key('tpl-preview')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('tpl-save-use')));
      await tester.pumpAndSettle();
    }

    testWidgets(
      'lists the four actions; PDF and DOCX are disabled with the reason',
      (WidgetTester tester) async {
        final TemplatesHarness h = TemplatesHarness();
        await openSheet(tester, h);
        expect(find.text('Save and use'), findsWidgets);
        expect(find.text('Save to Saved documents'), findsOneWidget);
        expect(find.text('Export PDF'), findsOneWidget);
        expect(find.text('Export DOCX'), findsOneWidget);
        expect(find.text('Use in Upload for client'), findsOneWidget);
        expect(find.byKey(const Key('tpl-export-note')), findsOneWidget);
        // Tapping a disabled export does nothing: the sheet stays.
        await tester.tap(find.byKey(const Key('tpl-use-pdf')));
        await tester.pumpAndSettle();
        expect(find.text('Save and use'), findsWidgets);
        expect(
          h.client.calls.where((String c) => c.startsWith('createSaved')),
          isEmpty,
        );
      },
    );

    testWidgets(
      'Save to Saved documents names it and posts the answers to the server',
      (WidgetTester tester) async {
        final TemplatesHarness h = TemplatesHarness();
        await openSheet(tester, h);
        await tester.tap(find.byKey(const Key('tpl-use-save')));
        await tester.pumpAndSettle();
        expect(find.text("Give it a title you'll recognise"), findsOneWidget);
        await tester.enterText(
          find.byKey(const Key('tpl-title-input')),
          'My affidavit',
        );
        await tester.tap(find.byKey(const Key('tpl-title-confirm')));
        await tester.pumpAndSettle();
        expect(
          h.client.calls,
          contains('createSaved:affidavit-of-loss:My affidavit'),
        );
        expect(h.client.lastCreateData!['affiantName'], 'Juan Sample');
        expect(find.text('Saved to Saved documents.'), findsOneWidget);
      },
    );

    testWidgets('all five slots used: Save is disabled with the reason', (
      WidgetTester tester,
    ) async {
      final FakeTemplatesClient client = FakeTemplatesClient()
        ..saved = <SavedDocument>[
          for (int i = 0; i < 5; i++)
            SavedDocument(
              id: 's$i',
              templateId: 'affidavit-of-loss',
              title: 'T$i',
              data: const <String, dynamic>{},
              updatedAt: DateTime(2026),
            ),
        ];
      final TemplatesHarness h = TemplatesHarness(client: client);
      await openSheet(tester, h);
      expect(find.textContaining('All 5 saved slots are used'), findsOneWidget);
      await tester.tap(find.byKey(const Key('tpl-use-save')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('tpl-title-input')), findsNothing);
    });

    testWidgets('a server failure keeps the draft and says so', (
      WidgetTester tester,
    ) async {
      final FakeTemplatesClient client = FakeTemplatesClient()
        ..failWith = StateError('nope');
      // The sheet reads the saved list; give it a working list first, fail the create.
      final TemplatesHarness h = TemplatesHarness(client: client);
      await openSheet(tester, h);
      // listSaved failed -> not a 403, the Save row stays usable.
      await tester.tap(find.byKey(const Key('tpl-use-save')));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('tpl-title-input')), 'X');
      await tester.tap(find.byKey(const Key('tpl-title-confirm')));
      await tester.pumpAndSettle();
      expect(
        find.textContaining(
          'Could not save. Your draft is still on this phone.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('Use in Upload for client navigates to the registered route', (
      WidgetTester tester,
    ) async {
      final TemplatesHarness h = TemplatesHarness();
      await openSheet(tester, h);
      await tester.tap(find.byKey(const Key('tpl-use-upload')));
      await tester.pumpAndSettle();
      expect(h.opened, <String>['/enp-upload-for-client']);
    });
  });
}
