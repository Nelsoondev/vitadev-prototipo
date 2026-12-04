using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Infrastructure;
using VitaDev.Domain;

namespace VitaDev.Api.Features;

/// <summary>
/// Notificaciones, resumen del coordinador y funcionalidades complementarias simuladas
/// (HU14 incidencias, HU17 laboratorio, HU18 medicamentos, HU19 pagos ficticios, HU20 liquidación).
/// </summary>
public static class ExtraEndpoints
{
    public record IncidentInput(Guid PatientId, Guid? VisitId, string? Category, string? Severity, string? Description);

    public record IncidentUpdate(IncidentStatus Status, string? Resolution);

    public record LabInput(Guid PatientId, string? Tests);

    public static void MapExtras(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Notificaciones y complementarias (simuladas)");

        g.MapGet("/notifications", async (Session s) =>
        {
            var id = s.Me.Id;
            return await s.Db.Notifications.Where(n => n.UserId == id).OrderByDescending(n => n.CreatedAt).Take(30).ToListAsync();
        });

        g.MapPost("/notifications/read-all", async (Session s) =>
        {
            var id = s.Me.Id;
            await s.Db.Notifications.Where(n => n.UserId == id && !n.IsRead).ExecuteUpdateAsync(u => u.SetProperty(n => n.IsRead, true));
            return Results.Ok();
        });

        // P05: indicadores del coordinador.
        g.MapGet("/coordinator/summary", async (Session s) =>
        {
            s.Require(Role.Coordinator);
            var today = Clock.Today;
            return new
            {
                pendingProviders = await s.Db.Providers.CountAsync(p => p.Status == ProviderStatus.PendingReview || p.Status == ProviderStatus.Observed),
                pendingRequests = await s.Db.ServiceRequests.CountAsync(r => r.Status == RequestStatus.PendingAssignment),
                awaitingAcceptance = await s.Db.Visits.CountAsync(v => v.Status == VisitStatus.PendingAcceptance),
                confirmedUpcoming = await s.Db.Visits.CountAsync(v => v.Status == VisitStatus.Confirmed && v.Date >= today),
                needsReplacement = await s.Db.Visits.CountAsync(v => v.RequiresReplacement && v.Status == VisitStatus.Confirmed),
                pendingChanges = await s.Db.VisitChanges.CountAsync(c => c.Status == ChangeStatus.PendingConfirmation),
                doneVisits = await s.Db.Visits.CountAsync(v => v.Status == VisitStatus.Done),
                openIncidents = await s.Db.Incidents.CountAsync(i => i.Status != IncidentStatus.Resolved),
                recent = (await s.Db.AuditEvents.OrderByDescending(a => a.CreatedAt).Take(12).ToListAsync())
                    .Select(a => new { a.Id, a.Action, a.Description, a.ActorName, a.ActorRole, a.CreatedAt, a.VisitId, a.EntityType })
            };
        });

        // ---- HU14 Incidencias ----
        g.MapGet("/incidents", async (Guid? patientId, Session s) =>
        {
            var q = s.Db.Incidents.AsQueryable();
            if (s.Me.Role != Role.Coordinator)
            {
                if (patientId is null) throw new DomainException("patient_required", "Selecciona un paciente.", status: 400);
                await s.EnsureCanAccessPatient(patientId.Value, AccessScope.History);
                q = q.Where(i => i.PatientId == patientId);
            }
            var list = await q.OrderByDescending(i => i.CreatedAt).ToListAsync();
            var names = await s.Db.Patients.ToDictionaryAsync(p => p.Id, p => p.FullName);
            return list.Select(i => new
            {
                i.Id, i.Code, i.PatientId, patientName = names.GetValueOrDefault(i.PatientId), i.VisitId, i.Category, i.Severity,
                i.Description, i.ReportedBy, i.Status, i.Resolution, i.CreatedAt, i.UpdatedAt
            });
        });

        g.MapPost("/incidents", async (IncidentInput b, Session s) =>
        {
            var me = s.Me;
            await s.EnsureCanAccessPatient(b.PatientId, AccessScope.History);
            if (string.IsNullOrWhiteSpace(b.Description))
                throw DomainException.Validation("Describe la incidencia.", new Dictionary<string, string[]> { ["description"] = ["Obligatorio."] });
            var inc = new Incident
            {
                Code = $"INC-{await s.NextNumber(s.Db.Incidents):0000}", PatientId = b.PatientId, VisitId = b.VisitId,
                Category = b.Category ?? "Otro", Severity = b.Severity ?? "Media", Description = b.Description.Trim(),
                ReportedBy = me.Name, CreatedAt = s.Now, UpdatedAt = s.Now
            };
            s.Db.Incidents.Add(inc);
            s.Audit("Incident", inc.Id, "reported", $"Incidencia {inc.Code} reportada: {inc.Category}", b.PatientId, b.VisitId);
            s.Notify(await s.Coordinators(), "Nueva incidencia", $"{inc.Code} · {inc.Category} · {inc.Severity}", "/coordinador/incidencias");
            s.Publish("incidents");
            await s.CommitAsync();
            return Results.Ok(new { inc.Id, inc.Code });
        });

        g.MapPatch("/incidents/{id:guid}", async (Guid id, IncidentUpdate b, Session s) =>
        {
            s.Require(Role.Coordinator);
            var inc = await s.Db.Incidents.FindAsync(id) ?? throw new NotFoundException("Incidencia");
            inc.Status = b.Status;
            inc.Resolution = b.Resolution ?? inc.Resolution;
            inc.UpdatedAt = s.Now;
            s.Audit("Incident", inc.Id, "updated", $"Incidencia {inc.Code}: {b.Status}", inc.PatientId, inc.VisitId);
            s.Notify(await s.UsersOfPatient(inc.PatientId), "Incidencia actualizada", $"{inc.Code} ahora está {Label(b.Status)}.");
            s.Publish("incidents");
            await s.CommitAsync();
            return Results.Ok();
        });

        // ---- HU17 Laboratorio (simulado) ----
        g.MapGet("/patients/{id:guid}/lab-orders", async (Guid id, Session s) =>
        {
            await s.EnsureCanAccessPatient(id, AccessScope.History);
            return await s.Db.LabOrders.Where(l => l.PatientId == id).OrderByDescending(l => l.CreatedAt).ToListAsync();
        });

        g.MapPost("/lab-orders", async (LabInput b, Session s) =>
        {
            await s.EnsureCanAccessPatient(b.PatientId, AccessScope.Request);
            if (string.IsNullOrWhiteSpace(b.Tests))
                throw DomainException.Validation("Indica los exámenes indicados.", new Dictionary<string, string[]> { ["tests"] = ["Obligatorio."] });
            var order = new LabOrder { Code = $"LAB-{await s.NextNumber(s.Db.LabOrders):0000}", PatientId = b.PatientId, Tests = b.Tests.Trim(), CreatedAt = s.Now };
            s.Db.LabOrders.Add(order);
            s.Audit("LabOrder", order.Id, "requested", $"Toma de muestra solicitada: {order.Tests}", b.PatientId);
            s.Publish("lab");
            await s.CommitAsync();
            return Results.Ok(order);
        });

        g.MapPost("/lab-orders/{id:guid}/advance", async (Guid id, Session s) =>
        {
            s.Require(Role.Coordinator);
            var o = await s.Db.LabOrders.FindAsync(id) ?? throw new NotFoundException("Orden");
            o.Status = o.Status switch
            {
                LabOrderStatus.Requested => LabOrderStatus.Scheduled,
                LabOrderStatus.Scheduled => LabOrderStatus.SampleTaken,
                _ => LabOrderStatus.ResultAvailable
            };
            if (o.Status == LabOrderStatus.Scheduled) o.ScheduledDate = Clock.Today.AddDays(1);
            if (o.Status == LabOrderStatus.ResultAvailable) o.ResultSummary ??= "Resultado disponible (simulado). Revisar con el médico tratante.";
            s.Audit("LabOrder", o.Id, "advanced", $"{o.Code}: {o.Status}", o.PatientId);
            s.Notify(await s.UsersOfPatient(o.PatientId), "Laboratorio actualizado", $"{o.Code} · {o.Tests}");
            s.Publish("lab");
            await s.CommitAsync();
            return Results.Ok(o);
        });

        // ---- HU18 Medicamentos (simulado; la receta es de solo lectura) ----
        g.MapGet("/patients/{id:guid}/medications", async (Guid id, Session s) =>
        {
            await s.EnsureCanAccessPatient(id, AccessScope.History);
            return await s.Db.MedicationDeliveries.Where(m => m.PatientId == id).OrderByDescending(m => m.CreatedAt).ToListAsync();
        });

        g.MapPost("/medications/{id:guid}/advance", async (Guid id, Session s) =>
        {
            s.Require(Role.Coordinator);
            var m = await s.Db.MedicationDeliveries.FindAsync(id) ?? throw new NotFoundException("Entrega");
            m.Status = m.Status switch
            {
                DeliveryStatus.Requested => DeliveryStatus.Preparing,
                DeliveryStatus.Preparing => DeliveryStatus.OnTheWay,
                _ => DeliveryStatus.Delivered
            };
            s.Audit("MedicationDelivery", m.Id, "advanced", $"{m.Code}: {m.Status}", m.PatientId);
            s.Notify(await s.UsersOfPatient(m.PatientId), "Entrega de medicamentos", $"{m.Code} actualizado.");
            s.Publish("medications");
            await s.CommitAsync();
            return Results.Ok(m);
        });

        // ---- HU19 Pagos ficticios ----
        g.MapGet("/patients/{id:guid}/payments", async (Guid id, Session s) =>
        {
            await s.EnsureCanAccessPatient(id, AccessScope.History);
            var list = await s.Db.Payments.Where(p => p.PatientId == id).ToListAsync();
            return list.OrderByDescending(p => p.CreatedAt);
        });

        g.MapPost("/payments/{id:guid}/pay", async (Guid id, Session s) =>
        {
            var me = s.Require(Role.Patient, Role.Family);
            var p = await s.Db.Payments.FindAsync(id) ?? throw new NotFoundException("Pago");
            await s.EnsureCanAccessPatient(p.PatientId, AccessScope.Request);
            if (p.Status == PaymentStatus.Paid) throw new DomainException("already_paid", "Este cobro ya fue pagado.");
            p.Status = PaymentStatus.Paid;
            p.Method = "Pago simulado";
            p.PaidAt = s.Now;
            p.PaidBy = me.Name;
            p.ReceiptNumber = $"SIM-{Random.Shared.Next(100000, 999999)}";
            s.Audit("Payment", p.Id, "paid", $"Pago simulado {p.Code} por S/ {p.Amount:0.00}", p.PatientId, p.VisitId);
            s.Publish("payments");
            await s.CommitAsync();
            return Results.Ok(p);
        });

        // ---- HU20 Liquidación del prestador (calculada, sin transacciones) ----
        g.MapGet("/settlements", async (Guid? providerId, Session s) =>
        {
            var me = s.Me;
            if (me.Role == Role.Provider) providerId = me.ProviderId;
            else if (me.Role != Role.Coordinator) throw new ForbiddenException();
            var providers = await s.Db.Providers.Where(p => providerId == null || p.Id == providerId).ToListAsync();
            var done = await s.Db.Visits.Where(v => v.Status == VisitStatus.Done).ToListAsync();
            var stored = await s.Db.Settlements.ToListAsync();
            var period = $"{Clock.Today:yyyy-MM}";
            return providers.Where(p => p.IsApproved).Select(p =>
            {
                var visits = done.Where(v => v.ProviderId == p.Id).ToList();
                var gross = visits.Count * p.VisitFee;
                var st = stored.FirstOrDefault(x => x.ProviderId == p.Id && x.Period == period);
                return new
                {
                    providerId = p.Id, providerName = p.FullName, period, visits = visits.Count, fee = p.VisitFee, gross,
                    commissionRate = 0.15m, commission = Math.Round(gross * 0.15m, 2), net = Math.Round(gross * 0.85m, 2),
                    status = st?.Status ?? SettlementStatus.Calculated, settlementId = st?.Id,
                    detail = visits.OrderBy(v => v.Date).Select(v => new { v.Code, v.Date, v.ActivityName })
                };
            });
        });

        g.MapPost("/settlements/{providerId:guid}/advance", async (Guid providerId, Session s) =>
        {
            s.Require(Role.Coordinator);
            var period = $"{Clock.Today:yyyy-MM}";
            var p = await s.Db.Providers.FindAsync(providerId) ?? throw new NotFoundException("Prestador");
            var visits = await s.Db.Visits.CountAsync(v => v.Status == VisitStatus.Done && v.ProviderId == providerId);
            var st = await s.Db.Settlements.FirstOrDefaultAsync(x => x.ProviderId == providerId && x.Period == period);
            if (st is null)
            {
                st = new Settlement { ProviderId = providerId, Period = period, Status = SettlementStatus.Approved, CreatedAt = s.Now };
                s.Db.Settlements.Add(st);
            }
            else st.Status = SettlementStatus.Paid;
            st.Visits = visits;
            st.Gross = visits * p.VisitFee;
            st.Commission = Math.Round(st.Gross * st.CommissionRate, 2);
            st.Net = st.Gross - st.Commission;
            st.UpdatedAt = s.Now;
            s.Audit("Settlement", st.Id, "advanced", $"Liquidación {period} de {p.FullName}: {st.Status} (simulada)");
            s.Notify(await s.UsersOfProvider(providerId), "Liquidación actualizada", $"Periodo {period}: {st.Status} (simulado)", "/prestador/liquidacion");
            s.Publish("settlements");
            await s.CommitAsync();
            return Results.Ok();
        });
    }

    private static string Label(IncidentStatus s) => s switch
    {
        IncidentStatus.Open => "abierta", IncidentStatus.InProgress => "en atención", _ => "resuelta"
    };
}
