import 'package:flutter/widgets.dart';

import 'package:mobile/core/l10n/generated/app_localizations.dart';

/// The register a catalogue is written in (SF-16).
///
/// SF-16 asks for "Taglish-capable copy: the content architecture, string management and
/// layout MUST accommodate English, Filipino and **mixed-register** strings". Register is
/// not language: Taglish is English-matrix code-switching, not a third vocabulary, and
/// modelling it as a language alone would leave no way to say which of two Filipino-ish
/// catalogues a string belongs to.
///
/// So it is carried as its own axis, and [AppLocale] maps each register to a locale tag.
enum AppLanguageRegister {
  /// A single language throughout — English, or Filipino.
  formal,

  /// Mixed-register: English technical and legal terms inside Filipino sentence
  /// structure, which is how the target cohort actually speaks about documents.
  taglish,
}

/// The locales the architecture knows about, and the rules about which may ship.
///
/// **What ships today is English.** Annex A's copy is English and is binding verbatim
/// (DES-33), and the TOR is written in English. Filipino and Taglish are Annex E open
/// item **#10** — `open-items.md` records that "LOC-1 builds the Taglish-capable
/// architecture regardless; the *shipped* locale set awaits this" — and their content is
/// Client-supplied, which LOC-1's own ticket puts out of scope.
///
/// **Adding one is a file, not a change here.** [supported] is derived from the generated
/// delegate rather than hand-listed, so dropping `app_fil.arb` into `arb/` adds Filipino
/// with no Dart edit. That also makes it impossible to offer a language the app cannot
/// actually render — a language control that silently falls back to English is a dead end
/// (SF-26), not a feature.
///
/// **The tag mapping is proposed, not decided** — raised as `WN-014`:
///
/// | Register | Tag | Why |
/// |---|---|---|
/// | International English | `en` | The Annex A source copy |
/// | Filipino | `fil` | The ISO-639-2 code for Filipino, distinct from `tl` (Tagalog) |
/// | Taglish | `en-PH` | A valid BCP-47 tag meaning English as used in the Philippines. Taglish has no code of its own, and inventing a private-use subtag would break every platform that reads the tag — the OS language list, store metadata, `Accept-Language`. |
/// | Pseudo | `en-XA` | The CLDR pseudo-locale convention; `XA` is user-assigned, so it can never collide with a real country |
class AppLocale {
  const AppLocale._();

  /// International English — the shipped locale.
  static const Locale english = Locale('en');

  /// Filipino. Awaiting open item #10 and Client-supplied content.
  static const Locale filipino = Locale('fil');

  /// Taglish. Awaiting open item #10 and Client-supplied content. See `WN-014`.
  static const Locale taglish = Locale('en', 'PH');

  /// The SF-16 / AC-A-13 longest-string sample. Generated, never selectable by a user.
  static const Locale pseudo = Locale('en', 'XA');

  /// Used when nothing has been chosen and the device offers nothing supported.
  static const Locale fallback = english;

  /// The registers each locale is written in.
  ///
  /// Keyed by language tag rather than by [Locale]: `Locale` overrides `==`, so it cannot
  /// be a constant map key, and a runtime map here would be a mutable global.
  static const Map<String, AppLanguageRegister> registers =
      <String, AppLanguageRegister>{
        'en': AppLanguageRegister.formal,
        'fil': AppLanguageRegister.formal,
        'en-PH': AppLanguageRegister.taglish,
        'en-XA': AppLanguageRegister.formal,
      };

  /// Every locale the app can render, derived from the catalogue.
  static List<Locale> get supported => AppL10n.supportedLocales;

  /// Every locale a user may choose.
  ///
  /// The pseudo-locale is excluded: it is a test instrument, and a user who selected it
  /// would find an app they cannot read with no way to describe what happened.
  static List<Locale> get selectable =>
      supported.where((Locale locale) => locale != pseudo).toList();

  static bool isSelectable(Locale locale) => selectable.contains(locale);

  static AppLanguageRegister registerOf(Locale locale) =>
      registers[locale.toLanguageTag()] ?? AppLanguageRegister.formal;

  /// The persisted form of a locale — a BCP-47 tag such as `en`, `fil` or `en-PH`.
  ///
  /// A tag rather than an index or an enum name, so a stored preference survives the
  /// locale list changing when open item #10 is answered.
  static String tag(Locale locale) => locale.toLanguageTag();

  /// Parses a stored tag, returning `null` for anything the app cannot render.
  ///
  /// `null` rather than a fallback so the caller can tell "nothing stored" from "stored
  /// something we no longer support" and decide for itself.
  static Locale? parse(String? tag) {
    if (tag == null || tag.isEmpty) return null;
    for (final Locale locale in supported) {
      if (locale.toLanguageTag() == tag) return locale;
    }
    return null;
  }

  /// Resolves the locale to use given a stored preference and the device's languages.
  ///
  /// Order: an explicit choice, then the best device match, then English. The device is
  /// consulted before the fallback because a Filipino-speaking user whose phone is in
  /// Filipino should not have to find a setting — but only once `app_fil.arb` exists, so
  /// this is correct today and stays correct when #10 is answered.
  static Locale resolve(Locale? stored, List<Locale>? deviceLocales) {
    if (stored != null && isSelectable(stored)) return stored;

    for (final Locale device in deviceLocales ?? const <Locale>[]) {
      for (final Locale candidate in selectable) {
        if (candidate.languageCode != device.languageCode) continue;
        if (candidate.countryCode == null ||
            candidate.countryCode == device.countryCode) {
          return candidate;
        }
      }
    }
    return fallback;
  }
}
