// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'theme_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The app's appearance selection.
///
/// The template this repository started from offered a six-way brand-palette picker.
/// That is incompatible with DES-12 — there is one approved palette — so the picker is
/// gone and only the light/dark axis remains, itself pinned by [darkAppearanceEnabled].

@ProviderFor(ThemeController)
const themeControllerProvider = ThemeControllerProvider._();

/// The app's appearance selection.
///
/// The template this repository started from offered a six-way brand-palette picker.
/// That is incompatible with DES-12 — there is one approved palette — so the picker is
/// gone and only the light/dark axis remains, itself pinned by [darkAppearanceEnabled].
final class ThemeControllerProvider
    extends $NotifierProvider<ThemeController, ThemeMode> {
  /// The app's appearance selection.
  ///
  /// The template this repository started from offered a six-way brand-palette picker.
  /// That is incompatible with DES-12 — there is one approved palette — so the picker is
  /// gone and only the light/dark axis remains, itself pinned by [darkAppearanceEnabled].
  const ThemeControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'themeControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$themeControllerHash();

  @$internal
  @override
  ThemeController create() => ThemeController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ThemeMode value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ThemeMode>(value),
    );
  }
}

String _$themeControllerHash() => r'52d8501226760fa36c6709a67b3758c0abd07f19';

/// The app's appearance selection.
///
/// The template this repository started from offered a six-way brand-palette picker.
/// That is incompatible with DES-12 — there is one approved palette — so the picker is
/// gone and only the light/dark axis remains, itself pinned by [darkAppearanceEnabled].

abstract class _$ThemeController extends $Notifier<ThemeMode> {
  ThemeMode build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<ThemeMode, ThemeMode>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<ThemeMode, ThemeMode>,
              ThemeMode,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}

/// The current appearance mode.

@ProviderFor(themeMode)
const themeModeProvider = ThemeModeProvider._();

/// The current appearance mode.

final class ThemeModeProvider
    extends $FunctionalProvider<ThemeMode, ThemeMode, ThemeMode>
    with $Provider<ThemeMode> {
  /// The current appearance mode.
  const ThemeModeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'themeModeProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$themeModeHash();

  @$internal
  @override
  $ProviderElement<ThemeMode> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ThemeMode create(Ref ref) {
    return themeMode(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ThemeMode value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ThemeMode>(value),
    );
  }
}

String _$themeModeHash() => r'3729f9e70dcb2bf1039d952d4c4e7014072193b9';

/// The shipped light theme, built from FND-1 tokens.

@ProviderFor(lightTheme)
const lightThemeProvider = LightThemeProvider._();

/// The shipped light theme, built from FND-1 tokens.

final class LightThemeProvider
    extends $FunctionalProvider<ThemeData, ThemeData, ThemeData>
    with $Provider<ThemeData> {
  /// The shipped light theme, built from FND-1 tokens.
  const LightThemeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'lightThemeProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$lightThemeHash();

  @$internal
  @override
  $ProviderElement<ThemeData> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ThemeData create(Ref ref) {
    return lightTheme(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ThemeData value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ThemeData>(value),
    );
  }
}

String _$lightThemeHash() => r'23c1a1795646329e9dbd698755900fcbe882d8c4';

/// The dark theme — built and contrast-checked, unreachable while
/// [darkAppearanceEnabled] is `false`. See `WN-008`.

@ProviderFor(darkTheme)
const darkThemeProvider = DarkThemeProvider._();

/// The dark theme — built and contrast-checked, unreachable while
/// [darkAppearanceEnabled] is `false`. See `WN-008`.

final class DarkThemeProvider
    extends $FunctionalProvider<ThemeData, ThemeData, ThemeData>
    with $Provider<ThemeData> {
  /// The dark theme — built and contrast-checked, unreachable while
  /// [darkAppearanceEnabled] is `false`. See `WN-008`.
  const DarkThemeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'darkThemeProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$darkThemeHash();

  @$internal
  @override
  $ProviderElement<ThemeData> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ThemeData create(Ref ref) {
    return darkTheme(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ThemeData value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ThemeData>(value),
    );
  }
}

String _$darkThemeHash() => r'8a474e44d0de455b551d281cb7d112700aa21ede';
