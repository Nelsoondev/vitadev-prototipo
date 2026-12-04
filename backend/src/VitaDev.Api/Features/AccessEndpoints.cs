using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Infrastructure;
using VitaDev.Domain;

namespace VitaDev.Api.Features;

/// <summary>HU01 · P01: acceso demostrativo por rol, catálogo y reinicio de la demo.</summary>
public static class AccessEndpoints
{
    public record DemoLogin(Guid UserId);

    public static void MapAccess(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Acceso");

        g.MapGet("/catalog", () => new
        {
            districts = Catalog.Districts,
            services = Catalog.Services,
            requiredDocuments = Catalog.RequiredDocuments,
            blocks = Catalog.Blocks.Select(b => new { start = b, end = b.Add(Catalog.BlockLength) }),
            today = Clock.Today
        }).AllowAnonymous();

        g.MapGet("/auth/personas", async (AppDbContext db) =>
        {
            var users = await db.Users.OrderBy(u => u.SortOrder).ThenBy(u => u.CreatedAt).ToListAsync();
            var providers = await db.Providers.ToDictionaryAsync(p => p.Id, p => p.Status);
            return users.Select(u => new
            {
                u.Id, u.DisplayName, u.Subtitle, u.Role,
                providerStatus = u.ProviderId is { } pid && providers.TryGetValue(pid, out var st) ? st : (ProviderStatus?)null
            });
        }).AllowAnonymous();

        g.MapPost("/auth/demo", async (DemoLogin body, AppDbContext db, TokenService tokens) =>
        {
            var user = await db.Users.FindAsync(body.UserId) ?? throw new NotFoundException("Perfil");
            return Results.Ok(new { token = tokens.Issue(user), user = await Me(db, user) });
        }).AllowAnonymous();

        g.MapGet("/auth/me", async (Session s) =>
        {
            var user = await s.Db.Users.FindAsync(s.Me.Id) ?? throw new NotFoundException("Perfil");
            return await Me(s.Db, user);
        });

        g.MapPost("/demo/reset", async (AppDbContext db, Microsoft.AspNetCore.SignalR.IHubContext<Realtime.EventsHub> hub) =>
        {
            await Seed.ResetAsync(db);
            await hub.Clients.All.SendAsync("reset");
            return Results.Ok(new { message = "Datos de demostración restablecidos." });
        }).AllowAnonymous();
    }

    public static async Task<object> Me(AppDbContext db, User u)
    {
        Provider? provider = u.ProviderId is { } pid ? await db.Providers.FindAsync(pid) : null;
        return new
        {
            u.Id, u.DisplayName, u.Subtitle, u.Role, u.PatientId, u.FamilyMemberId, u.ProviderId,
            provider = provider is null ? null : new { provider.Status, provider.CanConfirmPlans, provider.Services, provider.FullName }
        };
    }
}
