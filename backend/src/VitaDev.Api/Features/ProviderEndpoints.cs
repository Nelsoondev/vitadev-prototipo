using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Infrastructure;
using VitaDev.Domain;

namespace VitaDev.Api.Features;

/// <summary>HU06 incorporación (P10) · HU07 verificación (P11) · HU08 disponibilidad (P12).</summary>
public static class ProviderEndpoints
{
    public record DocumentInput(string Type, string FileName);

    public record ProviderApplication(string FullName, string DocumentNumber, string LicenseNumber, string Phone, string Email,
        List<string> Services, string Specialty, string Competencies, List<string> Districts, List<DocumentInput> Documents);

    public record ReviewInput(ProviderStatus Decision, string? Reason);

    public record SlotKey(DateOnly Date, TimeOnly Start);

    public record AvailabilityInput(List<string> Districts, List<SlotKey> Slots);

    public static void MapProviders(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Prestadores");

        g.MapPost("/providers", async (ProviderApplication b, AppDbContext db, TokenService tokens, Session s) =>
        {
            var provider = Provider.Apply(b.FullName ?? "", b.DocumentNumber ?? "", b.LicenseNumber ?? "", b.Phone ?? "", b.Email ?? "",
                b.Services ?? [], b.Specialty ?? "", b.Competencies ?? "", b.Districts ?? [],
                (b.Documents ?? []).Select(d => (d.Type, d.FileName)).ToList());
            if (await db.Providers.AnyAsync(p => p.DocumentNumber == provider.DocumentNumber))
                throw DomainException.Validation("Ya existe una solicitud con ese documento.",
                    new Dictionary<string, string[]> { ["documentNumber"] = ["Documento ya registrado."] });
            var user = new User
            {
                DisplayName = provider.FullName, Subtitle = $"Prestador · {string.Join(", ", provider.Services)} · pendiente",
                Role = Role.Provider, ProviderId = provider.Id, SortOrder = 35
            };
            db.Providers.Add(provider);
            db.Users.Add(user);
            db.AuditEvents.Add(new AuditEvent
            {
                EntityType = "Provider", EntityId = provider.Id, Action = "applied", Description = "Solicitud de incorporación enviada",
                ActorName = provider.FullName, ActorRole = "Provider"
            });
            s.Notify(await s.Coordinators(), "Nuevo prestador por verificar", $"{provider.FullName} envió su solicitud.", "/coordinador/prestadores");
            s.Publish("providers", "personas");
            await s.CommitAsync();
            return Results.Ok(new { token = tokens.Issue(user), user = await AccessEndpoints.Me(db, user) });
        }).AllowAnonymous();

        g.MapGet("/providers", async (ProviderStatus? status, Session s) =>
        {
            s.Require(Role.Coordinator);
            var q = s.Db.Providers.Include(p => p.Documents).AsQueryable();
            if (status is not null) q = q.Where(p => p.Status == status);
            var list = await q.OrderBy(p => p.CreatedAt).ToListAsync();
            return list.Select(Shape);
        });

        g.MapGet("/providers/me", async (Session s) =>
        {
            var id = s.RequireProviderId();
            var p = await s.Db.Providers.Include(x => x.Documents).FirstAsync(x => x.Id == id);
            return Shape(p);
        });

        g.MapGet("/providers/{id:guid}", async (Guid id, Session s) =>
        {
            var me = s.Me;
            if (me.Role != Role.Coordinator && me.ProviderId != id) throw new ForbiddenException();
            var p = await s.Db.Providers.Include(x => x.Documents).FirstOrDefaultAsync(x => x.Id == id) ?? throw new NotFoundException("Prestador");
            return Shape(p);
        });

        // HU07: aprobar / observar / rechazar con motivo obligatorio (salvo aprobación).
        g.MapPost("/providers/{id:guid}/review", async (Guid id, ReviewInput b, Session s) =>
        {
            var me = s.Require(Role.Coordinator);
            var p = await s.Db.Providers.FindAsync(id) ?? throw new NotFoundException("Prestador");
            p.Review(b.Decision, b.Reason, me.Name, s.Now);
            var label = b.Decision switch { ProviderStatus.Approved => "aprobada", ProviderStatus.Observed => "observada", _ => "rechazada" };
            var user = await s.Db.Users.FirstOrDefaultAsync(u => u.ProviderId == id);
            if (user is not null)
                user.Subtitle = $"Prestador · {string.Join(", ", p.Services)} · {label}";
            s.Audit("Provider", p.Id, b.Decision.ToString().ToLowerInvariant(), $"Solicitud {label}{(b.Reason is { Length: > 0 } ? $": {b.Reason}" : "")}");
            s.Notify(await s.UsersOfProvider(id), $"Tu solicitud fue {label}",
                b.Decision == ProviderStatus.Approved ? "Ya puedes configurar tu disponibilidad." : $"Motivo: {b.Reason}", "/prestador");
            s.Publish("providers", "personas");
            await s.CommitAsync();
            return Results.Ok(Shape(p));
        });

        // P12: disponibilidad de los próximos 14 días.
        g.MapGet("/providers/me/availability", async (Session s) =>
        {
            var id = s.RequireProviderId();
            var p = await s.Db.Providers.FindAsync(id) ?? throw new NotFoundException("Prestador");
            var from = Clock.Today;
            var slots = await s.Db.Slots.Where(x => x.ProviderId == id && x.Date >= from && x.Date <= from.AddDays(14))
                .OrderBy(x => x.Date).ThenBy(x => x.Start).ToListAsync();
            var visitIds = slots.Where(x => x.VisitId != null).Select(x => x.VisitId!.Value).ToList();
            var visits = await s.Db.Visits.Where(v => visitIds.Contains(v.Id)).ToDictionaryAsync(v => v.Id);
            return new
            {
                status = p.Status, districts = p.Districts, from, to = from.AddDays(14),
                slots = slots.Select(x => new
                {
                    x.Id, x.Date, x.Start, x.End, x.Status,
                    visit = x.VisitId is { } vid && visits.TryGetValue(vid, out var v) ? new { v.Id, v.Code, v.ActivityName, v.District } : null
                })
            };
        });

        // HU08-E1: guarda distritos y franjas libres. Las franjas reservadas/ocupadas nunca se eliminan ni se liberan.
        g.MapPut("/providers/me/availability", async (AvailabilityInput b, Session s) =>
        {
            var id = s.RequireProviderId();
            var p = await s.Db.Providers.FindAsync(id) ?? throw new NotFoundException("Prestador");
            if (!p.IsApproved) throw new ForbiddenException("Podrás configurar tu disponibilidad cuando tu registro esté aprobado.");
            if (b.Districts is not { Count: > 0 } || b.Districts.Any(d => !Catalog.Districts.Contains(d)))
                throw DomainException.Validation("Selecciona distritos dentro de la cobertura.", new Dictionary<string, string[]> { ["districts"] = ["Distritos no válidos."] });
            p.Districts = b.Districts.Distinct().ToList();

            var from = Clock.Today;
            var existing = await s.Db.Slots.Where(x => x.ProviderId == id && x.Date >= from).ToListAsync();
            var wanted = (b.Slots ?? []).Where(k => k.Date >= from && Catalog.Blocks.Contains(k.Start)).Distinct().ToHashSet();
            foreach (var slot in existing.Where(x => x.Status == SlotStatus.Free && !wanted.Contains(new SlotKey(x.Date, x.Start))))
                s.Db.Slots.Remove(slot);
            foreach (var k in wanted.Where(k => !existing.Any(x => x.Date == k.Date && x.Start == k.Start)))
                s.Db.Slots.Add(new AvailabilitySlot { ProviderId = id, Date = k.Date, Start = k.Start, End = k.Start.Add(Catalog.BlockLength) });
            s.Audit("Provider", id, "availability", "Disponibilidad actualizada");
            s.Publish("availability");
            await s.CommitAsync();
            return Results.Ok();
        });

        // HU08-E2: intentar publicar como libre una franja ocupada se rechaza.
        g.MapPost("/slots/{id:guid}/publish-free", async (Guid id, Session s) =>
        {
            var providerId = s.RequireProviderId();
            var slot = await s.Db.Slots.FindAsync(id) ?? throw new NotFoundException("Franja");
            if (slot.ProviderId != providerId) throw new ForbiddenException();
            slot.PublishAsFree();
            return Results.Ok();
        });
    }

    public static object Shape(Provider p) => new
    {
        p.Id, p.FullName, p.DocumentNumber, p.LicenseNumber, p.Phone, p.Email, p.Services, p.Specialty, p.Competencies,
        p.Districts, p.Status, p.ReviewReason, p.ReviewedBy, p.ReviewedAt, p.CanConfirmPlans, p.VisitFee, p.CreatedAt,
        documents = p.Documents.Select(d => new { d.Id, d.Type, d.FileName, d.UploadedAt }),
        missingDocuments = Catalog.RequiredDocuments.Where(r => p.Documents.All(d => d.Type != r))
    };
}
