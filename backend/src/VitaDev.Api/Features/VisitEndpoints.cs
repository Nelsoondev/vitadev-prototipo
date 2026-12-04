using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Infrastructure;
using VitaDev.Domain;

namespace VitaDev.Api.Features;

/// <summary>
/// HU11 aceptar/rechazar (P16) · HU12 registro de atención (P18) · HU13 historial (P19) · P17 próximas visitas ·
/// HU15 reprogramación (P20) · HU16 reemplazo (P21).
/// </summary>
public static class VisitEndpoints
{
    public record ReasonInput(string? Reason);

    public record CareRecordInput(DateTime? PerformedAt, string? Activity, string? Observations, string? BloodPressure,
        int? HeartRate, decimal? Temperature, int? OxygenSaturation);

    public record RescheduleInput(Guid? SlotId, DateOnly? Date, string? Reason);

    public record ReplacementInput(Guid ProviderId, Guid SlotId, string? Reason);

    public static void MapVisits(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Visitas, seguimiento y cambios");

        // P17: visitas visibles según rol y permisos.
        g.MapGet("/visits", async (Guid? patientId, string? scope, Session s) =>
        {
            var me = s.Me;
            var q = s.Db.Visits.Include(v => v.Changes).AsQueryable();
            switch (me.Role)
            {
                case Role.Coordinator:
                    if (patientId is not null) q = q.Where(v => v.PatientId == patientId);
                    break;
                case Role.Provider:
                    var pid = me.ProviderId;
                    var targetedChanges = s.Db.VisitChanges.Where(c => c.NewProviderId == pid && c.Status == ChangeStatus.PendingConfirmation).Select(c => c.VisitId);
                    q = q.Where(v => v.ProviderId == pid || targetedChanges.Contains(v.Id));
                    break;
                default:
                    if (patientId is null) throw new DomainException("patient_required", "Selecciona un paciente.", status: 400);
                    await s.EnsureCanAccessPatient(patientId.Value, AccessScope.History);
                    q = q.Where(v => v.PatientId == patientId);
                    break;
            }
            if (scope == "upcoming")
                q = q.Where(v => v.Status != VisitStatus.Done && v.Status != VisitStatus.Cancelled);
            var visits = await q.ToListAsync();
            var patients = await s.Db.Patients.ToDictionaryAsync(p => p.Id, p => p.FullName);
            return visits.OrderBy(v => v.Date).ThenBy(v => v.Start).Select(v => Summary(v, patients.GetValueOrDefault(v.PatientId), me));
        });

        g.MapGet("/visits/{id:guid}", async (Guid id, Session s) =>
        {
            var v = await LoadVisit(s, id);
            await EnsureCanSeeVisit(s, v);
            var patient = await s.Db.Patients.FindAsync(v.PatientId);
            var record = await s.Db.CareRecords.FirstOrDefaultAsync(r => r.VisitId == id);
            var timeline = await s.Db.AuditEvents.Where(a => a.VisitId == id).OrderBy(a => a.CreatedAt).ToListAsync();
            var session = await s.Db.PlanSessions.Include(x => x.Activity).FirstOrDefaultAsync(x => x.Id == v.SessionId);
            return new
            {
                visit = Summary(v, patient?.FullName, s.Me),
                patient = patient is null ? null : new { patient.Id, patient.FullName, patient.Address, patient.District, patient.Phone, patient.Diagnosis },
                activity = session?.Activity is null ? null : new { session.Activity.Name, session.Activity.DurationMinutes, session.Activity.Observations, session.Activity.Frequency },
                assignments = v.Assignments.OrderBy(a => a.CreatedAt).Select(a => new { a.Id, a.ProviderId, a.ProviderName, a.Kind, a.Status, a.Reason, a.Date, a.Start, a.CreatedAt, a.RespondedAt }),
                changes = v.Changes.OrderBy(c => c.CreatedAt).Select(ShapeChange),
                careRecord = record,
                timeline = timeline.Select(t => new { t.Id, t.Action, t.Description, t.ActorName, t.ActorRole, t.CreatedAt })
            };
        });

        // HU11-E1
        g.MapPost("/visits/{id:guid}/accept", async (Guid id, Session s) =>
        {
            var providerId = s.RequireProviderId();
            var v = await LoadVisit(s, id);
            var slot = await s.Db.Slots.FindAsync(v.SlotId) ?? throw new NotFoundException("Franja");
            var request = await s.Db.ServiceRequests.FindAsync(v.RequestId) ?? throw new NotFoundException("Solicitud");
            var session = await s.Db.PlanSessions.FindAsync(v.SessionId) ?? throw new NotFoundException("Sesión");
            v.Accept(providerId, slot, request, session, s.Now);
            s.Audit("Visit", v.Id, "accepted", $"{s.Me.Name} aceptó la visita · franja {slot.Date:dd/MM} {slot.Start:HH\\:mm} ocupada", v.PatientId, v.Id);
            s.Notify(await s.UsersOfPatient(v.PatientId), "Visita confirmada", $"{v.ProviderName} confirmó la visita del {v.Date:dd/MM} a las {v.Start:HH\\:mm}.", "/visitas");
            s.Notify(await s.Coordinators(), "Visita aceptada", $"{v.Code} · {v.ProviderName}", "/coordinador/visitas");
            s.Publish("visits", "requests", "availability", "plans");
            await s.CommitAsync();
            return Results.Ok();
        });

        // HU11-E2
        g.MapPost("/visits/{id:guid}/reject", async (Guid id, ReasonInput b, Session s) =>
        {
            var providerId = s.RequireProviderId();
            var v = await LoadVisit(s, id);
            var slot = await s.Db.Slots.FindAsync(v.SlotId) ?? throw new NotFoundException("Franja");
            var request = await s.Db.ServiceRequests.FindAsync(v.RequestId) ?? throw new NotFoundException("Solicitud");
            v.Reject(providerId, b.Reason ?? "", slot, request, s.Now);
            s.Audit("Visit", v.Id, "rejected", $"{s.Me.Name} rechazó la visita: {b.Reason}", v.PatientId, v.Id);
            s.Notify(await s.Coordinators(), "Visita rechazada · reasignar", $"{request.Code}: {b.Reason}", "/coordinador/solicitudes");
            s.Publish("visits", "requests", "availability");
            await s.CommitAsync();
            return Results.Ok();
        });

        // HU12: registro de atención por el profesional asignado.
        g.MapPost("/visits/{id:guid}/care-record", async (Guid id, CareRecordInput b, Session s) =>
        {
            var me = s.Me;
            if (me.Role != Role.Provider) throw new ForbiddenException("Solo el profesional asignado puede registrar la atención.");
            var v = await LoadVisit(s, id);
            var errors = new Dictionary<string, string[]>();
            if (string.IsNullOrWhiteSpace(b.Activity)) errors["activity"] = ["Indica la actividad realizada."];
            if (string.IsNullOrWhiteSpace(b.Observations)) errors["observations"] = ["Registra las observaciones de la atención."];
            if (b.PerformedAt is null) errors["performedAt"] = ["Indica la fecha y hora de la atención."];
            if (v.ProviderId != me.ProviderId) throw new ForbiddenException("Solo el profesional asignado a esta visita puede registrar la atención.");
            if (errors.Count > 0) throw DomainException.Validation("Completa el registro de atención.", errors);
            var request = await s.Db.ServiceRequests.FindAsync(v.RequestId) ?? throw new NotFoundException("Solicitud");
            var session = await s.Db.PlanSessions.FindAsync(v.SessionId) ?? throw new NotFoundException("Sesión");
            var provider = await s.Db.Providers.FindAsync(me.ProviderId) ?? throw new NotFoundException("Prestador");
            v.Complete(me.ProviderId!.Value, request, session, provider.FullName, s.Now);
            var performedAt = DateTime.SpecifyKind(b.PerformedAt!.Value, DateTimeKind.Utc);
            session.CompletedAt = performedAt;
            s.Db.CareRecords.Add(new CareRecord
            {
                VisitId = v.Id, PatientId = v.PatientId, ProviderId = provider.Id, ProviderName = provider.FullName,
                PerformedAt = performedAt, Activity = b.Activity!.Trim(), Observations = b.Observations!.Trim(),
                BloodPressure = b.BloodPressure, HeartRate = b.HeartRate, Temperature = b.Temperature, OxygenSaturation = b.OxygenSaturation,
                CreatedAt = s.Now
            });
            // Complementaria HU19: se genera el cobro simulado de la visita.
            s.Db.Payments.Add(new Payment
            {
                Code = $"PAG-{await s.NextNumber(s.Db.Payments):0000}", PatientId = v.PatientId, VisitId = v.Id, ProviderId = provider.Id,
                Concept = $"{v.ServiceType} · {v.Code}", Amount = provider.VisitFee, CreatedAt = s.Now
            });
            s.Audit("Visit", v.Id, "completed", $"{provider.FullName} registró la atención · actividad Realizada", v.PatientId, v.Id);
            s.Notify(await s.UsersOfPatient(v.PatientId), "Atención registrada", $"{v.ActivityName} quedó como Realizada.", "/historial");
            s.Publish("visits", "plans", "history", "payments");
            await s.CommitAsync();
            return Results.Ok();
        });

        // HU13 · P19: historial de atenciones del paciente.
        g.MapGet("/patients/{id:guid}/history", async (Guid id, Session s) =>
        {
            await s.EnsureCanAccessPatient(id, AccessScope.History);
            var visits = await s.Db.Visits.Include(v => v.Changes).Include(v => v.Assignments).Where(v => v.PatientId == id).ToListAsync();
            var records = await s.Db.CareRecords.Where(r => r.PatientId == id).ToDictionaryAsync(r => r.VisitId);
            var events = await s.Db.AuditEvents.Where(a => a.PatientId == id).OrderByDescending(a => a.CreatedAt).Take(60).ToListAsync();
            return new
            {
                items = visits.OrderByDescending(v => v.Date).ThenByDescending(v => v.Start).Select(v => new
                {
                    v.Id, v.Code, v.Date, v.Start, v.End, v.ServiceType, v.ActivityName, v.ProviderName, v.Status,
                    historyStatus = v.Status switch { VisitStatus.Done => "Realizada", VisitStatus.Cancelled => "Cancelada", _ => "Pendiente" },
                    v.RequiresReplacement,
                    changes = v.Changes.OrderBy(c => c.CreatedAt).Select(ShapeChange),
                    replacedProviders = v.Assignments.Where(a => a.Status == AssignmentStatus.Replaced).Select(a => a.ProviderName),
                    record = records.TryGetValue(v.Id, out var r)
                        ? new { r.PerformedAt, r.Activity, r.Observations, r.ProviderName, r.BloodPressure, r.HeartRate, r.Temperature, r.OxygenSaturation }
                        : null
                }),
                events = events.Select(e => new { e.Id, e.EntityType, e.Action, e.Description, e.ActorName, e.ActorRole, e.CreatedAt, e.VisitId })
            };
        });

        // ---- Cambios de visita (HU15, HU16) ----

        // Simula la ausencia del prestador asignado.
        g.MapPost("/visits/{id:guid}/absence", async (Guid id, ReasonInput b, Session s) =>
        {
            s.Require(Role.Coordinator);
            var v = await LoadVisit(s, id);
            v.MarkAbsence(b.Reason ?? "");
            s.Audit("Visit", v.Id, "absence", $"Ausencia registrada de {v.ProviderName}: {b.Reason}", v.PatientId, v.Id);
            s.Notify(await s.UsersOfPatient(v.PatientId), "Cambio en tu visita",
                $"{v.ProviderName} no podrá asistir el {v.Date:dd/MM}. Estamos gestionando una solución.", "/visitas");
            s.Publish("visits");
            await s.CommitAsync();
            return Results.Ok();
        });

        // P20: franjas libres del mismo prestador para la fecha propuesta.
        g.MapGet("/visits/{id:guid}/reschedule-options", async (Guid id, DateOnly date, Session s) =>
        {
            s.Require(Role.Coordinator);
            var v = await LoadVisit(s, id);
            var slots = await s.Db.Slots.Where(x => x.ProviderId == v.ProviderId && x.Date == date && x.Status == SlotStatus.Free)
                .OrderBy(x => x.Start).ToListAsync();
            return new { date, providerName = v.ProviderName, slots = slots.Select(x => new { x.Id, x.Date, x.Start, x.End }) };
        });

        // HU15: queda Pendiente de confirmación conservando la fecha original.
        g.MapPost("/visits/{id:guid}/reschedule", async (Guid id, RescheduleInput b, Session s) =>
        {
            var me = s.Require(Role.Coordinator);
            var v = await LoadVisit(s, id);
            var slot = b.SlotId is { } sid ? await s.Db.Slots.FindAsync(sid) : null;
            var change = v.ProposeReschedule(slot, b.Reason ?? "", me.Name, s.Now);
            s.Audit("Visit", v.Id, "reschedule_proposed",
                $"Reprogramación propuesta: {change.OriginalDate:dd/MM} {change.OriginalStart:HH\\:mm} → {change.ProposedDate:dd/MM} {change.ProposedStart:HH\\:mm} ({change.Reason})", v.PatientId, v.Id);
            s.Notify(await s.UsersOfProvider(v.ProviderId), "Reprogramación por confirmar",
                $"{v.Code}: nueva fecha {change.ProposedDate:dd/MM} {change.ProposedStart:HH\\:mm}", "/prestador/visitas");
            s.Publish("visits", "availability");
            await s.CommitAsync();
            return Results.Ok(ShapeChange(change));
        });

        // P21: candidatos compatibles para reemplazo en la misma franja.
        g.MapGet("/visits/{id:guid}/replacement-candidates", async (Guid id, Session s) =>
        {
            s.Require(Role.Coordinator);
            var v = await LoadVisit(s, id);
            return await SchedulingEndpoints.Candidates(s, v.ServiceType, v.District, v.Date, v.Start, v.ProviderId, sameBlockOnly: true);
        });

        // HU16: propone un sustituto; la visita se reasigna cuando el sustituto acepta.
        g.MapPost("/visits/{id:guid}/replacement", async (Guid id, ReplacementInput b, Session s) =>
        {
            var me = s.Require(Role.Coordinator);
            var v = await LoadVisit(s, id);
            var substitute = await s.Db.Providers.FindAsync(b.ProviderId) ?? throw new NotFoundException("Prestador");
            var slot = await s.Db.Slots.FindAsync(b.SlotId) ?? throw new NotFoundException("Franja");
            var change = v.ProposeReplacement(substitute, slot, b.Reason ?? "", me.Name, s.Now);
            s.Audit("Visit", v.Id, "replacement_proposed",
                $"Reemplazo propuesto: {change.OriginalProviderName} → {substitute.FullName} ({change.Reason})", v.PatientId, v.Id);
            s.Notify(await s.UsersOfProvider(substitute.Id), "Solicitud de reemplazo",
                $"{v.Code} · {v.ActivityName} · {v.Date:dd/MM} {v.Start:HH\\:mm}", "/prestador/visitas");
            s.Publish("visits", "availability");
            await s.CommitAsync();
            return Results.Ok(ShapeChange(change));
        });

        g.MapPost("/changes/{id:guid}/accept", async (Guid id, Session s) =>
        {
            var providerId = s.RequireProviderId();
            var change = await s.Db.VisitChanges.FindAsync(id) ?? throw new NotFoundException("Cambio");
            var v = await LoadVisit(s, change.VisitId);
            var oldSlot = await s.Db.Slots.FindAsync(v.SlotId) ?? throw new NotFoundException("Franja");
            var newSlot = await s.Db.Slots.FindAsync(change.ProposedSlotId) ?? throw new NotFoundException("Franja");
            v.AcceptChange(change, providerId, oldSlot, newSlot, s.Now);
            var desc = change.Type == ChangeType.Reschedule
                ? $"Reprogramación confirmada: ahora {v.Date:dd/MM} {v.Start:HH\\:mm} (original {change.OriginalDate:dd/MM} {change.OriginalStart:HH\\:mm})"
                : $"Reemplazo confirmado: {change.NewProviderName} atenderá en lugar de {change.OriginalProviderName}";
            s.Audit("Visit", v.Id, change.Type == ChangeType.Reschedule ? "reschedule_confirmed" : "replacement_confirmed", desc, v.PatientId, v.Id);
            s.Notify(await s.UsersOfPatient(v.PatientId), "Visita actualizada", desc, "/visitas");
            s.Notify(await s.Coordinators(), "Cambio confirmado", $"{v.Code}: {desc}", "/coordinador/visitas");
            if (change.Type == ChangeType.Replacement)
                s.Notify(await s.UsersOfProvider(change.OriginalProviderId), "Visita reasignada", $"{v.Code} fue reasignada a {change.NewProviderName}.", "/prestador/visitas");
            s.Publish("visits", "availability", "plans", "history");
            await s.CommitAsync();
            return Results.Ok();
        });

        g.MapPost("/changes/{id:guid}/reject", async (Guid id, ReasonInput b, Session s) =>
        {
            var providerId = s.RequireProviderId();
            var change = await s.Db.VisitChanges.FindAsync(id) ?? throw new NotFoundException("Cambio");
            var v = await LoadVisit(s, change.VisitId);
            var proposed = await s.Db.Slots.FindAsync(change.ProposedSlotId) ?? throw new NotFoundException("Franja");
            v.RejectChange(change, providerId, b.Reason ?? "", proposed, s.Now);
            s.Audit("Visit", v.Id, "change_rejected", $"{s.Me.Name} rechazó el cambio propuesto: {b.Reason}", v.PatientId, v.Id);
            s.Notify(await s.Coordinators(), "Cambio rechazado", $"{v.Code}: {b.Reason}", "/coordinador/visitas");
            s.Publish("visits", "availability");
            await s.CommitAsync();
            return Results.Ok();
        });
    }

