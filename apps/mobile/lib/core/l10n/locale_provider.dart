import 'package:flutter/widgets.dart';
import 'package:mobile/core/l10n/app_locales.dart';
import 'package:mobile/services/storage/locale_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'locale_provider.g.dart';

/// The locale engine — **the language-switch API SET-1 consumes**.
///
/// DOMAIN-MODEL's engines-vs-controls rule: "FND-2 owns the text-scaling engine and LOC-1
/// the locale engine; SET-1 owns only the Settings controls that drive them." So this is
/// the whole of the language capability, and SET-1's Language row is a thin caller of
/// [setLocale]. FR-SET-02's RTM row belongs to SET-1; LOC-1 does not claim it.
///
/// The acceptance criterion is that a change "applies app-wide immediately and persists".
/// Both halves are structural here: the provider is watched by `MaterialApp.locale`, so a
/// change rebuilds every localised widget in one frame, and [setLocale] writes before it
/// updates state, so a crash between the two cannot leave the UI and the store disagreeing.
@Riverpod(keepAlive: true)
class LocaleController extends _$LocaleController {
  /// The device's languages, in preference order.
  ///
  /// Injected as a field rather than read from `PlatformDispatcher` inside [build] so a
  /// test can state the device's languages instead of inheriting the host machine's.
  List<Locale>? _deviceLocalesOverride;

  @override
  Locale build() {
    final Locale? stored = ref.watch(localeStorageServiceProvider).getLocale();
    return AppLocale.resolve(stored, _deviceLocales);
  }

  List<Locale> get _deviceLocales =>
      _deviceLocalesOverride ??
      WidgetsBinding.instance.platformDispatcher.locales;

  /// Sets the device languages used when no explicit choice has been made.
  @visibleForTesting
  void debugSetDeviceLocales(List<Locale> locales) {
    _deviceLocalesOverride = locales;
    ref.invalidateSelf();
  }

  /// Switches language. Applies app-wide on the next frame and persists (FR-SET-02).
  ///
  /// A locale the app cannot render is refused rather than accepted-and-ignored: the
  /// alternative is a Settings row that appears to work and changes nothing, which SF-26
  /// calls a dead end.
  Future<void> setLocale(Locale locale) async {
    if (!AppLocale.isSelectable(locale)) {
      throw ArgumentError.value(
        AppLocale.tag(locale),
        'locale',
        'Not a selectable locale. Supported: '
            '${AppLocale.selectable.map(AppLocale.tag).join(', ')}. '
            'The shipped locale set awaits Annex E open item #10.',
      );
    }
    await ref.read(localeStorageServiceProvider).setLocale(locale);
    state = locale;
  }

  /// Clears the explicit choice and re-resolves from the device.
  Future<void> clearLocale() async {
    await ref.read(localeStorageServiceProvider).clear();
    state = AppLocale.resolve(null, _deviceLocales);
  }
}

/// The locales a language control may offer (SET-1 reads this to build its list).
@riverpod
List<Locale> selectableLocales(Ref ref) => AppLocale.selectable;
