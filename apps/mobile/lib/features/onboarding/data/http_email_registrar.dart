import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';

/// ONB-5's registrar, against BEN-6's route.
///
/// **One call does both halves of the screen's job.** `POST /onboarding/registration`
/// answers whether the address already has an account — AC 3's "routed to sign-in with the
/// address pre-filled" — and sends the one-time code either way, which is AC 4's "the
/// verification email is triggered". Splitting it into a lookup and a send would make the
/// pair non-atomic and would add a second anonymous route whose only purpose is to disclose
/// whether an address is registered.
class HttpEmailRegistrar implements EmailRegistrar {
  const HttpEmailRegistrar(this._dio);

  final Dio _dio;

  static String get registrationEndpoint =>
      '${ApiConstants.versionedUrl}/onboarding/registration';

  /// The server's own word for a duplicate, from `AccountRegistrationService`.
  static const String alreadyRegistered = 'already_registered';

  @override
  Future<EmailSubmission> submit(String email) async {
    try {
      final Response<Object?> response = await _dio.post<Object?>(
        registrationEndpoint,
        data: <String, String>{'email': email},
      );

      final Object? body = response.data;
      final Map<String, Object?> json = body is Map<String, Object?>
          ? body
          : const <String, Object?>{};

      if (json['status'] == alreadyRegistered) {
        return EmailSubmission.alreadyRegistered(email);
      }
      return const EmailSubmission.accepted();
    } on Object catch (error) {
      // A duplicate must never reach the error surface (AC 3). This route reports one as a
      // 200 with a status, so reaching here means something else — but the check stays,
      // because Better Auth's own duplicate signal could surface through a future transport
      // and `DuplicateAccountSignal` is the one place that knows what one looks like.
      if (_looksLikeDuplicate(error)) {
        return EmailSubmission.alreadyRegistered(email);
      }
      final QFailure? failure = failureOf(error);
      return EmailSubmission.failed(
        failure ?? FailureMapper.of(FailureKind.unknown),
      );
    }
  }

  bool _looksLikeDuplicate(Object error) {
    if (error is! DioException) return false;
    final Object? body = error.response?.data;
    if (body is! Map<String, Object?>) return false;
    return DuplicateAccountSignal.matches(
      errorCode: body['code']?.toString(),
      message: body['message']?.toString(),
    );
  }
}
