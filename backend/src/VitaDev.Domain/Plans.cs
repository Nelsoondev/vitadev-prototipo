namespace VitaDev.Domain;

public class CarePlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PatientId { get; set; }
    public PlanStatus Status { get; set; } = PlanStatus.Draft;
    public string Diagnosis { get; set; } = "";
    public string Notes { get; set; } = "";
    public DateOnly? StartDate { get; set; }
    public Guid? CreatedByProviderId { get; set; }
    public Guid? ConfirmedByProviderId { get; set; }
    public string? ConfirmedByName { get; set; }
    public DateTime? ConfirmedAt { get; set; }
    public List<PlanActivity> Activities { get; set; } = [];
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public void EnsureEditable()
    {
        if (Status == PlanStatus.Confirmed)
            throw new DomainException("plan_confirmed", "El plan ya está confirmado y no puede editarse en este prototipo.");
    }

    /// <summary>HU04: valida datos obligatorios y confirma con nombre y fecha del profesional.</summary>
    public void Confirm(Provider professional, DateTime now)
    {
        if (!professional.IsApproved || !professional.CanConfirmPlans)
            throw new ForbiddenException("Solo un profesional autorizado puede confirmar el plan clínico.");
        EnsureEditable();

        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(Diagnosis)) errors["diagnosis"] = ["Indica el diagnóstico o motivo del alta."];
        if (StartDate is null) errors["startDate"] = ["Indica la fecha de inicio del plan."];
        if (Activities.Count == 0) errors["activities"] = ["Añade al menos una actividad."];
        for (var i = 0; i < Activities.Count; i++)
        {
            var a = Activities[i];
            var missing = new List<string>();
            if (string.IsNullOrWhiteSpace(a.Name)) missing.Add("actividad");
            if (string.IsNullOrWhiteSpace(a.ServiceType)) missing.Add("servicio");
            if (string.IsNullOrWhiteSpace(a.Frequency)) missing.Add("frecuencia");
            if (a.DurationMinutes <= 0) missing.Add("duración");
            if (a.TotalSessions <= 0) missing.Add("nº de sesiones");
            if (string.IsNullOrWhiteSpace(a.Responsible)) missing.Add("responsable");
            if (missing.Count > 0) errors[$"activities[{i}]"] = [$"Actividad {i + 1}: falta {string.Join(", ", missing)}."];
        }
        if (errors.Count > 0)
            throw DomainException.Validation("No se puede confirmar: hay datos obligatorios incompletos.", errors);

        foreach (var a in Activities) a.GenerateSessions();
        Status = PlanStatus.Confirmed;
        ConfirmedByProviderId = professional.Id;
        ConfirmedByName = professional.FullName;
        ConfirmedAt = now;
        UpdatedAt = now;
    }
}

public class PlanActivity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PlanId { get; set; }
    public int Order { get; set; }
    public string ServiceType { get; set; } = "";
    public string Name { get; set; } = "";
    public string Frequency { get; set; } = "";
    public int DurationMinutes { get; set; }
    public int TotalSessions { get; set; }
    public string Responsible { get; set; } = "";
    public string Observations { get; set; } = "";
    public List<PlanSession> Sessions { get; set; } = [];

    public void GenerateSessions()
    {
        for (var i = Sessions.Count + 1; i <= TotalSessions; i++)
            Sessions.Add(new PlanSession { ActivityId = Id, Sequence = i });
    }
}

public class PlanSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ActivityId { get; set; }
    public PlanActivity? Activity { get; set; }
    public int Sequence { get; set; }
    public SessionStatus Status { get; set; } = SessionStatus.Pending;
    public Guid? VisitId { get; set; }
    public DateTime? CompletedAt { get; set; }
    public string? CompletedBy { get; set; }
}
