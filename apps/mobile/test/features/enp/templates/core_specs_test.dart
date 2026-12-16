import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_loss_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_absolute_sale_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/special_power_of_attorney_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_amounts.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

import 'spec_checks.dart';

void main() {
  checkTemplateSpec('affidavit-of-loss', affidavitOfLossSpec);
  checkTemplateSpec('special-power-of-attorney', specialPowerOfAttorneySpec);
  checkTemplateSpec('deed-of-absolute-sale', deedOfAbsoluteSaleSpec);
  checkTemplateSpec(
    'deed-of-absolute-sale-land',
    () => deedOfAbsoluteSaleSpec(land: true),
  );

  group('amounts', () {
    test('peso amount in words, as the deed prints it', () {
      expect(
        pesoAmountInWords('650000.2'),
        'SIX HUNDRED FIFTY THOUSAND PESOS AND TWENTY CENTAVOS',
      );
      expect(
        pesoAmountInWords('4,200,000'),
        'FOUR MILLION TWO HUNDRED THOUSAND PESOS',
      );
      expect(pesoAmountInWords('1'), 'ONE PESO');
      expect(wholeNumberInWords('1,250'), 'ONE THOUSAND TWO HUNDRED FIFTY');
      expect(wholeNumberInWords('abc'), '');
    });
    test('typing is cleaned and grouped', () {
      expect(sanitizePesoAmountInput('1234567.891'), '1,234,567.89');
      expect(sanitizePesoAmountInput('12a'), '12');
      expect(formatPesoAmount('650000.5'), '650,000.50');
      expect(pesoAmountLabel('650000.5'), 'PHP 650,000.50');
    });
    test('dates read both ways', () {
      expect(formatDeedDate(DateTime(2026, 8, 18)), '18th day of August, 2026');
      expect(parseDeedDate('18th day of August, 2026'), DateTime(2026, 8, 18));
      expect(parseIsoDate('2026-02-30'), isNull);
      expect(formatLossDate(DateTime(2026, 6, 1)), '1st of June, 2026');
    });
  });

  group('deed wording', () {
    test(
      'several sellers read in the plural; a married seller names the spouse',
      () {
        final Values v = deedOfAbsoluteSaleSpec().defaults();
        (v['sellers'] as List<Map<String, String>>).add(<String, String>{
          'name': 'Ana Cruz',
          'citizenship': 'Filipino',
          'civilStatus': 'married',
          'spouseName': 'Ben Cruz',
          'address': 'Cebu',
        });
        final String text = plainText(deedOfAbsoluteSaleSpec().document(v));
        expect(text, contains('SELLERS'));
        expect(text, contains('married to BEN CRUZ'));
        expect(text, contains('WITH MY MARITAL CONSENT'));
      },
    );
    test('the land variant adds the margin-signature note', () {
      final Values v = deedOfAbsoluteSaleSpec(land: true).defaults();
      expect(
        plainText(deedOfAbsoluteSaleSpec(land: true).document(v)),
        contains('Margin signatures'),
      );
    });
  });
}
