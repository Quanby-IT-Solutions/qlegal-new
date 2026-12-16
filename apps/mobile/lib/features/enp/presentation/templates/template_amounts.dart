/// Port of web `lib/amount-in-words.ts`: peso amounts and whole numbers in words, as the
/// deeds print them.
library;

const List<String> _ones = <String>[
  '',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
  'TWELVE',
  'THIRTEEN',
  'FOURTEEN',
  'FIFTEEN',
  'SIXTEEN',
  'SEVENTEEN',
  'EIGHTEEN',
  'NINETEEN',
];
const List<String> _tens = <String>[
  '',
  '',
  'TWENTY',
  'THIRTY',
  'FORTY',
  'FIFTY',
  'SIXTY',
  'SEVENTY',
  'EIGHTY',
  'NINETY',
];
const List<String> _scales = <String>[
  '',
  'THOUSAND',
  'MILLION',
  'BILLION',
  'TRILLION',
];

String _underThousand(int value) {
  final int hundreds = value ~/ 100;
  final int rest = value % 100;
  final List<String> words = <String>[];
  if (hundreds > 0) words.add('${_ones[hundreds]} HUNDRED');
  if (rest >= 20) {
    words.add(
      rest % 10 > 0
          ? '${_tens[rest ~/ 10]}-${_ones[rest % 10]}'
          : _tens[rest ~/ 10],
    );
  } else if (rest > 0) {
    words.add(_ones[rest]);
  }
  return words.join(' ');
}

String _integerInWords(BigInt value) {
  if (value == BigInt.zero) return 'ZERO';
  final List<String> groups = <String>[];
  BigInt remaining = value;
  int scale = 0;
  final BigInt thousand = BigInt.from(1000);
  while (remaining > BigInt.zero) {
    final int group = (remaining % thousand).toInt();
    if (group > 0) {
      groups.insert(
        0,
        <String>[
          _underThousand(group),
          _scales[scale],
        ].where((String s) => s.isNotEmpty).join(' '),
      );
    }
    remaining = remaining ~/ thousand;
    scale++;
  }
  return groups.join(' ');
}

/// `1,250` gives `ONE THOUSAND TWO HUNDRED FIFTY`. Empty unless it is a whole number.
String wholeNumberInWords(String input) {
  final String digits = input.replaceAll(',', '').trim();
  if (!RegExp(r'^\d{1,15}$').hasMatch(digits)) return '';
  return _integerInWords(BigInt.parse(digits));
}

({BigInt pesos, int centavos})? parsePesoAmount(String input) {
  final String cleaned = input.replaceAll(
    RegExp(r'php|₱|p|,|\s', caseSensitive: false),
    '',
  );
  final RegExpMatch? m = RegExp(r'^(\d+)(?:\.(\d{1,2}))?$').firstMatch(cleaned);
  if (m == null) return null;
  final BigInt pesos = BigInt.parse(m.group(1)!);
  if (pesos >= BigInt.from(10).pow(15)) return null;
  return (
    pesos: pesos,
    centavos: int.parse((m.group(2) ?? '0').padRight(2, '0')),
  );
}

/// Cleans an amount while it is typed: digits, thousands grouped, one `.` and 2 decimals.
String sanitizePesoAmountInput(String input) {
  final List<String> parts = input.replaceAll(RegExp(r'[^\d.]'), '').split('.');
  final String rawWhole = parts.first;
  final String digits = rawWhole.replaceFirst(RegExp(r'^0+(?=\d)'), '');
  final String whole = _group(digits);
  if (parts.length > 1) {
    final String fraction = parts.sublist(1).join();
    return '${whole.isEmpty ? '0' : whole}.${fraction.length > 2 ? fraction.substring(0, 2) : fraction}';
  }
  return whole;
}

String _group(String digits) =>
    digits.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (Match _) => ',');

/// `650000.2` gives `SIX HUNDRED FIFTY THOUSAND PESOS AND TWENTY CENTAVOS`. Empty when
/// unparseable.
String pesoAmountInWords(String input) {
  final amount = parsePesoAmount(input);
  if (amount == null) return '';
  final String pesos =
      '${_integerInWords(amount.pesos)} ${amount.pesos == BigInt.one ? 'PESO' : 'PESOS'}';
  if (amount.centavos == 0) return pesos;
  final String centavos =
      '${_integerInWords(BigInt.from(amount.centavos))} ${amount.centavos == 1 ? 'CENTAVO' : 'CENTAVOS'}';
  return amount.pesos == BigInt.zero ? centavos : '$pesos AND $centavos';
}

/// `650000.5` gives `650,000.50`. Unchanged when unparseable.
String formatPesoAmount(String input) {
  final amount = parsePesoAmount(input);
  if (amount == null) return input;
  return '${_group(amount.pesos.toString())}.${amount.centavos.toString().padLeft(2, '0')}';
}

/// How the amount reads in the document: `PHP 650,000.50`.
String pesoAmountLabel(String input) =>
    parsePesoAmount(input) != null ? 'PHP ${formatPesoAmount(input)}' : input;

const List<String> _months = <String>[
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

String ordinalDay(int day) {
  final int lastTwo = day % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return '${day}th';
  return switch (day % 10) {
    1 => '${day}st',
    2 => '${day}nd',
    3 => '${day}rd',
    _ => '${day}th',
  };
}

/// A date as deeds write it: `18th day of August, 2026`.
String formatDeedDate(DateTime d) =>
    '${ordinalDay(d.day)} day of ${_months[d.month - 1]}, ${d.year}';

/// A date as the Affidavit of Loss writes it: `18th of August, 2026`.
String formatLossDate(DateTime d) =>
    '${ordinalDay(d.day)} of ${_months[d.month - 1]}, ${d.year}';

DateTime? parseIsoDate(String value) {
  final RegExpMatch? m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(value);
  if (m == null) return null;
  final int y = int.parse(m.group(1)!);
  final int mo = int.parse(m.group(2)!);
  final int d = int.parse(m.group(3)!);
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  final DateTime date = DateTime(y, mo, d);
  return date.year == y && date.month == mo && date.day == d ? date : null;
}

String toIsoDate(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

DateTime? parseDeedDate(String text) {
  final RegExpMatch? m = RegExp(
    r'^(\d{1,2})(?:st|nd|rd|th)?\s+day\s+of\s+([a-z]+),?\s+(\d{4})$',
    caseSensitive: false,
  ).firstMatch(text.trim());
  if (m == null) return null;
  final int month = _months.indexWhere(
    (String n) => n.toLowerCase() == m.group(2)!.toLowerCase(),
  );
  if (month < 0) return null;
  final DateTime d = DateTime(
    int.parse(m.group(3)!),
    month + 1,
    int.parse(m.group(1)!),
  );
  return d.month == month + 1 ? d : null;
}

/// A long date many web editors store as free text: `June 12, 2026`.
String formatLongDate(DateTime d) => '${_months[d.month - 1]} ${d.day}, ${d.year}';

DateTime? parseLongDate(String text) {
  final RegExpMatch? m = RegExp(
    r'^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$',
    caseSensitive: false,
  ).firstMatch(text.trim());
  if (m == null) return null;
  final int month = _months.indexWhere(
    (String n) => n.toLowerCase() == m.group(1)!.toLowerCase(),
  );
  if (month < 0) return null;
  final DateTime d = DateTime(
    int.parse(m.group(3)!),
    month + 1,
    int.parse(m.group(2)!),
  );
  return d.month == month + 1 ? d : null;
}
