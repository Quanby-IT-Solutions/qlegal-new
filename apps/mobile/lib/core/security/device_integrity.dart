/// What a device-integrity check found (SEC-11).
enum DeviceIntegrity {
  /// The checks passed. **Not a guarantee.** Every client-side root check is defeatable by
  /// the thing it is checking for, which is why the policy below never treats this as
  /// proof of anything — only as the absence of an easy signal.
  intact,

  /// Root or jailbreak indicators found.
  compromised,

  /// The check could not run.
  ///
  /// Its own value, never folded into either of the others. Folding into `intact` makes a
  /// failed check look like a pass; folding into `compromised` locks out users whose only
  /// fault is a platform the checker does not know.
  unknown,
}

/// What the app does about it (SEC-11).
///
/// **The choice is the Client's — Annex E open item #15** — and it is a real trade-off, not
/// a formality:
///
/// * `block` protects the identity flow but excludes users who rooted a phone years ago
///   for reasons unrelated to us, and every false positive is a person who cannot notarize
///   a document and cannot find out why.
/// * `warn` informs without excluding, and is ignored by exactly the user who is attacking
///   us.
/// * `allowWithLogging` keeps the evidence and none of the protection.
///
/// The TOR names all three and picks none, so this app picks none either.
enum RootPolicy { block, warn, allowWithLogging }

/// Detects root/jailbreak indicators.
///
/// **Nothing is shipped, and that is the point of the seam.** A detector is only worth
/// having once its verdict has consequences, and the consequence is [RootPolicy], which is
/// open item #15. Shipping detection first would mean logging a security signal nobody has
/// decided how to act on — which under RA 10173 is collecting a fact about a person's
/// device for no declared purpose.
abstract interface class DeviceIntegrityProbe {
  Future<DeviceIntegrity> check();
}

/// The shipped implementation: reports [DeviceIntegrity.unknown] and never claims a
/// verdict it has not earned.
class UnavailableDeviceIntegrityProbe implements DeviceIntegrityProbe {
  const UnavailableDeviceIntegrityProbe();

  @override
  Future<DeviceIntegrity> check() async => DeviceIntegrity.unknown;
}

/// Applies a [RootPolicy] to a [DeviceIntegrity] result.
///
/// Written now, unused until #15 is answered, because the decision table is where the
/// subtlety is and it is easier to review in isolation than inside a launch sequence.
class DeviceIntegrityPolicy {
  const DeviceIntegrityPolicy(this.policy);

  /// `null` until open item #15 is answered. A default here would be the Developer
  /// choosing on the Client's behalf whether real users get locked out.
  final RootPolicy? policy;

  bool get isDecided => policy != null;

  /// Whether the app should refuse to continue.
  ///
  /// An undecided policy never blocks. Between "lock out users under a policy nobody
  /// approved" and "run as we do today", only one is reversible.
  bool blocks(DeviceIntegrity integrity) =>
      policy == RootPolicy.block && integrity == DeviceIntegrity.compromised;

  /// Whether the user should be told.
  bool warns(DeviceIntegrity integrity) =>
      policy == RootPolicy.warn && integrity == DeviceIntegrity.compromised;

  /// Whether the finding should be recorded.
  ///
  /// True for `block` as well as `allowWithLogging`: a lockout with no record is an
  /// unexplainable support call.
  bool records(DeviceIntegrity integrity) =>
      integrity == DeviceIntegrity.compromised &&
      (policy == RootPolicy.allowWithLogging || policy == RootPolicy.block);
}
