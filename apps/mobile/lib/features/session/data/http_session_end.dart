import 'package:dio/dio.dart';
import 'package:mobile/core/constants/api_constants.dart';

/// Uses the same transition as the web. The server checks the assigned ENP,
/// payment and signing readiness before closing the meeting for everyone.
class HttpSessionEndClient {
  const HttpSessionEndClient(this.dio);
  final Dio dio;

  Future<void> end(String appointmentId) async {
    await dio.put<Object?>(
      '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}/status',
      data: {'status': 'ended'},
    );
  }
}
