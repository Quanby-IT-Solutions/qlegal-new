import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_loss_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_absolute_sale_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_controller.dart';
import 'package:mobile/features/enp/presentation/templates/template_draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';

import 'fakes.dart';

void main() {
  late MemoryVault vault;
  late TemplateDraftStore store;
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  setUp(() {
    vault = MemoryVault();
    store = memoryDraftStore(vault);
  });

  TemplateFillController loss({Values? initial, int step = 0}) =>
      TemplateFillController(
        spec: affidavitOfLossSpec(),
        store: store,
        l10n: l10n,
        initial: initial,
        step: step,
        autosaveDelay: const Duration(milliseconds: 10),
      );

  TField fieldOf(TemplateSpec s, String key) =>
      s.allFields.firstWhere((TField f) => f.key == key);

  test('digits-only fields drop letters as they are typed', () {
    final TemplateFillController c = loss();
    c.setField(fieldOf(c.spec, 'legalAge'), '3a5');
    expect(c.text('legalAge'), '35');
    c.dispose();
  });

  test(
    'a required field blocks Next and reports its key; fixing it lets Next through',
    () {
      final TemplateFillController c = loss(step: 1);
      expect(c.next(), <String>['dateOfLoss']);
      expect(c.errors['dateOfLoss'], TemplatesStrings.required(l10n));
      expect(c.step, 1);
      c.setField(fieldOf(c.spec, 'dateOfLoss'), '2026-06-01');
      expect(c.errors, isEmpty);
      expect(c.next(), isEmpty);
      expect(c.step, 2);
      c.dispose();
    },
  );

  test('an invalid date is rejected on blur', () {
    final TemplateFillController c = loss(step: 1);
    c.values['dateOfLoss'] = '2026-02-30';
    c.validateKey('dateOfLoss', fieldOf(c.spec, 'dateOfLoss'));
    expect(c.errors['dateOfLoss'], TemplatesStrings.invalidDate(l10n));
    c.dispose();
  });

  test(
    'autosave writes the draft after the debounce, and the draft reads back',
    () async {
      final TemplateFillController c = loss();
      c.setField(fieldOf(c.spec, 'affiantName'), 'Juan Sample');
      expect(c.saveState, DraftSaveState.saving);
      await Future<void>.delayed(const Duration(milliseconds: 60));
      expect(c.saveState, DraftSaveState.saved);
      final TemplateDraft? d = await store.load('affidavit-of-loss');
      expect(d?.values['affiantName'], 'Juan Sample');
      c.dispose();
    },
  );

  test(
    'the draft lives in the draft_ vault namespace the sign-out purge clears',
    () async {
      final TemplateFillController c = loss();
      c.setField(fieldOf(c.spec, 'city'), 'Manila');
      await c.flush();
      expect(vault.data.keys.single, startsWith('draft_'));
      c.dispose();
    },
  );

  test(
    'clear all restores the blank form; restore puts the answers back (undo)',
    () {
      final TemplateFillController c = loss();
      c.setField(fieldOf(c.spec, 'city'), 'Manila');
      final Values before = Map<String, dynamic>.from(c.values);
      c.clearAll();
      expect(c.text('city'), '');
      expect(c.step, 0);
      c.restore(before, 2);
      expect(c.text('city'), 'Manila');
      expect(c.step, 2);
      c.dispose();
    },
  );

  test('a Saved document does not overwrite the working draft', () async {
    final TemplateFillController c = TemplateFillController(
      spec: affidavitOfLossSpec(),
      store: store,
      l10n: l10n,
      savedDocumentId: 'sd-1',
      autosaveDelay: const Duration(milliseconds: 5),
    );
    c.setField(fieldOf(c.spec, 'city'), 'Cebu');
    await c.flush();
    expect(await store.load('affidavit-of-loss'), isNull);
    expect(c.hasServerChanges, isTrue);
    c.markServerSaved();
    expect(c.hasServerChanges, isFalse);
    c.dispose();
  });

  group('repeatable groups and number words (deed)', () {
    TemplateFillController deed() => TemplateFillController(
      spec: deedOfAbsoluteSaleSpec(),
      store: store,
      l10n: l10n,
      autosaveDelay: const Duration(milliseconds: 10),
    );

    test(
      'add and remove sellers within min/max; removing clears that group\'s errors',
      () {
        final TemplateFillController c = deed();
        final TGroup sellers = c.spec.steps[1].sections.first.items
            .whereType<TGroup>()
            .first;
        c.addItem(sellers);
        expect(gv(c.values, 'sellers'), hasLength(2));
        c.removeItem(sellers, 1);
        c.removeItem(sellers, 0); // min 1: refused
        expect(gv(c.values, 'sellers'), hasLength(1));
        c.dispose();
      },
    );

    test(
      'a party\'s required fields are validated per item with their own keys',
      () {
        final TemplateFillController c = deed();
        c.goTo(1);
        final List<String> bad = c.validateStep(1);
        expect(bad, contains('sellers.0.name'));
        expect(bad, contains('sellers.0.address'));
        expect(c.stepOfKey('sellers.0.name'), 1);
        c.dispose();
      },
    );

    test('the spouse field appears only for a married party', () {
      final TemplateFillController c = deed();
      final TGroup sellers = c.spec.steps[1].sections.first.items
          .whereType<TGroup>()
          .first;
      final TField spouse = sellers.fields.firstWhere(
        (TField f) => f.key == 'spouseName',
      );
      expect(
        spouse.visible!(<String, dynamic>{'civilStatus': 'single'}),
        isFalse,
      );
      expect(
        spouse.visible!(<String, dynamic>{'civilStatus': 'married'}),
        isTrue,
      );
      c.dispose();
    });

    test('price figures group, and fill the words as typed', () {
      final TemplateFillController c = deed();
      c.setField(fieldOf(c.spec, 'priceInFigures'), '4200000');
      expect(c.text('priceInFigures'), '4,200,000');
      expect(c.text('priceInWords'), 'FOUR MILLION TWO HUNDRED THOUSAND PESOS');
      c.formatPeso(fieldOf(c.spec, 'priceInFigures'));
      expect(c.text('priceInFigures'), '4,200,000.00');
      c.setField(fieldOf(c.spec, 'areaInFigures'), '300');
      expect(c.text('areaInWords'), 'THREE HUNDRED');
      c.dispose();
    });
  });
}
