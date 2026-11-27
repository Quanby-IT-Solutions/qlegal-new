import 'package:dio/dio.dart';

/// How long a call that goes out to a third party (DocOnChain, DocuSign, a payment
/// provider) may take to answer.
///
/// The shared client waits 10 seconds for a response, which suits the app's own reads.
/// These calls wait on another company's server before ours can reply: the same
/// `prepare-quicksign-signing` answered in 4.8 s from a desktop and outlasted 10 s on a
/// phone, and the user was told it was a connection problem while the server carried on.
/// Applied per request, never on the shared client, so ordinary reads still fail fast.
const Duration providerCallTimeout = Duration(seconds: 60);

/// Per-request [Options] for a provider-bound call. Pass as `options:`.
Options providerCallOptions() => Options(
  receiveTimeout: providerCallTimeout,
  sendTimeout: providerCallTimeout,
);
