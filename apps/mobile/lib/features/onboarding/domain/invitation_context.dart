/// The invitation a user arrived with (FR-ON-RES-05).
///
/// ONB-11's fourth criterion: an invited signer who completes verification — "including
/// across app termination and reinstall" — must be delivered to the invited document or
/// session rather than to a generic home. Resolving the invitation is INV-1's; **surviving
/// the ten screens is this ticket's**, and it is the half that gets lost, because the
/// context is captured before verification and needed after it.
class InvitationContext {
  InvitationContext({
    required this.reference,
    required this.receivedAt,
    this.source,
  }) : assert(
         reference.isNotEmpty,
         'an invitation without a reference is not one',
       );

  /// The opaque handle the invitation was delivered with. **Never parsed here.** What it
  /// means is INV-1's; treating it as structured would make this ticket the second place
  /// that has to change when the format does.
  final String reference;

  final DateTime receivedAt;

  /// Where it came from — a deep link, a pasted code. Diagnostic only.
  final String? source;

  /// How long an unresolved invitation is honoured.
  ///
  /// **This exists because of iOS.** Keychain items survive an app being deleted, which is
  /// what makes the "across reinstall" half of the criterion work at all — and also means
  /// an invitation from an install months ago would otherwise resurrect and route a
  /// different user, on the same handset, into a stranger's document. Thirty days is long
  /// enough for the interruption the ticket describes ("a confused week") and short enough
  /// that a handed-down phone does not carry it. Recorded as `WN-034`.
  static const Duration lifetime = Duration(days: 30);

  bool hasExpiredAt(DateTime now) => now.difference(receivedAt) >= lifetime;

  Map<String, String> toJson() => <String, String>{
    'reference': reference,
    'receivedAt': receivedAt.toUtc().toIso8601String(),
    'source': ?source,
  };

  /// Rebuilds a stored context, or `null` if it cannot be trusted.
  ///
  /// A partial or unparseable record reads as no invitation. Half an invitation would
  /// deliver someone to the wrong place with more confidence than delivering them nowhere.
  static InvitationContext? fromJson(Map<String, String> json) {
    final String? reference = json['reference'];
    final DateTime? receivedAt = DateTime.tryParse(json['receivedAt'] ?? '');
    if (reference == null || reference.isEmpty || receivedAt == null) {
      return null;
    }
    return InvitationContext(
      reference: reference,
      receivedAt: receivedAt,
      source: json['source'],
    );
  }

  @override
  bool operator ==(Object other) =>
      other is InvitationContext &&
      other.reference == reference &&
      other.receivedAt.toUtc() == receivedAt.toUtc() &&
      other.source == source;

  @override
  int get hashCode => Object.hash(reference, receivedAt.toUtc(), source);

  /// Deliberately does not print the reference. It is a capability: whoever holds it can
  /// open the document, and a log line is a place it should not be.
  @override
  String toString() =>
      'InvitationContext(received: ${receivedAt.toUtc().toIso8601String()})';
}

/// Something the user was doing when verification interrupted them (FR-ON-RES-03).
///
/// The "just exploring" path defers identity verification. When a real transaction begins,
/// the user is taken through the pending steps — and the third criterion requires them to
/// be returned "to the interrupted action", not dropped on the home screen having
/// forgotten why they verified.
class InterruptedAction {
  InterruptedAction({required this.route, required this.startedAt})
    : assert(route.isNotEmpty, 'an action with no route cannot be returned to');

  /// The location to return to. A route rather than a callback: the app may have been
  /// killed in between, and a closure does not survive that.
  final String route;

  final DateTime startedAt;

  /// Shorter than [InvitationContext.lifetime] deliberately — this is one
  /// sitting's worth of intent, and returning someone to a transaction they started three
  /// weeks ago is a surprise rather than a courtesy.
  static const Duration lifetime = Duration(days: 1);

  bool hasExpiredAt(DateTime now) => now.difference(startedAt) >= lifetime;

  Map<String, String> toJson() => <String, String>{
    'route': route,
    'startedAt': startedAt.toUtc().toIso8601String(),
  };

  static InterruptedAction? fromJson(Map<String, String> json) {
    final String? route = json['route'];
    final DateTime? startedAt = DateTime.tryParse(json['startedAt'] ?? '');
    if (route == null || route.isEmpty || startedAt == null) return null;
    return InterruptedAction(route: route, startedAt: startedAt);
  }

  @override
  bool operator ==(Object other) =>
      other is InterruptedAction &&
      other.route == route &&
      other.startedAt.toUtc() == startedAt.toUtc();

  @override
  int get hashCode => Object.hash(route, startedAt.toUtc());
}
