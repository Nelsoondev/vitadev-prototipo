namespace VitaDev.Domain;

public class ServiceRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public Guid PatientId { get; set; }
    public Guid SessionId { get; set; }
    public Guid? VisitId { get; set; }
    public string ServiceType { get; set; } = "";
    public string ActivityName { get; set; } = "";
    public Guid RequestedByUserId { get; set; }
    public string RequestedByName { get; set; } = "";
    public string Address { get; set; } = "";
    public string District { get; set; } = "";
    public DateOnly PreferredDate { get; set; }
    public TimeOnly PreferredStart { get; set; }
    public string Notes { get; set; } = "";
    public RequestStatus Status { get; set; } = RequestStatus.PendingAssignment;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>HU09: la solicitud siempre nace de una sesión pendiente de un plan confirmado.</summary>
    public static ServiceRequest Create(CarePlan? plan, PlanSession? session, Patient patient, User requester,
        DateOnly date, TimeOnly start, string notes, DateOnly today, string code)
    {
        if (plan is null || plan.Status != PlanStatus.Confirmed)
            throw new DomainException("no_plan", "El paciente no tiene un plan domiciliario confirmado; no se puede crear una solicitud desvinculada del plan.", status: 422);
        if (session is null || session.Activity is null || session.Activity.PlanId != plan.Id)
            throw new DomainException("invalid_activity", "Selecciona una actividad del plan.", status: 422);
        if (session.Status != SessionStatus.Pending)
            throw new DomainException("activity_not_pending", "Esa sesión del plan ya fue solicitada o realizada.", status: 422);
        if (date < today)
            throw DomainException.Validation("La fecha no puede ser pasada.", new Dictionary<string, string[]> { ["preferredDate"] = ["Elige una fecha desde hoy."] });
        if (!Catalog.Blocks.Contains(start))
            throw DomainException.Validation("Franja horaria no válida.", new Dictionary<string, string[]> { ["preferredStart"] = ["Elige una franja disponible."] });

        session.Status = SessionStatus.Requested;
        return new ServiceRequest
        {
            Code = code, PatientId = patient.Id, SessionId = session.Id, ServiceType = session.Activity.ServiceType,
            ActivityName = $"{session.Activity.Name} · sesión {session.Sequence}/{session.Activity.TotalSessions}",
            RequestedByUserId = requester.Id, RequestedByName = requester.DisplayName, Address = patient.Address,
            District = patient.District, PreferredDate = date, PreferredStart = start, Notes = notes.Trim()
        };
    }
}

