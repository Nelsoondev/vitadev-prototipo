namespace VitaDev.Domain;

/// <summary>Registro inmutable de trazabilidad de cada transición relevante.</summary>
public class AuditEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string EntityType { get; set; } = "";
    public Guid EntityId { get; set; }
    public Guid? PatientId { get; set; }
    public Guid? VisitId { get; set; }
    public string Action { get; set; } = "";
    public string Description { get; set; } = "";
    public string ActorName { get; set; } = "";
    public string ActorRole { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Notification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public string? Link { get; set; }
    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// ---- Funcionalidades complementarias (simulaciones, fuera del MVP de 15 HU) ----

public class Incident
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public Guid PatientId { get; set; }
    public Guid? VisitId { get; set; }
    public string Category { get; set; } = "";
    public string Severity { get; set; } = "Media";
    public string Description { get; set; } = "";
    public string ReportedBy { get; set; } = "";
    public IncidentStatus Status { get; set; } = IncidentStatus.Open;
    public string? Resolution { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

public class LabOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public Guid PatientId { get; set; }
    public string Tests { get; set; } = "";
    public string Laboratory { get; set; } = "Laboratorio aliado (simulado)";
    public DateOnly? ScheduledDate { get; set; }
    public LabOrderStatus Status { get; set; } = LabOrderStatus.Requested;
    public string? ResultSummary { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class MedicationDelivery
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public Guid PatientId { get; set; }
    public string PrescriptionCode { get; set; } = "";
    public string PrescribedBy { get; set; } = "";
    /// <summary>Medicamentos tal como figuran en la receta (solo lectura).</summary>
    public string Items { get; set; } = "";
    public string Pharmacy { get; set; } = "Farmacia aliada (simulada)";
    public DeliveryStatus Status { get; set; } = DeliveryStatus.Requested;
    public DateOnly? EstimatedDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Payment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public Guid PatientId { get; set; }
    public Guid VisitId { get; set; }
    public Guid ProviderId { get; set; }
    public string Concept { get; set; } = "";
    public decimal Amount { get; set; }
    public PaymentStatus Status { get; set; } = PaymentStatus.Pending;
    public string? Method { get; set; }
    public string? ReceiptNumber { get; set; }
    public string? PaidBy { get; set; }
    public DateTime? PaidAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Settlement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProviderId { get; set; }
    public string Period { get; set; } = "";
    public int Visits { get; set; }
    public decimal Gross { get; set; }
    public decimal CommissionRate { get; set; } = 0.15m;
    public decimal Commission { get; set; }
    public decimal Net { get; set; }
    public SettlementStatus Status { get; set; } = SettlementStatus.Calculated;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
}
