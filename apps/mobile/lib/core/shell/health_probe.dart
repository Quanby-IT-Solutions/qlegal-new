import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/connectivity.dart';

/// Distinguishes "you have no signal" from "our service is down" (WIR-2, NFR-OFF-01).
///
/// `GET /health/ready` carries `@AllowAnonymous()`, so `R-01` does not reach it. It is also
/// the **right** route to ask: a readiness endpoint is designed to be called often and
/// cheaply, whereas inferring health from a feature request costs a database query to
/// answer a question the user did not ask.
///
/// The two-step order matters. A DNS lookup first tells us whether the *device* has a
/// connection; only if it does is a failing health check the service's fault. Asking the
/// health route first would report a service outage to every user on a train in a tunnel.
class HealthConnectivityProbe implements ConnectivityProbe {
  const HealthConnectivityProbe({
    required Dio Function() dio,
    required ConnectivityProbe network,
    this.timeout = const Duration(seconds: 3),
  }) : _dio = dio,
       _network = network;

  /// Resolved **when a probe runs**, not when this is constructed.
  ///
  /// A probe only ever runs after a request has already failed, by which time the HTTP
  /// client certainly exists. Holding the instance instead would force the client into
  /// existence at app start — a dependency the shell does not otherwise have, and one that
  /// made a test which merely renders the app fail on a provider it never uses.
  final Dio Function() _dio;

  /// Answers "does this device have a connection at all?" — usually `DnsConnectivityProbe`.
  final ConnectivityProbe _network;

  final Duration timeout;

  static String get endpoint => '${ApiConstants.versionedUrl}/health/ready';

  @override
  Future<bool> isReachable() async => await probe() == Reachability.reachable;

  @override
  Future<Reachability> probe() async {
    // Device first. A user with no signal is not looking at a service outage, and telling
    // them otherwise sends them to restart a router that is working perfectly.
    if (!await _network.isReachable()) return Reachability.deviceOffline;

    try {
      final Response<Object?> response = await _dio()
          .get<Object?>(
            endpoint,
            options: Options(
              // The health route is public; sending credentials to it would be the one
              // request in the app that leaks a token to an endpoint that has no use for
              // one. `validateStatus` accepts everything so a 503 is read rather than
              // thrown — an unready service answering honestly is not an exception.
              validateStatus: (int? _) => true,
              headers: const <String, Object?>{},
            ),
          )
          .timeout(timeout);
      final int status = response.statusCode ?? 0;
      return status >= 200 && status < 400
          ? Reachability.reachable
          : Reachability.serviceUnavailable;
    } on TimeoutException {
      // The device is connected and the service did not answer in time. That is a service
      // outage from the user's point of view, and saying "check your connection" would be
      // advice they cannot act on.
      return Reachability.serviceUnavailable;
    } on SocketException {
      // The connection dropped between the two checks. Rare, and honestly a device
      // problem rather than ours.
      return Reachability.deviceOffline;
    } on DioException catch (error) {
      return switch (error.type) {
        DioExceptionType.connectionError => Reachability.deviceOffline,
        _ => Reachability.serviceUnavailable,
      };
    } on Object {
      // **Never `reachable`.** An unclassified failure is not evidence that the service is
      // up, and defaulting to "fine" would hide exactly the outage this probe exists to
      // report.
      return Reachability.serviceUnavailable;
    }
  }
}
