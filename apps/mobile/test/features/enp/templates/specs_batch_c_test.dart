import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/templates/specs/copy_certification_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/copy_request_verification_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/gsis_board_of_trustees_petition_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/sworn_statement_assets_liabilities_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

import 'spec_checks.dart';

String _text(TemplateSpec s, Values v) => plainText(s.document(v));

void main() {
  checkTemplateSpec(
    'gsis-board-of-trustees-petition',
    gsisBoardOfTrusteesPetitionSpec,
  );
  checkTemplateSpec(
    'sworn-statement-assets-liabilities-net-worth',
    swornStatementAssetsLiabilitiesNetWorthSpec,
  );
  checkTemplateSpec('copy-certification', copyCertificationSpec);
  checkTemplateSpec('copy-request-verification', copyRequestVerificationSpec);

  group('gsis petition wording', () {
    test('keeps the web defaults and prints a filled petitioner', () {
      final spec = gsisBoardOfTrusteesPetitionSpec();
      final Values v = spec.defaults();
      expect(v['subscribedYear'], '2016');
      expect(_text(spec, v), contains('Copy furnished:'));
      v['petitionerName'] = 'Juan Dela Cruz';
      expect(_text(spec, v), contains('Juan Dela Cruz,'));
    });
    test('copy furnished block is hidden when all four lines are empty', () {
      final spec = gsisBoardOfTrusteesPetitionSpec();
      final Values v = spec.defaults();
      for (final String k in <String>[
        'copyFurnishedLabel',
        'copyFurnishedTitle',
        'copyFurnishedOffice',
        'copyFurnishedAddress',
      ]) {
        v[k] = '';
      }
      expect(_text(spec, v), isNot(contains('Copy furnished:')));
    });
  });

  group('sworn statement wording', () {
    test('filing label and a real property row print', () {
      final spec = swornStatementAssetsLiabilitiesNetWorthSpec();
      final Values v = spec.defaults();
      expect(_text(spec, v), contains('Not Applicable'));
      v['filingType'] = 'joint';
      (v['realProperties'] as List<Map<String, String>>)[0]['description'] =
          'Lot 5';
      final String text = _text(spec, v);
      expect(text, contains('Joint Filing'));
      expect(text, contains('Lot 5'));
    });
    test('web default row counts', () {
      final Values v = swornStatementAssetsLiabilitiesNetWorthSpec().defaults();
      expect((v['householdChildren'] as List<dynamic>).length, 4);
      expect((v['realProperties'] as List<dynamic>).length, 2);
    });
  });

  group('copy certification wording', () {
    test('one copy reads in the singular, several in the plural', () {
      final spec = copyCertificationSpec();
      final Values v = spec.defaults();
      v['numberOfCopies'] = '1';
      expect(_text(spec, v), contains('document 1 copy;'));
      v['numberOfCopies'] = '3';
      expect(_text(spec, v), contains('document 3 copies;'));
    });
  });

  group('copy request wording', () {
    test('intro and signatory use the requesting party', () {
      final spec = copyRequestVerificationSpec();
      final Values v = spec.defaults();
      expect(_text(spec, v), contains('[Name of Requesting Party]'));
      v['requestingPartyName'] = 'Ana Cruz';
      v['enpName'] = 'Atty. Ben Lim';
      final String text = _text(spec, v);
      expect(text, contains('I/We, Ana Cruz, respectfully request'));
      expect(text, contains('ANA CRUZ'));
      expect(text, contains('Whether Atty. Ben Lim held a valid'));
    });
  });
}
