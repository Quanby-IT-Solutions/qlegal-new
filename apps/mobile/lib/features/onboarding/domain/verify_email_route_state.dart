import 'package:flutter/foundation.dart';

/// What [VerifyEmailRoute] knows so far.
///
/// A sealed type rather than a nullable string, so "still reading the draft" and "there is
/// no address" cannot be confused — they lead to a loading state and a redirect
/// respectively, and conflating them would show a spinner forever.
@immutable
sealed class VerifyEmailRouteState {
  const VerifyEmailRouteState();

  const factory VerifyEmailRouteState.loading() = VerifyEmailLoading;
  const factory VerifyEmailRouteState.noAddress() = VerifyEmailNoAddress;
  const factory VerifyEmailRouteState.ready(String email) = VerifyEmailReady;
}

final class VerifyEmailLoading extends VerifyEmailRouteState {
  const VerifyEmailLoading();
}

final class VerifyEmailNoAddress extends VerifyEmailRouteState {
  const VerifyEmailNoAddress();
}

final class VerifyEmailReady extends VerifyEmailRouteState {
  const VerifyEmailReady(this.email);

  final String email;
}
