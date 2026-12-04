using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Infrastructure;
using VitaDev.Domain;

namespace VitaDev.Api.Features;

/// <summary>HU04 registro/confirmación del plan (P08) · HU05 consulta del plan (P09).</summary>
public static class PlanEndpoints
{
    public record ActivityInput(string? ServiceType, string? Name, string? Frequency, int DurationMinutes, int TotalSessions,
        string? Responsible, string? Observations);

    public record PlanInput(string? Diagnosis, string? Notes, DateOnly? StartDate, List<ActivityInput> Activities);

    public static void MapPlans(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Plan domiciliario");

        g.MapGet("/patients/{id:guid}/plan", async (Guid id, Session s) =>
        {
            await s.EnsureCanAccessPatient(id, AccessScope.Plan);
            var plan = await Load(s.Db, id);
            return Results.Ok(new { plan = plan is null ? null : await Shape(s.Db, plan) });
        });

        g.MapPost("/patients/{id:guid}/plan", async (Guid id, PlanInput b, Session s) =>
        {
            var providerId = await RequireApprovedProfessional(s);
            await s.EnsureCanAccessPatient(id, AccessScope.Plan);
            if (await s.Db.CarePlans.AnyAsync(p => p.PatientId == id))
                throw new DomainException("plan_exists", "El paciente ya tiene un plan domiciliario.");
            var plan = new CarePlan { PatientId = id, CreatedByProviderId = providerId, CreatedAt = s.Now };
            Apply(plan, b);
            s.Db.CarePlans.Add(plan);
            s.Audit("CarePlan", plan.Id, "draft", "Plan domiciliario guardado como borrador", id);
            s.Publish("plans");
            await s.CommitAsync();
            return Results.Ok(await Shape(s.Db, plan));
        });

        g.MapPut("/plans/{planId:guid}", async (Guid planId, PlanInput b, Session s) =>
        {
            await RequireApprovedProfessional(s);
            var plan = await s.Db.CarePlans.Include(p => p.Activities).FirstOrDefaultAsync(p => p.Id == planId) ?? throw new NotFoundException("Plan");
            await s.EnsureCanAccessPatient(plan.PatientId, AccessScope.Plan);
            plan.EnsureEditable();
            s.Db.PlanActivities.RemoveRange(plan.Activities);
            plan.Activities.Clear();
            Apply(plan, b);
            plan.UpdatedAt = s.Now;
            s.Audit("CarePlan", plan.Id, "draft", "Borrador del plan actualizado", plan.PatientId);
            s.Publish("plans");
            await s.CommitAsync();
            return Results.Ok(await Shape(s.Db, plan));
        });

        // HU04-E1/E2: solo un profesional autorizado confirma; con datos incompletos responde 422 con los campos faltantes.
        g.MapPost("/plans/{planId:guid}/confirm", async (Guid planId, Session s) =>
        {
            var providerId = s.RequireProviderId();
            var provider = await s.Db.Providers.FindAsync(providerId) ?? throw new NotFoundException("Prestador");
            var plan = await s.Db.CarePlans.Include(p => p.Activities).ThenInclude(a => a.Sessions)
                .FirstOrDefaultAsync(p => p.Id == planId) ?? throw new NotFoundException("Plan");
            plan.Confirm(provider, s.Now);
            s.Audit("CarePlan", plan.Id, "confirmed", $"Plan confirmado por {provider.FullName}", plan.PatientId);
            s.Notify(await s.UsersOfPatient(plan.PatientId), "Plan domiciliario confirmado",
                $"{provider.FullName} confirmó el plan de cuidados.", "/plan");
            s.Publish("plans", "patients");
            await s.CommitAsync();
            return Results.Ok(await Shape(s.Db, plan));
        });
    }

    private static async Task<Guid> RequireApprovedProfessional(Session s)
    {
        var providerId = s.RequireProviderId();
        var provider = await s.Db.Providers.FindAsync(providerId);
        if (provider is not { IsApproved: true })
            throw new ForbiddenException("Tu registro como prestador aún no está aprobado.");
        return providerId;
    }

    private static void Apply(CarePlan plan, PlanInput b)
    {
        plan.Diagnosis = b.Diagnosis?.Trim() ?? "";
        plan.Notes = b.Notes?.Trim() ?? "";
        plan.StartDate = b.StartDate;
        var order = 0;
        foreach (var a in b.Activities ?? [])
            plan.Activities.Add(new PlanActivity
            {
                PlanId = plan.Id, Order = ++order, ServiceType = a.ServiceType?.Trim() ?? "", Name = a.Name?.Trim() ?? "",
                Frequency = a.Frequency?.Trim() ?? "", DurationMinutes = a.DurationMinutes, TotalSessions = Math.Clamp(a.TotalSessions, 0, 30),
                Responsible = a.Responsible?.Trim() ?? "", Observations = a.Observations?.Trim() ?? ""
            });
    }

    public static Task<CarePlan?> Load(AppDbContext db, Guid patientId) =>
        db.CarePlans.Include(p => p.Activities).ThenInclude(a => a.Sessions).AsSplitQuery()
            .FirstOrDefaultAsync(p => p.PatientId == patientId);

    public static async Task<object> Shape(AppDbContext db, CarePlan plan)
    {
        var visitIds = plan.Activities.SelectMany(a => a.Sessions).Where(x => x.VisitId != null).Select(x => x.VisitId!.Value).ToList();
        var visits = await db.Visits.Where(v => visitIds.Contains(v.Id)).ToDictionaryAsync(v => v.Id);
        var requests = await db.ServiceRequests
            .Where(r => r.PatientId == plan.PatientId && (r.Status == RequestStatus.PendingAssignment || r.Status == RequestStatus.PendingAcceptance))
            .ToListAsync();
        return new
        {
            plan.Id, plan.PatientId, plan.Status, plan.Diagnosis, plan.Notes, plan.StartDate, plan.ConfirmedByName, plan.ConfirmedAt,
            plan.CreatedAt, plan.UpdatedAt,
            activities = plan.Activities.OrderBy(a => a.Order).Select(a => new
            {
                a.Id, a.Order, a.ServiceType, a.Name, a.Frequency, a.DurationMinutes, a.TotalSessions, a.Responsible, a.Observations,
                done = a.Sessions.Count(x => x.Status == SessionStatus.Done),
                sessions = a.Sessions.OrderBy(x => x.Sequence).Select(x =>
                {
                    var v = x.VisitId is { } vid && visits.TryGetValue(vid, out var vv) ? vv : null;
                    var r = requests.FirstOrDefault(rq => rq.SessionId == x.Id);
                    return new
                    {
                        x.Id, x.Sequence, x.Status, x.CompletedAt, x.CompletedBy,
                        visit = v is null ? null : new { v.Id, v.Code, v.Date, v.Start, v.ProviderName, v.Status },
                        request = r is null ? null : new { r.Id, r.Code, r.Status, r.PreferredDate, r.PreferredStart }
                    };
                })
            })
        };
    }
}
