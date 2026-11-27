import 'package:mobile/core/config/app_config.dart';

/// The hotline, as configured (FR-SUP-02, NFR-OFF-04).
///
/// **Unconfigured today.** The number and hours are Annex E open item **#9**, Client-owned
/// and marked `[TO BE CONFIRMED]` in the TOR. Nothing here invents one: [isConfigured] is
/// `false`, the Call affordance says so plainly, and chat remains the forward path (SF-26).
///
/// Held as build-time configuration rather than as a catalogue string because NFR-OFF-04
/// requires the number to be **dialable offline** — it has to be compiled into the binary,
/// not fetched at the point of need. That is exactly why `open-items.md` #9 warns that a
/// late change costs a release, and why the injection point exists now: when #9 is
/// answered it is a value in `config/*.json`, not a code change.
class SupportContact {
  const SupportContact({required this.hotline, required this.hours});

  /// Reads the compiled-in configuration.
  factory SupportContact.fromConfig() => const SupportContact(
    hotline: AppConfig.supportHotline,
    hours: AppConfig.supportHours,
  );

  /// The dialable number, or empty while #9 is open.
  final String hotline;

  /// The operating hours, as displayed, or empty while #9 is open.
  final String hours;

  /// Whether there is a real number to dial.
  ///
  /// Every caller checks this. A "Call" button that dials an empty string is worse than
  /// one that explains why it cannot: the first fails silently at the moment the user
  /// most needs it to work.
  bool get isConfigured => hotline.trim().isNotEmpty;

  /// Whether operating hours are known, so "outside hours" can be evaluated at all.
  bool get hasHours => hours.trim().isNotEmpty;

  /// The `tel:` URI for the dialler.
  ///
  /// Spaces, brackets and dashes are stripped — a number displayed as `(02) 8888 1234`
  /// must dial as `0288881234`, and the display form is what the Client will supply.
  Uri? get dialUri {
    if (!isConfigured) return null;
    final String digits = hotline.replaceAll(RegExp(r'[^0-9+]'), '');
    if (digits.isEmpty) return null;
    return Uri(scheme: 'tel', path: digits);
  }
}
