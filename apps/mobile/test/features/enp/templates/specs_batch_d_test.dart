import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/templates/specs/contract_of_lease_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/contract_of_services_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_absolute_sale_motor_vehicle_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/deed_of_donation_spec.dart';
import 'package:mobile/features/enp/presentation/templates/specs/real_estate_mortgage_spec.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';

import 'spec_checks.dart';

String _text(TemplateSpec s, Values v) => plainText(s.document(v));

void main() {
  checkTemplateSpec(
    'deed-of-absolute-sale-motor-vehicle',
    deedOfAbsoluteSaleMotorVehicleSpec,
  );
  checkTemplateSpec('deed-of-donation', deedOfDonationSpec);
  checkTemplateSpec('contract-of-lease', contractOfLeaseSpec);
  checkTemplateSpec('real-estate-mortgage', realEstateMortgageSpec);
  checkTemplateSpec('contract-of-services', contractOfServicesSpec);

  group('motor vehicle deed wording', () {
    test('singular reads I/SELLER, several sellers read we/SELLERS', () {
      final TemplateSpec s = deedOfAbsoluteSaleMotorVehicleSpec();
      final Values v = s.defaults();
      expect(
        _text(s, v),
        contains('That I hereby warrant that I am the absolute owner'),
      );
      (v['sellers'] as List<Map<String, String>>).add(<String, String>{
        'name': 'Ana Cruz',
        'civilStatus': 'single',
        'citizenship': 'Filipino',
        'address': 'Cebu',
      });
      final String text = _text(s, v);
      expect(text, contains('That we,'));
      expect(text, contains('"SELLERS"'));
      expect(text, contains('ANA CRUZ'));
    });
    test('a vehicle value and the venue appear', () {
      final TemplateSpec s = deedOfAbsoluteSaleMotorVehicleSpec();
      final Values v = s.defaults()..['vehicleMake'] = 'Toyota';
      expect(_text(s, v), contains('Make: Toyota'));
      expect(_text(s, v), contains('Notario.PH by QLegal'));
      v
        ..['notarizationType'] = 'ien'
        ..['executionPlace'] = 'Cebu City';
      expect(_text(s, v), contains('Cebu City, Philippines'));
    });
  });

  group('deed of donation wording', () {
    test('defaults carry the web purpose and a filled donor appears', () {
      final TemplateSpec s = deedOfDonationSpec();
      final Values v = s.defaults()..['donorName'] = 'Juan Dela Cruz';
      final String text = _text(s, v);
      expect(text, contains('Juan Dela Cruz'));
      expect(text, contains('who is love and affection'));
    });
  });

  group('contract of lease wording', () {
    test('defaults and a filled rent appear', () {
      final TemplateSpec s = contractOfLeaseSpec();
      final Values v = s.defaults()..['monthlyRent'] = 'PHP 15,000';
      final String text = _text(s, v);
      expect(text, contains('monthly rental of PHP 15,000'));
      expect(text, contains('Makati'));
      expect(text, contains('Signature of Lessee'));
    });
  });

  group('real estate mortgage wording', () {
    test('the loan amount prints in both places', () {
      final TemplateSpec s = realEstateMortgageSpec();
      final Values v = s.defaults()..['loanAmountFigures'] = 'PHP 500,000';
      final String text = _text(s, v);
      expect('PHP 500,000'.allMatches(text).length, 2);
      expect(text, contains('REAL ESTATE MORTGAGE'));
    });
  });

  group('contract of services wording', () {
    test('optional clauses appear only when filled', () {
      final TemplateSpec s = contractOfServicesSpec();
      final Values v = s.defaults();
      expect(_text(s, v), isNot(contains('furnish a bond of')));
      v['bondAmount'] = 'PHP 100,000';
      expect(_text(s, v), contains('furnish a bond of PHP 100,000'));
      expect(_text(s, v), contains('at 1.5x rate'));
    });
  });
}
