namespace VitaDev.Domain;

public enum Role { Patient, Family, Provider, Coordinator }

public enum AuthorizationStatus { Active, Revoked }

public enum ProviderStatus { PendingReview, Observed, Approved, Rejected }

public enum PlanStatus { Draft, Confirmed }

public enum SessionStatus { Pending, Requested, Scheduled, Done, Cancelled }

public enum RequestStatus { PendingAssignment, PendingAcceptance, Confirmed, Done, Cancelled }

public enum VisitStatus { PendingAssignment, PendingAcceptance, Confirmed, Done, Cancelled }

public enum AssignmentStatus { Proposed, Accepted, Rejected, Replaced }

public enum AssignmentKind { Initial, Replacement }

public enum SlotStatus { Free, Reserved, Occupied }

public enum ChangeType { Reschedule, Replacement }

public enum ChangeStatus { PendingConfirmation, Confirmed, Rejected }

public enum IncidentStatus { Open, InProgress, Resolved }

public enum LabOrderStatus { Requested, Scheduled, SampleTaken, ResultAvailable }

public enum DeliveryStatus { Requested, Preparing, OnTheWay, Delivered }

public enum PaymentStatus { Pending, Paid }

public enum SettlementStatus { Calculated, Approved, Paid }
