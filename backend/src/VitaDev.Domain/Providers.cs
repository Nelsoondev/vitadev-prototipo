namespace VitaDev.Domain;

public class Provider
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string FullName { get; set; } = "";
    public string DocumentNumber { get; set; } = "";
    public string LicenseNumber { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public List<string> Services { get; set; } = [];
    public string Specialty { get; set; } = "";
    public string Competencies { get; set; } = "";
    public List<string> Districts { get; set; } = [];
    public ProviderStatus Status { get; set; } = ProviderStatus.PendingReview;
    public string? ReviewReason { get; set; }
    public string? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    /// <summary>Profesional con autorización para emitir/confirmar planes clínicos (p. ej. médico tratante).</summary>
    public bool CanConfirmPlans { get; set; }
    public decimal VisitFee { get; set; } = 80m;
    public List<ProviderDocument> Documents { get; set; } = [];
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public bool IsApproved => Status == ProviderStatus.Approved;

    public static Provider Apply(string fullName, string documentNumber, string licenseNumber, string phone, string email,
        IReadOnlyList<string> services, string specialty, string competencies, IReadOnlyList<string> districts,
        IReadOnlyList<(string Type, string FileName)> documents)
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(fullName)) errors["fullName"] = ["Nombre completo es obligatorio."];
        if (string.IsNullOrWhiteSpace(documentNumber)) errors["documentNumber"] = ["Documento es obligatorio."];
        if (services.Count == 0) errors["services"] = ["Selecciona al menos un servicio."];
        if (districts.Count == 0) errors["districts"] = ["Selecciona al menos un distrito de cobertura."];
        else if (districts.Any(d => !Catalog.Districts.Contains(d)))
            errors["districts"] = ["Hay distritos fuera de la cobertura inicial."];
        var missing = Catalog.RequiredDocuments
            .Where(req => !documents.Any(d => d.Type == req && !string.IsNullOrWhiteSpace(d.FileName)))
            .ToArray();
        if (missing.Length > 0)
            errors["documents"] = missing.Select(m => $"Falta el documento obligatorio: {m}.").ToArray();
        if (errors.Count > 0)
            throw DomainException.Validation(
                missing.Length > 0 ? $"Falta documentación obligatoria: {string.Join(", ", missing)}." : "Completa los datos obligatorios.",
                errors);

        return new Provider
        {
            FullName = fullName.Trim(), DocumentNumber = documentNumber.Trim(), LicenseNumber = licenseNumber.Trim(),
            Phone = phone.Trim(), Email = email.Trim(), Services = services.ToList(), Specialty = specialty.Trim(),
            Competencies = competencies.Trim(), Districts = districts.ToList(),
            Documents = documents.Select(d => new ProviderDocument { Type = d.Type, FileName = d.FileName }).ToList()
        };
    }

    public void Review(ProviderStatus decision, string? reason, string reviewer, DateTime now)
    {
        if (decision is ProviderStatus.PendingReview)
            throw new DomainException("invalid_decision", "Decisión de verificación no válida.");
        if (decision is ProviderStatus.Observed or ProviderStatus.Rejected && string.IsNullOrWhiteSpace(reason))
            throw DomainException.Validation("El motivo es obligatorio al observar o rechazar.",
                new Dictionary<string, string[]> { ["reason"] = ["Indica el motivo de la decisión."] });
        Status = decision;
        ReviewReason = reason?.Trim();
        ReviewedBy = reviewer;
        ReviewedAt = now;
    }

    /// <summary>Motivo por el que no es elegible para una visita, o null si es elegible.</summary>
    public string? IneligibilityReason(string service, string district) =>
        Status switch
        {
            ProviderStatus.PendingReview => "Pendiente de verificación",
            ProviderStatus.Observed => "Documentación observada",
            ProviderStatus.Rejected => "Solicitud rechazada",
            _ when !Services.Contains(service) => $"No ofrece {service}",
            _ when !Districts.Contains(district) => $"No cubre {district}",
            _ => null
        };
}

public class ProviderDocument
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProviderId { get; set; }
    public string Type { get; set; } = "";
    public string FileName { get; set; } = "";
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
}

public class AvailabilitySlot
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProviderId { get; set; }
    public DateOnly Date { get; set; }
    public TimeOnly Start { get; set; }
    public TimeOnly End { get; set; }
    public SlotStatus Status { get; set; } = SlotStatus.Free;
    public Guid? VisitId { get; set; }

    public void Reserve(Guid visitId)
    {
        if (Status != SlotStatus.Free)
            throw new DomainException("slot_unavailable", "La franja ya no está libre.");
        Status = SlotStatus.Reserved;
        VisitId = visitId;
    }

    public void Occupy(Guid visitId)
    {
        if (Status == SlotStatus.Occupied && VisitId != visitId)
            throw new DomainException("slot_unavailable", "La franja está ocupada por otra visita.");
        Status = SlotStatus.Occupied;
        VisitId = visitId;
    }

    public void Release()
    {
        Status = SlotStatus.Free;
        VisitId = null;
    }

    /// <summary>HU08-E2: no se puede publicar como libre una franja con visita.</summary>
    public void PublishAsFree()
    {
        if (Status != SlotStatus.Free)
            throw new DomainException("slot_occupied",
                Status == SlotStatus.Occupied
                    ? "Esta franja está ocupada por una visita aceptada y no puede publicarse como libre."
                    : "Esta franja está reservada para una visita pendiente de aceptación.");
    }
}
