using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Infrastructure;
using VitaDev.Domain;

namespace VitaDev.Api.Features;

/// <summary>HU09 solicitud (P13) · HU10 bandeja y asignación (P14, P15).</summary>
public static class SchedulingEndpoints
{
    public record CreateRequest(Guid PatientId, Guid SessionId, DateOnly PreferredDate, TimeOnly PreferredStart, string? Notes);

    public record AssignInput(Guid ProviderId, Guid SlotId);

    public record CandidateSlot(Guid Id, DateOnly Date, TimeOnly Start, TimeOnly End, bool Preferred);

    public record CandidateDto(Guid Id, string FullName, string Specialty, List<string> Services, List<string> Districts,
        decimal VisitFee, bool MatchesPreferred, List<CandidateSlot> Slots);

    public static void MapScheduling(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Solicitudes y programación");

        // Sesiones del plan aptas para solicitar.
        g.MapGet("/patients/{id:guid}/requestable", async (Guid id, Session s) =>
        {
            await s.EnsureCanAccessPatient(id, AccessScope.Request);
            var plan = await PlanEndpoints.Load(s.Db, id);
            if (plan is null || plan.Status != PlanStatus.Confirmed)
                return Results.Ok(new { hasPlan = plan is not null, confirmed = false, activities = Array.Empty<object>() });
            var patient = await s.Db.Patients.FindAsync(id);
            return Results.Ok(new
            {
                hasPlan = true, confirmed = true, address = patient!.Address, district = patient.District,
                activities = plan.Activities.OrderBy(a => a.Order).Select(a => new
                {
                    a.Id, a.Name, a.ServiceType, a.Frequency, a.DurationMinutes, a.TotalSessions,
                    nextSession = a.Sessions.OrderBy(x => x.Sequence).Where(x => x.Status == SessionStatus.Pending)
                        .Select(x => new { x.Id, x.Sequence }).FirstOrDefault()
                })
            });
        });

        // HU09: el paciente o familiar autorizado solicita una sesión pendiente del plan.
        g.MapPost("/requests", async (CreateRequest b, Session s) =>
        {
            var me = s.Require(Role.Patient, Role.Family);
            await s.EnsureCanAccessPatient(b.PatientId, AccessScope.Request);
            var patient = await s.Db.Patients.FindAsync(b.PatientId) ?? throw new NotFoundException("Paciente");
            var plan = await s.Db.CarePlans.FirstOrDefaultAsync(p => p.PatientId == b.PatientId);
            var session = await s.Db.PlanSessions.Include(x => x.Activity).FirstOrDefaultAsync(x => x.Id == b.SessionId);
            var user = await s.Db.Users.FindAsync(me.Id) ?? throw new NotFoundException("Usuario");
            var code = $"SOL-{await s.NextNumber(s.Db.ServiceRequests):0000}";
            var request = ServiceRequest.Create(plan, session, patient, user, b.PreferredDate, b.PreferredStart, b.Notes ?? "", s.Today, code);
            request.CreatedAt = s.Now;
            s.Db.ServiceRequests.Add(request);
            s.Audit("ServiceRequest", request.Id, "created", $"Solicitud {code} creada por {me.Name}: {request.ActivityName}", b.PatientId);
            s.Notify(await s.Coordinators(), "Nueva solicitud de atención", $"{request.ActivityName} · {patient.FullName}", "/coordinador/solicitudes");
            s.Publish("requests", "plans");
            await s.CommitAsync();
            return Results.Ok(new { request.Id, request.Code, request.Status });
        });

        // P14: bandeja de solicitudes.
        g.MapGet("/requests", async (RequestStatus? status, Session s) =>
        {
            var me = s.Me;
            var q = s.Db.ServiceRequests.AsQueryable();
            if (me.Role == Role.Coordinator) { }
            else if (me.Role is Role.Patient or Role.Family)
            {
                var ids = await AccessiblePatientIds(s);
                q = q.Where(r => ids.Contains(r.PatientId));
            }
            else throw new ForbiddenException();
            if (status is not null) q = q.Where(r => r.Status == status);
            var list = await q.OrderByDescending(r => r.CreatedAt).ToListAsync();
            var patients = await s.Db.Patients.ToDictionaryAsync(p => p.Id, p => p.FullName);
            var visits = await s.Db.Visits.Where(v => list.Select(r => r.VisitId).Contains(v.Id)).ToDictionaryAsync(v => v.Id);
            return Results.Ok(list.Select(r => new
            {
                r.Id, r.Code, r.PatientId, patientName = patients.GetValueOrDefault(r.PatientId), r.ServiceType, r.ActivityName,
                r.District, r.Address, r.PreferredDate, r.PreferredStart, r.Status, r.RequestedByName, r.Notes, r.CreatedAt, r.VisitId,
                providerName = r.VisitId is { } vid && visits.TryGetValue(vid, out var v) ? v.ProviderName : null,
                rejections = r.VisitId is { } vid2 && visits.ContainsKey(vid2)
                    ? s.Db.VisitAssignments.Count(a => a.VisitId == vid2 && a.Status == AssignmentStatus.Rejected) : 0
            }));
        });

        g.MapGet("/requests/{id:guid}", async (Guid id, Session s) =>
        {
            s.Require(Role.Coordinator);
            var r = await s.Db.ServiceRequests.FindAsync(id) ?? throw new NotFoundException("Solicitud");
            var patient = await s.Db.Patients.FindAsync(r.PatientId);
            var history = r.VisitId is { } vid
                ? await s.Db.VisitAssignments.Where(a => a.VisitId == vid).OrderBy(a => a.CreatedAt).ToListAsync() : [];
            return new
            {
                r.Id, r.Code, r.PatientId, patientName = patient?.FullName, r.ServiceType, r.ActivityName, r.District, r.Address,
                r.PreferredDate, r.PreferredStart, r.Status, r.RequestedByName, r.Notes, r.CreatedAt, r.VisitId,
                assignments = history.Select(a => new { a.ProviderName, a.Status, a.Reason, a.CreatedAt, a.RespondedAt })
            };
        });

        // P15: prestadores aprobados, compatibles y disponibles en la fecha solicitada.
        g.MapGet("/requests/{id:guid}/candidates", async (Guid id, Session s) =>
        {
            s.Require(Role.Coordinator);
            var r = await s.Db.ServiceRequests.FindAsync(id) ?? throw new NotFoundException("Solicitud");
            return await Candidates(s, r.ServiceType, r.District, r.PreferredDate, r.PreferredStart, excludeProviderId: null);
        });

        // HU10: asignación → Pendiente de aceptación.
        g.MapPost("/requests/{id:guid}/assign", async (Guid id, AssignInput b, Session s) =>
        {
            var me = s.Require(Role.Coordinator);
            var r = await s.Db.ServiceRequests.FindAsync(id) ?? throw new NotFoundException("Solicitud");
            if (r.Status != RequestStatus.PendingAssignment)
                throw new DomainException("invalid_state", "La solicitud ya no está pendiente de asignación.");
            var provider = await s.Db.Providers.FindAsync(b.ProviderId) ?? throw new NotFoundException("Prestador");
            var slot = await s.Db.Slots.FindAsync(b.SlotId) ?? throw new NotFoundException("Franja");
            Visit visit;
            if (r.VisitId is { } vid)
                visit = await s.Db.Visits.Include(v => v.Assignments).FirstAsync(v => v.Id == vid);
            else
            {
                visit = Visit.FromRequest(r, $"VIS-{await s.NextNumber(s.Db.Visits):0000}");
                visit.CreatedAt = s.Now;
                s.Db.Visits.Add(visit);
                r.VisitId = visit.Id;
            }
            visit.Assign(provider, slot, r, s.Now);
            var patient = await s.Db.Patients.FindAsync(r.PatientId);
            s.Audit("Visit", visit.Id, "assigned", $"{me.Name} asignó la visita a {provider.FullName} ({slot.Date:dd/MM} {slot.Start:HH\\:mm})", r.PatientId, visit.Id);
            s.Notify(await s.UsersOfProvider(provider.Id), "Nueva visita por aceptar",
                $"{r.ActivityName} · {patient?.FullName} · {slot.Date:dd/MM} {slot.Start:HH\\:mm}", "/prestador/visitas");
            s.Notify(await s.UsersOfPatient(r.PatientId), "Prestador asignado", $"{provider.FullName} fue propuesto para {r.ActivityName}.", "/visitas");
            s.Publish("requests", "visits", "availability", "plans");
            await s.CommitAsync();
            return Results.Ok(new { visitId = visit.Id, visit.Code, r.Status });
        });
    }