public class Visit
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = "";
    public Guid RequestId { get; set; }
    public Guid PatientId { get; set; }
    public Guid SessionId { get; set; }
    public string ServiceType { get; set; } = "";
    public string ActivityName { get; set; } = "";
    public string Address { get; set; } = "";
    public string District { get; set; } = "";
    public Guid? ProviderId { get; set; }
    public string? ProviderName { get; set; }
    public Guid? SlotId { get; set; }
    public DateOnly Date { get; set; }
    public TimeOnly Start { get; set; }
    public TimeOnly End { get; set; }
    public VisitStatus Status { get; set; } = VisitStatus.PendingAssignment;
    public bool RequiresReplacement { get; set; }
    public string? AbsenceReason { get; set; }
    public List<VisitAssignment> Assignments { get; set; } = [];
    public List<VisitChange> Changes { get; set; } = [];
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public VisitChange? PendingChange => Changes.FirstOrDefault(c => c.Status == ChangeStatus.PendingConfirmation);

    public static Visit FromRequest(ServiceRequest r, string code) => new()
    {
        Code = code, RequestId = r.Id, PatientId = r.PatientId, SessionId = r.SessionId, ServiceType = r.ServiceType,
        ActivityName = r.ActivityName, Address = r.Address, District = r.District, Date = r.PreferredDate,
        Start = r.PreferredStart, End = r.PreferredStart.Add(Catalog.BlockLength)
    };

    /// <summary>HU10: asigna un prestador aprobado, compatible y disponible.</summary>
    public void Assign(Provider provider, AvailabilitySlot slot, ServiceRequest request, DateTime now)
    {
        if (Status != VisitStatus.PendingAssignment)
            throw new DomainException("invalid_state", "La visita no está pendiente de asignación.");
        EnsureCandidate(provider, slot);
        slot.Reserve(Id);
        ProviderId = provider.Id;
        ProviderName = provider.FullName;
        SlotId = slot.Id;
        Date = slot.Date;
        Start = slot.Start;
        End = slot.End;
        Status = VisitStatus.PendingAcceptance;
        request.Status = RequestStatus.PendingAcceptance;
        Assignments.Add(new VisitAssignment
        {
            VisitId = Id, ProviderId = provider.Id, ProviderName = provider.FullName, Date = slot.Date,
            Start = slot.Start, Kind = AssignmentKind.Initial, CreatedAt = now
        });
    }

    private void EnsureCandidate(Provider provider, AvailabilitySlot slot)
    {
        var reason = provider.IneligibilityReason(ServiceType, District);
        if (reason is not null)
            throw new DomainException("not_eligible", $"{provider.FullName} no es elegible: {reason}.");
        if (slot.ProviderId != provider.Id || slot.Status != SlotStatus.Free)
            throw new DomainException("slot_unavailable", "La franja seleccionada no está disponible.");
    }

    private VisitAssignment CurrentAssignment(Guid providerId) =>
        Assignments.Where(a => a.ProviderId == providerId && a.Status == AssignmentStatus.Proposed)
            .OrderByDescending(a => a.CreatedAt).FirstOrDefault()
        ?? throw new ForbiddenException("Esta visita no está asignada a ti.");

    /// <summary>HU11-E1: el prestador acepta; la franja pasa a Ocupada.</summary>
    public void Accept(Guid providerId, AvailabilitySlot slot, ServiceRequest request, PlanSession session, DateTime now)
    {
        if (Status != VisitStatus.PendingAcceptance || ProviderId != providerId)
            throw new ForbiddenException("Esta visita no está pendiente de tu aceptación.");
        var a = CurrentAssignment(providerId);
        a.Status = AssignmentStatus.Accepted;
        a.RespondedAt = now;
        slot.Occupy(Id);
        Status = VisitStatus.Confirmed;
        request.Status = RequestStatus.Confirmed;
        session.Status = SessionStatus.Scheduled;
        session.VisitId = Id;
    }

    /// <summary>HU11-E2: el rechazo exige motivo y devuelve la solicitud al coordinador.</summary>
    public void Reject(Guid providerId, string reason, AvailabilitySlot slot, ServiceRequest request, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(reason))
            throw DomainException.Validation("Indica el motivo del rechazo.", new Dictionary<string, string[]> { ["reason"] = ["El motivo es obligatorio."] });
        if (Status != VisitStatus.PendingAcceptance || ProviderId != providerId)
            throw new ForbiddenException("Esta visita no está pendiente de tu aceptación.");
        var a = CurrentAssignment(providerId);
        a.Status = AssignmentStatus.Rejected;
        a.Reason = reason.Trim();
        a.RespondedAt = now;
        slot.Release();
        ProviderId = null;
        ProviderName = null;
        SlotId = null;
        Status = VisitStatus.PendingAssignment;
        request.Status = RequestStatus.PendingAssignment;
    }

    /// <summary>HU12: solo el profesional asignado registra la atención de una visita confirmada.</summary>
    public void Complete(Guid providerId, ServiceRequest request, PlanSession session, string providerName, DateTime now)
    {
        if (ProviderId != providerId)
            throw new ForbiddenException("Solo el profesional asignado a esta visita puede registrar la atención.");
        if (Status != VisitStatus.Confirmed)
            throw new DomainException("invalid_state", "Solo se registra la atención de una visita confirmada.");
        if (PendingChange is not null)
            throw new DomainException("pending_change", "La visita tiene un cambio pendiente de confirmación.");
        Status = VisitStatus.Done;
        request.Status = RequestStatus.Done;
        session.Status = SessionStatus.Done;
        session.CompletedAt = now;
        session.CompletedBy = providerName;
    }

    /// <summary>Simula la ausencia del prestador asignado: la visita queda pendiente de reemplazo o reprogramación.</summary>
    public void MarkAbsence(string reason)
    {
        if (Status != VisitStatus.Confirmed)
            throw new DomainException("invalid_state", "Solo se puede registrar la ausencia en una visita confirmada.");
        if (string.IsNullOrWhiteSpace(reason))
            throw DomainException.Validation("Indica el motivo de la ausencia.", new Dictionary<string, string[]> { ["reason"] = ["El motivo es obligatorio."] });
        RequiresReplacement = true;
        AbsenceReason = reason.Trim();
    }

    private void EnsureChangeable()
    {
        if (Status != VisitStatus.Confirmed)
            throw new DomainException("invalid_state", "Solo se pueden modificar visitas confirmadas.");
        if (PendingChange is not null)
            throw new DomainException("pending_change", "Ya existe un cambio pendiente de confirmación para esta visita.");
    }

    /// <summary>HU15: propone una nueva franja del mismo prestador conservando la original.</summary>
    public VisitChange ProposeReschedule(AvailabilitySlot? proposed, string reason, string actor, DateTime now)
    {
        EnsureChangeable();
        if (string.IsNullOrWhiteSpace(reason))
            throw DomainException.Validation("Indica el motivo de la reprogramación.", new Dictionary<string, string[]> { ["reason"] = ["El motivo es obligatorio."] });
        if (proposed is null || proposed.ProviderId != ProviderId || proposed.Status != SlotStatus.Free)
            throw new DomainException("no_availability", "No hay disponibilidad para la fecha propuesta. La visita original se mantiene sin cambios.");
        proposed.Reserve(Id);
        var change = new VisitChange
        {
            VisitId = Id, Type = ChangeType.Reschedule, Reason = reason.Trim(), CreatedBy = actor, CreatedAt = now,
            OriginalDate = Date, OriginalStart = Start, OriginalProviderId = ProviderId, OriginalProviderName = ProviderName,
            ProposedDate = proposed.Date, ProposedStart = proposed.Start, ProposedSlotId = proposed.Id,
            NewProviderId = ProviderId, NewProviderName = ProviderName
        };
        Changes.Add(change);
        return change;
    }

    /// <summary>HU16: propone un sustituto aprobado y compatible en la misma franja.</summary>
    public VisitChange ProposeReplacement(Provider substitute, AvailabilitySlot slot, string reason, string actor, DateTime now)
    {
        EnsureChangeable();
        if (substitute.Id == ProviderId)
            throw new DomainException("same_provider", "El sustituto debe ser un prestador distinto al asignado.");
        EnsureCandidate(substitute, slot);
        if (slot.Date != Date || slot.Start != Start)
            throw new DomainException("slot_unavailable", "El sustituto debe estar disponible en la misma franja de la visita.");
        slot.Reserve(Id);
        var change = new VisitChange
        {
            VisitId = Id, Type = ChangeType.Replacement,
            Reason = string.IsNullOrWhiteSpace(reason) ? AbsenceReason ?? "Ausencia del prestador" : reason.Trim(),
            CreatedBy = actor, CreatedAt = now, OriginalDate = Date, OriginalStart = Start,
            OriginalProviderId = ProviderId, OriginalProviderName = ProviderName, ProposedDate = Date, ProposedStart = Start,
            ProposedSlotId = slot.Id, NewProviderId = substitute.Id, NewProviderName = substitute.FullName
        };
        Changes.Add(change);
        Assignments.Add(new VisitAssignment
        {
            VisitId = Id, ProviderId = substitute.Id, ProviderName = substitute.FullName, Date = Date, Start = Start,
            Kind = AssignmentKind.Replacement, CreatedAt = now, Reason = change.Reason
        });
        return change;
    }

    /// <summary>Confirma un cambio pendiente: lo acepta el prestador que atenderá la nueva franja.</summary>
    public void AcceptChange(VisitChange change, Guid providerId, AvailabilitySlot oldSlot, AvailabilitySlot newSlot, DateTime now)
    {
        if (change.Status != ChangeStatus.PendingConfirmation) throw new DomainException("invalid_state", "El cambio ya fue resuelto.");
        if (change.NewProviderId != providerId) throw new ForbiddenException("Este cambio no está dirigido a ti.");

        if (change.Type == ChangeType.Replacement)
        {
            foreach (var prev in Assignments.Where(a => a.ProviderId == change.OriginalProviderId && a.Status == AssignmentStatus.Accepted))
            {
                prev.Status = AssignmentStatus.Replaced;
                prev.Reason = change.Reason;
            }
            var proposed = Assignments.Last(a => a.ProviderId == providerId && a.Status == AssignmentStatus.Proposed);
            proposed.Status = AssignmentStatus.Accepted;
            proposed.RespondedAt = now;
            ProviderId = change.NewProviderId;
            ProviderName = change.NewProviderName;
        }

        oldSlot.Release();
        newSlot.Occupy(Id);
        SlotId = newSlot.Id;
        Date = newSlot.Date;
        Start = newSlot.Start;
        End = newSlot.End;
        RequiresReplacement = false;
        change.Status = ChangeStatus.Confirmed;
        change.ResolvedAt = now;
    }

    public void RejectChange(VisitChange change, Guid providerId, string reason, AvailabilitySlot proposedSlot, DateTime now)
    {
        if (change.Status != ChangeStatus.PendingConfirmation) throw new DomainException("invalid_state", "El cambio ya fue resuelto.");
        if (change.NewProviderId != providerId) throw new ForbiddenException("Este cambio no está dirigido a ti.");
        if (string.IsNullOrWhiteSpace(reason))
            throw DomainException.Validation("Indica el motivo.", new Dictionary<string, string[]> { ["reason"] = ["El motivo es obligatorio."] });
        proposedSlot.Release();
        if (change.Type == ChangeType.Replacement)
        {
            var proposed = Assignments.Last(a => a.ProviderId == providerId && a.Status == AssignmentStatus.Proposed);
            proposed.Status = AssignmentStatus.Rejected;
            proposed.Reason = reason.Trim();
            proposed.RespondedAt = now;
        }
        change.Status = ChangeStatus.Rejected;
        change.RejectReason = reason.Trim();
        change.ResolvedAt = now;
    }
}

