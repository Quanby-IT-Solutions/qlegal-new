// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'mfa_preference.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Reads and writes the email-MFA preference (FR-AU-03, SET-1).
///
/// **The transport has been shipped and unreachable.** `HttpMfaClient` implements all four
/// routes including `preference` / `setPreference`, and `mfaClientProvider` serves the real
/// client — but nothing in the app called either one: a `grep` for `setPreference` found
/// the interface, the implementation, and two tests. So email MFA could be turned *on*
/// (the server default, or the web app), and a phone was the one place it could never be
/// turned off again. Web has had the switch in Settings → Security all along
/// (`settings-page-content.tsx`).
///
/// **One `status()` read, where web runs two queries.** `settings-page-content.tsx` holds
/// `useEmailMfaStatusQuery` *and* `useEmailMfaPreferenceQuery` and then takes
/// `preference?.enabled ?? status?.enabled ?? false` — but `EmailMfaStatusSchema` already
/// carries `enabled`, and it is the same column. `status` answers both halves of what this
/// screen shows, so asking twice would only add a request that can disagree with itself.

@ProviderFor(MfaPreferenceController)
const mfaPreferenceControllerProvider = MfaPreferenceControllerProvider._();

/// Reads and writes the email-MFA preference (FR-AU-03, SET-1).
///
/// **The transport has been shipped and unreachable.** `HttpMfaClient` implements all four
/// routes including `preference` / `setPreference`, and `mfaClientProvider` serves the real
/// client — but nothing in the app called either one: a `grep` for `setPreference` found
/// the interface, the implementation, and two tests. So email MFA could be turned *on*
/// (the server default, or the web app), and a phone was the one place it could never be
/// turned off again. Web has had the switch in Settings → Security all along
/// (`settings-page-content.tsx`).
///
/// **One `status()` read, where web runs two queries.** `settings-page-content.tsx` holds
/// `useEmailMfaStatusQuery` *and* `useEmailMfaPreferenceQuery` and then takes
/// `preference?.enabled ?? status?.enabled ?? false` — but `EmailMfaStatusSchema` already
/// carries `enabled`, and it is the same column. `status` answers both halves of what this
/// screen shows, so asking twice would only add a request that can disagree with itself.
final class MfaPreferenceControllerProvider
    extends $AsyncNotifierProvider<MfaPreferenceController, MfaStatus> {
  /// Reads and writes the email-MFA preference (FR-AU-03, SET-1).
  ///
  /// **The transport has been shipped and unreachable.** `HttpMfaClient` implements all four
  /// routes including `preference` / `setPreference`, and `mfaClientProvider` serves the real
  /// client — but nothing in the app called either one: a `grep` for `setPreference` found
  /// the interface, the implementation, and two tests. So email MFA could be turned *on*
  /// (the server default, or the web app), and a phone was the one place it could never be
  /// turned off again. Web has had the switch in Settings → Security all along
  /// (`settings-page-content.tsx`).
  ///
  /// **One `status()` read, where web runs two queries.** `settings-page-content.tsx` holds
  /// `useEmailMfaStatusQuery` *and* `useEmailMfaPreferenceQuery` and then takes
  /// `preference?.enabled ?? status?.enabled ?? false` — but `EmailMfaStatusSchema` already
  /// carries `enabled`, and it is the same column. `status` answers both halves of what this
  /// screen shows, so asking twice would only add a request that can disagree with itself.
  const MfaPreferenceControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mfaPreferenceControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mfaPreferenceControllerHash();

  @$internal
  @override
  MfaPreferenceController create() => MfaPreferenceController();
}

String _$mfaPreferenceControllerHash() =>
    r'c6d5b9b68789edaef95c25185e05366b7cfecaba';

/// Reads and writes the email-MFA preference (FR-AU-03, SET-1).
///
/// **The transport has been shipped and unreachable.** `HttpMfaClient` implements all four
/// routes including `preference` / `setPreference`, and `mfaClientProvider` serves the real
/// client — but nothing in the app called either one: a `grep` for `setPreference` found
/// the interface, the implementation, and two tests. So email MFA could be turned *on*
/// (the server default, or the web app), and a phone was the one place it could never be
/// turned off again. Web has had the switch in Settings → Security all along
/// (`settings-page-content.tsx`).
///
/// **One `status()` read, where web runs two queries.** `settings-page-content.tsx` holds
/// `useEmailMfaStatusQuery` *and* `useEmailMfaPreferenceQuery` and then takes
/// `preference?.enabled ?? status?.enabled ?? false` — but `EmailMfaStatusSchema` already
/// carries `enabled`, and it is the same column. `status` answers both halves of what this
/// screen shows, so asking twice would only add a request that can disagree with itself.

abstract class _$MfaPreferenceController extends $AsyncNotifier<MfaStatus> {
  FutureOr<MfaStatus> build();
  @$mustCallSuper
  @override
  void runBuild() {
    final created = build();
    final ref = this.ref as $Ref<AsyncValue<MfaStatus>, MfaStatus>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<MfaStatus>, MfaStatus>,
              AsyncValue<MfaStatus>,
              Object?,
              Object?
            >;
    element.handleValue(ref, created);
  }
}
