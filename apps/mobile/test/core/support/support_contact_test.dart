import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/support/support_contact.dart';

/// FR-SUP-02 / NFR-OFF-04 — the hotline, while Annex E open item #9 is open.
void main() {
  group('open item #9 — nothing is invented', () {
    test('the shipped configuration has no number', () {
      // The load-bearing assertion of this ticket's gate handling. If this ever passes a
      // real number without #9 being answered in `open-items.md`, someone assumed a value.
      final SupportContact contact = SupportContact.fromConfig();

      expect(contact.hotline, isEmpty);
      expect(contact.isConfigured, isFalse);
      expect(contact.dialUri, isNull);
    });

    test('an unconfigured hotline produces no dial intent at all', () {
      const SupportContact contact = SupportContact(hotline: '', hours: '');

      expect(contact.isConfigured, isFalse);
      expect(contact.hasHours, isFalse);
      // Not `tel:` with an empty path — nothing. A dialler opening blank is a failure the
      // user experiences as the app being broken at the moment they needed help.
      expect(contact.dialUri, isNull);
    });

    test('whitespace is not a configuration', () {
      const SupportContact contact = SupportContact(hotline: '   ', hours: ' ');

      expect(contact.isConfigured, isFalse);
      expect(contact.hasHours, isFalse);
    });
  });

  group('once #9 is answered — the behaviour that is already built', () {
    test('the display form dials correctly', () {
      // The Client will supply a display form. `(02) 8888 1234` must dial `0288881234`,
      // and the annex shows exactly that shape.
      const SupportContact contact = SupportContact(
        hotline: '(02) 8888 1234',
        hours: 'Mon - Fri, 8AM - 5PM',
      );

      expect(contact.isConfigured, isTrue);
      expect(contact.hasHours, isTrue);
      expect(contact.dialUri, Uri(scheme: 'tel', path: '0288881234'));
    });

    test('an international form keeps its plus', () {
      const SupportContact contact = SupportContact(
        hotline: '+63 2 8888 1234',
        hours: '',
      );

      expect(contact.dialUri.toString(), 'tel:+63288881234');
    });

    test('a number with no digits is refused rather than dialled', () {
      const SupportContact contact = SupportContact(hotline: '---', hours: '');

      expect(contact.isConfigured, isTrue, reason: 'it is non-empty');
      expect(
        contact.dialUri,
        isNull,
        reason: 'but there is nothing to dial, so no intent is produced',
      );
    });

    test('the hours are optional independently of the number', () {
      const SupportContact contact = SupportContact(
        hotline: '(02) 8888 1234',
        hours: '',
      );

      expect(contact.isConfigured, isTrue);
      expect(contact.hasHours, isFalse);
    });
  });
}
