import 'package:flutter/widgets.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:intl/intl.dart';

/// Philippine date, time, currency and number formatting (NFR-LOC-02).
///
/// NFR-LOC-02: "Dates, times, currency and number formats MUST use Philippine conventions
/// (Asia/Manila; PHP; 12-hour time with AM/PM)."
///
/// **The conventions are the app's, not the device's.** A notarial timestamp is a fact
/// about when a notarial act occurred in the Philippines; rendering it in the device's
/// timezone would show a Filipino user abroad the wrong day for their own document. So
/// every method here converts to Manila first and formats from that, and no method reads
/// `DateTime.now().timeZoneOffset`.
///
/// **On the fixed offset.** The Philippines is UTC+08:00 with no daylight saving — the
/// last observance ended in 1978 — so a constant offset is exact for every timestamp this
/// app will ever render, and it avoids shipping the ~1 MB IANA database for a single
/// zone. If a future requirement needs historical or multi-zone correctness,
/// [manilaOffset] is the one place to swap in the `timezone` package.
class PhFormats {
  const PhFormats._();

  static bool _localeDataReady = false;

  /// Loads `intl`'s date-symbol tables, once.
  ///
  /// Without this, `DateFormat` throws `LocaleDataException` for every locale — including
  /// `en`. In a running app `GlobalMaterialLocalizations` happens to initialise the
  /// tables as a side effect, but NFR-LOC-02 says these conventions apply "anywhere", and
  /// "anywhere" includes a notification payload formatted before the first frame, a
  /// background isolate, and a unit test. Depending on a Material delegate having been
  /// built first is a crash waiting for the first of those.
  ///
  /// `initializeDateFormatting` from `date_symbol_data_local` populates synchronously —
  /// the returned future is already complete — so callers do not have to await anything
  /// and no formatter has to be async.
  static void ensureLocaleData() {
    if (_localeDataReady) return;
    initializeDateFormatting();
    _localeDataReady = true;
  }

  /// Asia/Manila. Fixed — see the class note.
  static const Duration manilaOffset = Duration(hours: 8);

  /// ISO 4217 code for the Philippine peso.
  static const String currencyCode = 'PHP';

  /// The peso sign. A symbol rather than "PHP" because Annex A-2 shows amounts with the
  /// sign, and because "PHP 1,500.00" reads as a code to a senior user.
  static const String currencySymbol = '₱';

  /// U+202F, the narrow no-break space CLDR puts between a time and its AM/PM marker.
  ///
  /// Invisible, and therefore worth naming: `'10:30 AM'` typed with an ordinary space
  /// will not compare equal to what [time] returns, which is the kind of mismatch that
  /// costs an afternoon. Keeping CLDR's character rather than normalising it to a plain
  /// space is deliberate — it stops "10:30" and "AM" being split across two lines at 200%
  /// font scale (SF-03), which is exactly where a senior user would misread the time.
  static const String narrowNoBreakSpace = '\u202F';

  /// The instant expressed as Manila wall-clock time.
  ///
  /// The returned value carries Manila's clock fields. It is deliberately *not* re-tagged
  /// as local time: the only thing that should ever read it is a formatter in this class,
  /// and code that treats it as an instant would be off by the device's own offset.
  static DateTime toManila(DateTime instant) =>
      instant.toUtc().add(manilaOffset);

  /// `Aug 26, 2026` — the form Annex A-2 uses in the document list and tracking timeline.
  static String date(DateTime instant, {Locale? locale}) {
    ensureLocaleData();
    return DateFormat.yMMMd(_tag(locale)).format(toManila(instant));
  }

  /// `August 26, 2026` — for a single prominent date rather than a list.
  static String dateLong(DateTime instant, {Locale? locale}) {
    ensureLocaleData();
    return DateFormat.yMMMMd(_tag(locale)).format(toManila(instant));
  }

  /// `2:00 PM` — 12-hour with AM/PM, as NFR-LOC-02 requires.
  static String time(DateTime instant, {Locale? locale}) {
    ensureLocaleData();
    return DateFormat.jm(_tag(locale)).format(toManila(instant));
  }