    public static async Task<List<Guid>> AccessiblePatientIds(Session s)
    {
        var me = s.Me;
        if (me.Role == Role.Patient) return me.PatientId is { } p ? [p] : [];
        if (me.Role == Role.Family)
            return await s.Db.FamilyAuthorizations
                .Where(a => a.FamilyMemberId == me.FamilyMemberId && a.Status == AuthorizationStatus.Active)
                .Select(a => a.PatientId).ToListAsync();
        return [];
    }

    /// <summary>Elegibles = Aprobado ∧ servicio compatible ∧ cubre distrito ∧ franja libre en la fecha.</summary>
    public static async Task<object> Candidates(Session s, string service, string district, DateOnly date, TimeOnly preferred,
        Guid? excludeProviderId, bool sameBlockOnly = false)
    {
        var providers = await s.Db.Providers.Where(p => p.Id != excludeProviderId).OrderBy(p => p.FullName).ToListAsync();
        var slots = await s.Db.Slots.Where(x => x.Date == date && x.Status == SlotStatus.Free).ToListAsync();
        var eligible = new List<CandidateDto>();
        var ineligible = new List<object>();
        foreach (var p in providers)
        {
            var reason = p.IneligibilityReason(service, district);
            if (reason is null)
            {
                var free = slots.Where(x => x.ProviderId == p.Id && (!sameBlockOnly || x.Start == preferred)).OrderBy(x => x.Start).ToList();
                if (free.Count == 0) reason = sameBlockOnly ? "Sin disponibilidad en la misma franja" : $"Sin franjas libres el {date:dd/MM}";
                else
                {
                    eligible.Add(new CandidateDto(p.Id, p.FullName, p.Specialty, p.Services, p.Districts, p.VisitFee,
                        free.Any(x => x.Start == preferred),
                        free.Select(x => new CandidateSlot(x.Id, x.Date, x.Start, x.End, x.Start == preferred)).ToList()));
                    continue;
                }
            }
            if (p.Services.Contains(service) || p.Status != ProviderStatus.Approved)
                ineligible.Add(new { p.Id, p.FullName, p.Status, reason });
        }
        return new
        {
            service, district, date, preferredStart = preferred,
            eligible = eligible.OrderByDescending(e => e.MatchesPreferred).ToList(),
            ineligible
        };
    }
}
