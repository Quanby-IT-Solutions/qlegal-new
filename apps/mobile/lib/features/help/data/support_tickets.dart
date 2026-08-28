import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// A message the user is sending to support (WIR-4, FR-SUP-01).
class SupportTicketDraft {
  const SupportTicketDraft({
    this.name = '',
    this.email = '',
    this.subject = '',
    this.concern = '',
    this.helpTopic,
  });

  final String name;
  final String email;
  final String subject;
  final String concern;

  /// The SUP-1 help topic of the screen the user came from.
  ///
  /// **The only context attached automatically, and it is not personal.** It names a
  /// screen, not a document or a person: a support form that quietly attaches context is a
  /// form that leaks it, so nothing else travels unless the user typed it.
  final String? helpTopic;

  bool get hasName => name.trim().isNotEmpty;
  bool get hasEmail => email.trim().isNotEmpty && email.contains('@');
  bool get hasConcern => concern.trim().isNotEmpty;
  bool get isComplete => hasName && hasEmail && hasConcern;

  SupportTicketDraft copyWith({
    String? name,
    String? email,
    String? subject,
    String? concern,
    String? helpTopic,
  }) => SupportTicketDraft(
    name: name ?? this.name,
    email: email ?? this.email,
    subject: subject ?? this.subject,
    concern: concern ?? this.concern,
    helpTopic: helpTopic ?? this.helpTopic,
  );

  /// The route's own field names, from `CreateTicketSchema`.
  ///
  /// The help topic is appended to the **subject** rather than sent as a field the route
  /// does not have. Inventing a field the server ignores would look like it worked.
  Map<String, Object?> toJson() => <String, Object?>{
    'name': name.trim(),
    'email': email.trim(),
    'subject': _subjectLine(),
    'concern': concern.trim(),
    'priority': 'medium',
  };

  String _subjectLine() {
    final String typed = subject.trim();
    final String base = typed.isEmpty ? 'QLegal mobile' : typed;
    return helpTopic == null ? base : '$base [$helpTopic]';
  }
}

/// What the server said. A **reference**, because a confirmation with nothing to quote is
/// not a receipt.
class SupportTicketReceipt {
  const SupportTicketReceipt({required this.reference});

  final String reference;

  /// Reads `TicketSchema`'s `id` — a **positive integer**, rendered as one.
  ///
  /// Returns null when there is no id: a "sent" state with no reference is a claim the
  /// user cannot act on, and it is better to report the send as failed and let them retry
  /// than to say it worked and leave them nothing to quote.
  static SupportTicketReceipt? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is num && id > 0) {
      return SupportTicketReceipt(reference: id.toInt().toString());
    }
    if (id is String && id.trim().isNotEmpty) {
      return SupportTicketReceipt(reference: id.trim());
    }
    return null;
  }
}

/// Sends a support message (WIR-4).
abstract interface class SupportTickets {
  Future<SupportTicketReceipt> submit(SupportTicketDraft draft);
}

/// The shipped implementation — **a real one**.
///
/// `POST /tickets` carries `@AllowAnonymous()` and its handler reads only the request body,
/// so `R-01` does not reach it and an anonymous caller gets a real answer — unlike
/// `/maintenance/notices`, which is anonymous and returns nothing without a session
/// (`WN-069`). This was verified by reading the handler, not the decorator.
class HttpSupportTickets implements SupportTickets {
  const HttpSupportTickets(this._dio);

  final Dio _dio;

  static String get endpoint => '${ApiConstants.versionedUrl}/tickets';

  @override
  Future<SupportTicketReceipt> submit(SupportTicketDraft draft) async {
    final Response<Object?> response = await _dio.post<Object?>(
      endpoint,
      data: draft.toJson(),
    );
    final Object? body = response.data;
    final SupportTicketReceipt? receipt = body is Map<String, Object?>
        ? SupportTicketReceipt.fromJson(body)
        : null;
    if (receipt == null) {
      // A 2xx we cannot read a reference from is **not** a success we should report. The
      // user would be told their message arrived with nothing to quote, and would have no
      // way to follow it up.
      throw FailureMapper.of(FailureKind.server);
    }
    return receipt;
  }
}

/// Used in tests and wherever a message must not actually be sent.
class UnavailableSupportTickets implements SupportTickets {
  const UnavailableSupportTickets();

  @override
  Future<SupportTicketReceipt> submit(SupportTicketDraft draft) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