    private static async Task<Visit> LoadVisit(Session s, Guid id) =>
        await s.Db.Visits.Include(v => v.Assignments).Include(v => v.Changes).FirstOrDefaultAsync(v => v.Id == id)
        ?? throw new NotFoundException("Visita");

    private static async Task EnsureCanSeeVisit(Session s, Visit v)
    {
        var me = s.Me;
        if (me.Role == Role.Coordinator) return;
        if (me.Role == Role.Provider)
        {
            if (v.ProviderId == me.ProviderId || v.Assignments.Any(a => a.ProviderId == me.ProviderId) ||
                v.Changes.Any(c => c.NewProviderId == me.ProviderId)) return;
            throw new ForbiddenException("Esta visita no está asignada a ti.");
        }
        await s.EnsureCanAccessPatient(v.PatientId, AccessScope.History);
    }

    public static object ShapeChange(VisitChange c) => new
    {
        c.Id, c.VisitId, c.Type, c.Status, c.Reason, c.CreatedBy, c.OriginalDate, c.OriginalStart, c.OriginalProviderName,
        c.ProposedDate, c.ProposedStart, c.NewProviderId, c.NewProviderName, c.RejectReason, c.CreatedAt, c.ResolvedAt
    };

    private static object Summary(Visit v, string? patientName, CurrentUser me)
    {
        var pending = v.PendingChange;
        return new
        {
            v.Id, v.Code, v.RequestId, v.PatientId, patientName, v.ServiceType, v.ActivityName, v.Address, v.District,
            v.ProviderId, v.ProviderName, v.Date, v.Start, v.End, v.Status, v.RequiresReplacement, v.AbsenceReason,
            pendingChange = pending is null ? null : ShapeChange(pending),
            awaitingMe = me.Role == Role.Provider &&
                         ((v.Status == VisitStatus.PendingAcceptance && v.ProviderId == me.ProviderId) || pending?.NewProviderId == me.ProviderId)
        };
    }
}
