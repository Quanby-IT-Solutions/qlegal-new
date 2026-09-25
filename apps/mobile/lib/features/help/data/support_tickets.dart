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

  /// The route's own field names, from `CreateTicketSchema` / `CreateMyTicketSchema`.
  ///
  /// The help topic is appended to the **subject** rather than sent as a field the route
  /// does not have. Inventing a field the server ignores would look like it worked.
  ///
  /// `category` is sent explicitly because `CreateMyTicketSchema` requires it where
  /// `CreateTicketSchema` defaults it — and it is sent as `other`, which is that default.
  /// The form does not ask for a category, and deriving one from [helpTopic] would mean
  /// guessing at half the mapping: "invitations" and "notifications" have no honest home in
  /// the server's ten. A wrong triage label is worse for whoever reads the queue than the
  /// same `other` every ticket already carries, and the topic is in the subject either way.
  Map<String, Object?> toJson() => <String, Object?>{
    'name': name.trim(),
    'email': email.trim(),
    'subject': _subjectLine(),
    'concern': concern.trim(),
    'priority': 'medium',
    'category': 'other',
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
  /// [asSignedInUser] picks the route: the ticket is attached to the account when it can
  /// be, and sent anonymously when there is no session to attach it to.
  Future<SupportTicketReceipt> submit(
    SupportTicketDraft draft, {
    bool asSignedInUser = false,
  });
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

  /// `POST /tickets` — the anonymous route. `TicketsService.submit` inserts no
  /// `author_id`.
  static String get endpoint => '${ApiConstants.versionedUrl}/tickets';

  /// `POST /tickets/mine` — the same insert **plus `author_id`** (`WN-268`).
  ///
  /// **Every ticket sent from this app arrived unattached to its sender.** The app is
  /// authenticated — the bearer interceptor puts a token on every request — and it still
  /// posted the anonymous route, so `TicketsService.submit` wrote a row with a null author.
  /// Three things followed: the ticket never appeared in the sender's own list, which
  /// `listMine` filters on `authorId`; whoever read the queue knew them only by the name
  /// and address they had typed by hand; and a reply could not reach them, because
  /// `findLinkedSupportReply` matches a message in a conversation with the *author*, and
  /// there was none. Web's own dialog has always used this route.
  static String get mineEndpoint =>
      '${ApiConstants.versionedUrl}/tickets/mine';

  @override
  Future<SupportTicketReceipt> submit(
    SupportTicketDraft draft, {
    bool asSignedInUser = false,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      asSignedInUser ? mineEndpoint : endpoint,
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
  Future<SupportTicketReceipt> submit(
    SupportTicketDraft draft, {
    bool asSignedInUser = false,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}
