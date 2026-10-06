import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';

import '../request/wir14_test.dart' show shellLike;

/// CON-8 (PAL-59) — the session can tell a consultation from a notarisation.
///
/// Read from `GET /appointments/{id}` (see [SessionAppointment] for why not the lobby
/// check), and every failure resolves to a notarisation, the stricter presentation.
void main() {
  Map<String, Object?> appointment({Object? purpose}) => <String, Object?>{
    'id': 'apt-1',
    'status': 'confirmed',
    'scheduledAt': '2026-10-06T07:00:00.000Z',
    'durationMinutes': 60,
    'appointmentPurpose': ?purpose,
  };

  ProviderContainer containerAnswering(HttpClientAdapter adapter) =>
      ProviderContainer(
        overrides: [
          sessionJoinClientProvider.overrideWithValue(
            HttpSessionJoinClient(shellLike(adapter)),
          ),
        ],
      );

  group('CON8-T01: the purpose is read from the appointment', () {
    test('a consultation reads as one, with its time and length', () async {
      final ProviderContainer c = containerAnswering(
        _Answer(appointment(purpose: 'consultation')),
      );
      addTearDown(c.dispose);
      final SessionAppointment facts = await c.read(
        sessionAppointmentProvider('apt-1').future,
      );
      expect(facts.isConsultation, isTrue);
      expect(facts.scheduledAt, DateTime.utc(2026, 10, 6, 7));
      expect(facts.durationMinutes, 60);
      expect(facts.status, 'confirmed');
    });

    test('no purpose reads as a notarisation', () {
      expect(
        SessionAppointment.fromJson(appointment()).purpose,
        AppointmentPurpose.notarization,
      );
    });
  });

  test('CON8-T02: an unrecognised purpose is a notarisation, not an error', () {
    expect(
      SessionAppointment.fromJson(appointment(purpose: 'webinar')).purpose,
      AppointmentPurpose.notarization,
    );
    expect(
      SessionAppointment.fromJson(appointment(purpose: 42)).purpose,
      AppointmentPurpose.notarization,
    );
  });

  test(
    'CON8-T03: a failed read is a notarisation and does not throw',
    () async {
      final ProviderContainer c = containerAnswering(const _Fail());
      addTearDown(c.dispose);
      final SessionAppointment facts = await c.read(
        sessionAppointmentProvider('apt-1').future,
      );
      expect(facts.isConsultation, isFalse);
      expect(facts.scheduledAt, isNull);
    },
  );
}

class _Answer implements HttpClientAdapter {
  _Answer(this.body);

  final Map<String, Object?> body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    jsonEncode(body),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}

class _Fail implements HttpClientAdapter {
  const _Fail();

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    '{"message":"boom"}',
    500,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}
