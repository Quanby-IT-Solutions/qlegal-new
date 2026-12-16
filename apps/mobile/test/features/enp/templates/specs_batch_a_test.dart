import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_desistance_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_discrepancy_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/judicial_affidavit_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/omnibus_sworn_statement_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/sworn_affidavit_name_discrepancy_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

import 'spec_checks.dart';

void main() {
  checkTemplateSpec('affidavit-of-discrepancy', affidavitOfDiscrepancySpec);
  checkTemplateSpec(
    'sworn-affidavit-name-discrepancy',
    swornAffidavitNameDiscrepancySpec,
  );
  checkTemplateSpec('judicial-affidavit', judicialAffidavitSpec);
  checkTemplateSpec('affidavit-of-desistance', affidavitOfDesistanceSpec);
  checkTemplateSpec('omnibus-sworn-statement', omnibusSwornStatementSpec);

  group('affidavit of discrepancy wording', () {
    test('married affiant names the spouse; documents are numbered', () {
      final TemplateSpec spec = affidavitOfDiscrepancySpec();
      final Values v = spec.defaults();
      expect(
        plainText(spec.document(v)),
        contains('Filipino, single of legal age'),
      );
      v['civilStatus'] = 'married';
      v['spouseName'] = 'Maria Cruz';
      v['discrepancyType'] = 'first name';
      (v['documents'] as List<dynamic>).add(<String, String>{
        'type': 'Passport',
        'issuedOn': '',
        'issuedAt': '',
        'valueShown': 'Juan',
      });
      final String text = plainText(spec.document(v));
      expect(text, contains('single/married to Maria Cruz'));
      expect(text, contains('indicates my first name as'));
      expect(text, contains('4)  Both names/documents pertain'));
      expect(text, contains('my first name is indicated as Juan.'));
    });
  });

  group('name discrepancy wording', () {
    test('explanations shift the numbering of the closing items', () {
      final TemplateSpec spec = swornAffidavitNameDiscrepancySpec();
      final Values v = spec.defaults();
      v['companyName'] = 'ABC Corp';
      v['explanations'] = <String>['First reason', 'Second reason'];
      final String text = plainText(spec.document(v));
      expect(
        text,
        contains('When I/He/She received the ABC Corp Stock Certificate'),
      );
      expect(text, contains('3.  Second reason'));
      expect(text, contains('4.  I am executing this Affidavit'));
      expect(text, contains('5.  I hereby further agree'));
    });
  });

  group('judicial affidavit wording', () {
    test('witness name fills the title and the attestation', () {
      final TemplateSpec spec = judicialAffidavitSpec();
      final Values v = spec.defaults();
      v['witnessName'] = 'Ana Reyes';
      final String text = plainText(spec.document(v));
      expect(text, contains('JUDICIAL AFFIDAVIT OF Ana Reyes'));
      expect(text, contains('I personally examined the witness, Ana Reyes.'));
      expect(text, contains('Q1: [Question]'));
    });
  });

  group('affidavit of desistance wording', () {
    test('keeps the web paragraphs and fills the case', () {
      final TemplateSpec spec = affidavitOfDesistanceSpec();
      final Values v = spec.defaults();
      v['respondentName'] = 'Pedro Santos';
      final String text = plainText(spec.document(v));
      expect(
        text,
        contains(
          'Republic Act 10591 and Attempted Murder against Pedro Santos',
        ),
      );
      expect(
        text,
        contains('5. That I likewise request the Regional Trial Court'),
      );
    });
  });

  group('omnibus wording', () {
    test('unchecked clause options leave the document', () {
      final TemplateSpec spec = omnibusSwornStatementSpec();
      final Values v = spec.defaults();
      v['bidderName'] = 'XYZ Builders';
      expect(
        plainText(spec.document(v)),
        contains('I am the sole proprietor of XYZ Builders'),
      );
      v['showClause1SoleProprietorship'] = false;
      final String text = plainText(spec.document(v));
      expect(text, isNot(contains('I am the sole proprietor of')));
      expect(text, contains('XYZ Builders is not blacklisted'));
    });
  });
}
