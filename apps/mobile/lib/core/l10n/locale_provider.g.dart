// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'locale_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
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

@ProviderFor(LocaleController)
const localeControllerProvider = LocaleControllerProvider._();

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
final class LocaleControllerProvider
    extends $NotifierProvider<LocaleController, Locale> {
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
  const LocaleControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'localeControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$localeControllerHash();

  @$internal
  @override
  LocaleController create() => LocaleController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(Locale value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<Locale>(value),
    );
  }
}

String _$localeControllerHash() => r'80ef9fa78184ed675b9e81c3cce50d704764ce5e';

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

abstract class _$LocaleController extends $Notifier<Locale> {
  Locale build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<Locale, Locale>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<Locale, Locale>,
              Locale,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The locales a language control may offer (SET-1 reads this to build its list).

@ProviderFor(selectableLocales)
const selectableLocalesProvider = SelectableLocalesProvider._();

/// The locales a language control may offer (SET-1 reads this to build its list).

final class SelectableLocalesProvider
    extends $FunctionalProvider<List<Locale>, List<Locale>, List<Locale>>
    with $Provider<List<Locale>> {
  /// The locales a language control may offer (SET-1 reads this to build its list).
  const SelectableLocalesProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'selectableLocalesProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$selectableLocalesHash();

  @$internal
  @override
  $ProviderElement<List<Locale>> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  List<Locale> create(Ref ref) {
    return selectableLocales(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(List<Locale> value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<List<Locale>>(value),
    );
  }
}

String _$selectableLocalesHash() => r'b645c55309dc943a97d79b092b06d3dde27edc59';