  /// `Aug 26, 2026 · 10:30 AM` — the Annex A-2 tracking-timeline stamp.
  ///
  /// The separator is a middle dot rather than a comma: the date already contains a
  /// comma, and "Aug 26, 2026, 10:30 AM" is the kind of line a screen reader runs
  /// together.
  static String dateTime(DateTime instant, {Locale? locale}) =>
      '${date(instant, locale: locale)} · ${time(instant, locale: locale)}';

  /// `₱1,500.00` — always two decimal places, because a fee shown as `₱1,500` and a fee
  /// shown as `₱1,500.00` invite different questions at the point of payment (FR-REQ-05).
  static String currency(num amount, {Locale? locale}) {
    ensureLocaleData();
    return NumberFormat.currency(
      locale: _tag(locale),
      symbol: currencySymbol,
      decimalDigits: 2,
    ).format(amount);
  }

  /// `1,234` / `1,234.5` — grouped, with only the decimals the value actually has.
  static String number(num value, {Locale? locale}) {
    ensureLocaleData();
    return NumberFormat.decimalPattern(_tag(locale)).format(value);
  }

  /// `1.2 MB` — file sizes, which Annex A-2 shows beside an uploaded document.
  ///
  /// Decimal units, not binary: `1.2 MB` is what the Files app and the document itself
  /// will say, and DOC-1 has to state the size limit "in plain language" (FR-DOC-03).
  static String fileSize(int bytes, {Locale? locale}) {
    ensureLocaleData();
    const List<String> units = <String>['B', 'KB', 'MB', 'GB'];
    double value = bytes.toDouble();
    int unit = 0;
    while (value >= 1000 && unit < units.length - 1) {
      value /= 1000;
      unit += 1;
    }
    final NumberFormat format = unit == 0
        ? NumberFormat.decimalPattern(_tag(locale))
        : NumberFormat('#,##0.#', _tag(locale));
    return '${format.format(value)} ${units[unit]}';
  }

  /// The locale tag `intl` should format in — the **language** only.
  ///
  /// Not `en_PH`, and the reason is not cosmetic. `intl` throws
  /// `LocaleDataException` for any locale whose data has not been initialised, and
  /// `flutter_localizations` initialises exactly the locales the app declares as
  /// supported. Asking for `en_PH` — a locale the app does not support — therefore
  /// crashes at the first formatted date. It was found by
  /// `test/core/l10n/ph_formats_test.dart`, and it would have shipped as a crash on the
  /// Annex A-2 tracking screen.
  ///
  /// Dropping the country subtag costs nothing, because the Philippine conventions
  /// NFR-LOC-02 actually names are applied explicitly here — the Manila offset, the peso
  /// symbol, the 12-hour pattern — and `en_PH`'s date and number patterns are identical
  /// to `en`'s in every other respect. Using the language also means a translated month
  /// name follows the interface language once a second catalogue ships.
  static String _tag(Locale? locale) => locale?.languageCode ?? 'en';
}

/// Reaches the Philippine formatters from a [BuildContext] at the ambient locale.
///
/// Screens should prefer this over calling [PhFormats] directly, so a translated month
/// name follows the interface language once a second catalogue ships.
extension PhFormatsContext on BuildContext {
  String formatDate(DateTime instant) =>
      PhFormats.date(instant, locale: Localizations.localeOf(this));

  String formatDateLong(DateTime instant) =>
      PhFormats.dateLong(instant, locale: Localizations.localeOf(this));

  String formatTime(DateTime instant) =>
      PhFormats.time(instant, locale: Localizations.localeOf(this));

  String formatDateTime(DateTime instant) =>
      PhFormats.dateTime(instant, locale: Localizations.localeOf(this));

  String formatCurrency(num amount) =>
      PhFormats.currency(amount, locale: Localizations.localeOf(this));

  String formatNumber(num value) =>
      PhFormats.number(value, locale: Localizations.localeOf(this));

  String formatFileSize(int bytes) =>
      PhFormats.fileSize(bytes, locale: Localizations.localeOf(this));
}
