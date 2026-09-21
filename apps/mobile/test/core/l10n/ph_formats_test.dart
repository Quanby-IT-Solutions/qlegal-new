import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/ph_formats.dart';

/// CLDR separates a time from its AM/PM marker with a narrow no-break space, not an
/// ordinary one. Spelling it out here keeps the expectations honest — and readable.
String at(String time, String marker) =>
    '$time${PhFormats.narrowNoBreakSpace}$marker';

/// NFR-LOC-02 — Asia/Manila, PHP, 12-hour AM/PM.
///
/// Every expectation is computed from UTC+08:00 arithmetic rather than from the machine's
/// own clock, so a formatter that quietly used device-local time fails here on any runner
/// that is not itself in Manila — which is the whole failure mode the requirement guards.
void main() {
  // 26 Aug 2026, 02:30 UTC = 10:30 in Manila. Annex A-2's tracking timeline shows exactly
  // this stamp shape.
  final DateTime morning = DateTime.utc(2026, 8, 26, 2, 30);

  group('NFR-LOC-02 — Asia/Manila', () {
    test('the offset is +08:00', () {
      expect(PhFormats.manilaOffset, const Duration(hours: 8));
      expect(PhFormats.toManila(morning), DateTime.utc(2026, 8, 26, 10, 30));
    });

    test('an instant late in the UTC day is already tomorrow in Manila', () {
      // The negative branch that matters: 26 Aug 17:00 UTC is 27 Aug 01:00 in Manila. A
      // formatter working in UTC — or in a western device timezone — reports the wrong
      // day for a notarial act, which is a fact about a legal document.
      final DateTime evening = DateTime.utc(2026, 8, 26, 17, 0);
      expect(PhFormats.date(evening), 'Aug 27, 2026');
      expect(PhFormats.time(evening), at('1:00', 'AM'));
    });

    test('an instant early in the UTC day is still the same day in Manila', () {
      expect(PhFormats.date(DateTime.utc(2026, 8, 26, 0, 1)), 'Aug 26, 2026');
    });

    test('the device timezone is never consulted', () {
      // `DateTime.now().timeZoneOffset` on the runner is whatever it is; the formatted
      // result must not move with it. Proven by formatting a local-flavoured instant and
      // a UTC one that denote the same moment.
      final DateTime asLocal = morning.toLocal();
      expect(PhFormats.dateTime(asLocal), PhFormats.dateTime(morning));
    });
  });

  group('NFR-LOC-02 — 12-hour time with AM/PM', () {
    test('afternoon renders as PM, never as 24-hour', () {
      final DateTime afternoon = DateTime.utc(
        2026,
        8,
        26,
        6,
        0,
      ); // 14:00 Manila
      expect(PhFormats.time(afternoon), at('2:00', 'PM'));
      expect(PhFormats.time(afternoon), isNot(contains('14')));
    });

    test('midnight and noon are not 0:00 or 12 AM confusions', () {
      expect(
        PhFormats.time(DateTime.utc(2026, 8, 25, 16, 0)),
        at('12:00', 'AM'),
      );
      expect(
        PhFormats.time(DateTime.utc(2026, 8, 26, 4, 0)),
        at('12:00', 'PM'),
      );
    });

    test('morning renders as AM', () {
      expect(PhFormats.time(morning), at('10:30', 'AM'));
    });
  });

  group('NFR-LOC-02 — dates', () {
    test('the short form matches the Annex A-2 document list', () {
      expect(PhFormats.date(morning), 'Aug 26, 2026');
    });

    test('the long form spells the month', () {
      expect(PhFormats.dateLong(morning), 'August 26, 2026');
    });

    test('the AM/PM separator is a narrow no-break space, not a plain one', () {
      // Documented rather than discovered: the two look identical on screen and compare
      // unequal in code.
      expect(PhFormats.time(morning), isNot('10:30 AM'));
      expect(PhFormats.time(morning), contains(PhFormats.narrowNoBreakSpace));
    });

    test('the combined stamp matches the Annex A-2 tracking timeline', () {
      expect(
        PhFormats.dateTime(morning),
        'Aug 26, 2026 · ${at('10:30', 'AM')}',
      );
    });
  });

  group('NFR-LOC-02 — currency and numbers', () {
    test('amounts carry the peso sign and two decimals', () {
      expect(PhFormats.currency(1500), '₱1,500.00');
      expect(PhFormats.currency(1234.5), '₱1,234.50');
    });

    test('a fee is never rendered in another currency', () {
      // The negative branch: an `intl` default or a device locale leaking through would
      // show `$` or `PHP`, and REQ-2 shows this number at the point of payment.
      final String formatted = PhFormats.currency(1500);
      expect(formatted, startsWith(PhFormats.currencySymbol));
      expect(formatted, isNot(contains(r'$')));
      expect(formatted, isNot(contains('PHP')));
      expect(PhFormats.currencyCode, 'PHP');
    });

    test('numbers are grouped', () {
      expect(PhFormats.number(1234567), '1,234,567');
      expect(PhFormats.number(1234.5), '1,234.5');
    });

    test('file sizes use decimal units, as the OS and the document do', () {
      expect(PhFormats.fileSize(1200000), '1.2 MB');
      expect(PhFormats.fileSize(25000000), '25 MB');
      expect(PhFormats.fileSize(512), '512 B');
    });
  });

  group('the BuildContext extension formats at the ambient locale', () {
    testWidgets('reaches the same result as the static API', (
      WidgetTester tester,
    ) async {
      late BuildContext captured;
      await tester.pumpWidget(
        Localizations(
          locale: const Locale('en'),
          delegates: const <LocalizationsDelegate<Object>>[
            DefaultWidgetsLocalizations.delegate,
          ],
          child: Builder(
            builder: (BuildContext context) {
              captured = context;
              return const SizedBox.shrink();
            },
          ),
        ),
      );

      expect(captured.formatDate(morning), 'Aug 26, 2026');
      expect(captured.formatTime(morning), at('10:30', 'AM'));
      expect(captured.formatCurrency(1500), '₱1,500.00');
      expect(captured.formatFileSize(1200000), '1.2 MB');
    });
  });
}
