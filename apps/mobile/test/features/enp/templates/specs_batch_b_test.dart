import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_undertaking_psa_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_undertaking_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/affidavit_of_undertaking_with_minor_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/petition_voluntary_confinement_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/verification_forum_shopping_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

import 'spec_checks.dart';

String _text(TemplateSpec s, Values v) => plainText(s.document(v));

void main() {
  checkTemplateSpec('affidavit-of-undertaking', affidavitOfUndertakingSpec);
  checkTemplateSpec(
    'affidavit-of-undertaking-with-minor',
    affidavitOfUndertakingWithMinorSpec,
  );
  checkTemplateSpec(
    'affidavit-of-undertaking-psa-birth-marriage-certificate',
    affidavitOfUndertakingPsaBirthMarriageCertificateSpec,
  );
  checkTemplateSpec(
    'verification-and-certification-against-forum-shopping',
    verificationAndCertificationAgainstForumShoppingSpec,
  );
  checkTemplateSpec(
    'petition-for-voluntary-confinement-treatment',
    petitionForVoluntaryConfinementTreatmentSpec,
  );

  group('wording', () {
    test('undertaking: occupants and spouse are conditional', () {
      final TemplateSpec s = affidavitOfUndertakingSpec();
      final Values v = s.defaults();
      v['affiantName'] = 'Juan Cruz';
      v['spouseName'] = 'Maria Cruz';
      v['personNames'] = <String>['Pedro Reyes'];
      expect(_text(s, v), contains('Juan Cruz'));
      expect(_text(s, v), isNot(contains('Maria Cruz')));
      expect(_text(s, v), isNot(contains('Pedro Reyes')));
      v['civilStatus'] = 'married';
      v['personsMode'] = 'with-persons';
      (v['paymentRows'] as List<Map<String, String>>)[0]['amount'] =
          'PHP 10,000';
      final String text = _text(s, v);
      expect(text, contains('married to Maria Cruz'));
      expect(text, contains('Pedro Reyes'));
      expect(text, contains('[ x ]'));
      expect(text, contains('PHP 10,000'));
    });

    test('with minor: companions share a status or list it each', () {
      final TemplateSpec s = affidavitOfUndertakingWithMinorSpec();
      final Values v = s.defaults();
      final List<Map<String, String>> lines =
          v['companionLines'] as List<Map<String, String>>;
      lines[0]['name'] = 'Ana Lim';
      lines.add(<String, String>{'name': 'Ben Lim', 'civilStatus': 'single'});
      expect(_text(s, v), contains('Ana Lim and Ben Lim, single'));
      lines[1]['civilStatus'] = 'married';
      expect(_text(s, v), contains('Ana Lim, single and Ben Lim, married'));
      expect(_text(s, v), contains('Philippines'));
    });

    test('psa: correction table follows the checkbox or filled rows', () {
      final TemplateSpec s =
          affidavitOfUndertakingPsaBirthMarriageCertificateSpec();
      final Values v = s.defaults();
      v['affiantGivenName'] = 'Ana';
      v['affiantSurname'] = 'Lim';
      expect(_text(s, v), contains('I, Ana Lim [Lim, Ana,'));
      expect(_text(s, v), isNot(contains('Category  |')));
      v['needsCorrectionEntries'] = true;
      expect(_text(s, v), contains('Category  |'));
      v['needsCorrectionEntries'] = false;
      (v['correctionRows'] as List<Map<String, String>>)[0]['category'] =
          'First Name';
      expect(_text(s, v), contains('First Name'));
    });

    test('forum shopping: defaults print and the city fills both lines', () {
      final TemplateSpec s =
          verificationAndCertificationAgainstForumShoppingSpec();
      final Values v = s.defaults();
      v['affiantName'] = 'Rosa Diaz';
      final String text = _text(s, v);
      expect(text, contains('Rosa Diaz'));
      expect(text, contains('Quezon City......................)S.S.'));
      expect(text, contains('I am the complainant'));
    });

    test('petition: dependent name and director fill the document', () {
      final TemplateSpec s = petitionForVoluntaryConfinementTreatmentSpec();
      final Values v = s.defaults();
      v['drugDependentName'] = 'Carlo Tan';
      v['branch'] = '88';
      final String text = _text(s, v);
      expect(text, contains('Carlo Tan'));
      expect(text, contains('Branch 88'));
      expect(text, contains('Undersecretary EDGAR C. GALVANTE'));
    });
  });
}