public class VisitAssignment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VisitId { get; set; }
    public Guid ProviderId { get; set; }
    public string ProviderName { get; set; } = "";
    public AssignmentKind Kind { get; set; }
    public AssignmentStatus Status { get; set; } = AssignmentStatus.Proposed;
    public DateOnly Date { get; set; }
    public TimeOnly Start { get; set; }
    public string? Reason { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RespondedAt { get; set; }
}

public class VisitChange
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VisitId { get; set; }
    public ChangeType Type { get; set; }
    public ChangeStatus Status { get; set; } = ChangeStatus.PendingConfirmation;
    public string Reason { get; set; } = "";
    public string CreatedBy { get; set; } = "";
    public DateOnly OriginalDate { get; set; }
    public TimeOnly OriginalStart { get; set; }
    public Guid? OriginalProviderId { get; set; }
    public string? OriginalProviderName { get; set; }
    public DateOnly ProposedDate { get; set; }
    public TimeOnly ProposedStart { get; set; }
    public Guid ProposedSlotId { get; set; }
    public Guid? NewProviderId { get; set; }
    public string? NewProviderName { get; set; }
    public string? RejectReason { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAt { get; set; }
}

public class CareRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid VisitId { get; set; }
    public Guid PatientId { get; set; }
    public Guid ProviderId { get; set; }
    public string ProviderName { get; set; } = "";
    public DateTime PerformedAt { get; set; }
    public string Activity { get; set; } = "";
    public string Observations { get; set; } = "";
    public string? BloodPressure { get; set; }
    public int? HeartRate { get; set; }
    public decimal? Temperature { get; set; }
    public int? OxygenSaturation { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
