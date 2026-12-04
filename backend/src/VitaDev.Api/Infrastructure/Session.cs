using System.Security.Claims;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Realtime;
using VitaDev.Domain;

namespace VitaDev.Api.Infrastructure;

/// <summary>Usuario demostrativo autenticado por el JWT emitido en P01.</summary>
public record CurrentUser(Guid Id, string Name, Role Role, Guid? PatientId, Guid? FamilyMemberId, Guid? ProviderId)
{
    public static CurrentUser? From(ClaimsPrincipal p)
    {
        if (p.Identity?.IsAuthenticated != true) return null;
        Guid? G(string type) => Guid.TryParse(p.FindFirstValue(type), out var g) ? g : null;
        return new CurrentUser(
            G(ClaimTypes.NameIdentifier) ?? Guid.Empty,
            p.FindFirstValue(ClaimTypes.Name) ?? "",
            Enum.Parse<Role>(p.FindFirstValue(ClaimTypes.Role) ?? nameof(Role.Patient)),
            G("patientId"), G("familyMemberId"), G("providerId"));
    }
}

public static class Clock
{
    private static readonly TimeZoneInfo Lima = TimeZoneInfo.CreateCustomTimeZone("Lima", TimeSpan.FromHours(-5), "Lima", "Lima");
    public static DateTime Now => DateTime.UtcNow;
    public static DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Lima));
}

/// <summary>
/// Unidad de trabajo por petición: acceso a datos, usuario actual, permisos, auditoría,
/// notificaciones y eventos en tiempo real que se emiten después de guardar.
/// </summary>
public class Session(AppDbContext db, IHttpContextAccessor http, IHubContext<EventsHub> hub)
{
    private readonly List<string> _topics = [];
    private readonly List<Notification> _notifications = [];

    public AppDbContext Db => db;
    public DateTime Now => Clock.Now;
    public DateOnly Today => Clock.Today;

    public CurrentUser Me => CurrentUser.From(http.HttpContext!.User) ?? throw new ForbiddenException("Selecciona un perfil de acceso demostrativo.");

    public CurrentUser Require(params Role[] roles)
    {
        var me = Me;
        if (!roles.Contains(me.Role)) throw new ForbiddenException();
        return me;
    }

    public Guid RequireProviderId() => Require(Role.Provider).ProviderId ?? throw new ForbiddenException("Completa tu registro como prestador.");

    /// <summary>Verifica que el usuario actual pueda ver la información del paciente con el alcance indicado.</summary>
    public async Task EnsureCanAccessPatient(Guid patientId, AccessScope scope)
    {
        var me = Me;
        switch (me.Role)
        {
            case Role.Coordinator:
                return;
            case Role.Patient when me.PatientId == patientId:
                return;
            case Role.Family:
                var auth = await db.FamilyAuthorizations
                    .Where(a => a.PatientId == patientId && a.FamilyMemberId == me.FamilyMemberId)
                    .OrderByDescending(a => a.GrantedAt).FirstOrDefaultAsync();
                if (auth is null)
                    throw new ForbiddenException("No tienes autorización para consultar la información de este paciente.");
                if (auth.Status == AuthorizationStatus.Revoked)
                    throw new ForbiddenException("El paciente revocó tu autorización. Ya no puedes consultar su información.");
                if (!auth.Allows(scope))
                    throw new ForbiddenException("Tu autorización no incluye este tipo de información.");
                return;
            case Role.Provider:
                var provider = await db.Providers.FindAsync(me.ProviderId);
                if (provider is { IsApproved: true, CanConfirmPlans: true }) return;
                if (scope != AccessScope.Request && await db.Visits.AnyAsync(v => v.PatientId == patientId && v.ProviderId == me.ProviderId))
                    return;
                throw new ForbiddenException("Solo puedes acceder a pacientes de visitas asignadas a ti.");
            default:
                throw new ForbiddenException("No puedes acceder a la información de otro paciente.");
        }
    }

    public void Audit(string entityType, Guid entityId, string action, string description, Guid? patientId = null, Guid? visitId = null)
    {
        var me = CurrentUser.From(http.HttpContext!.User);
        db.AuditEvents.Add(new AuditEvent
        {
            EntityType = entityType, EntityId = entityId, Action = action, Description = description,
            PatientId = patientId, VisitId = visitId, ActorName = me?.Name ?? "Sistema",
            ActorRole = me?.Role.ToString() ?? "System", CreatedAt = Now
        });
    }

    public void Notify(IEnumerable<Guid> userIds, string title, string body, string? link = null)
    {
        foreach (var id in userIds.Distinct())
        {
            var n = new Notification { UserId = id, Title = title, Body = body, Link = link, CreatedAt = Now };
            db.Notifications.Add(n);
            _notifications.Add(n);
        }
    }

    public void Publish(params string[] topics) => _topics.AddRange(topics);

    public async Task<List<Guid>> UsersOfPatient(Guid patientId)
    {
        var familyIds = await db.FamilyAuthorizations
            .Where(a => a.PatientId == patientId && a.Status == AuthorizationStatus.Active)
            .Select(a => a.FamilyMemberId).ToListAsync();
        return await db.Users
            .Where(u => u.PatientId == patientId || (u.FamilyMemberId != null && familyIds.Contains(u.FamilyMemberId.Value)))
            .Select(u => u.Id).ToListAsync();
    }

    public Task<List<Guid>> UsersOfProvider(Guid? providerId) =>
        db.Users.Where(u => u.ProviderId == providerId).Select(u => u.Id).ToListAsync();

    public Task<List<Guid>> Coordinators() =>
        db.Users.Where(u => u.Role == Role.Coordinator).Select(u => u.Id).ToListAsync();

    public async Task<int> NextNumber<T>(IQueryable<T> set) => await set.CountAsync() + 1;

    /// <summary>Guarda los cambios y emite los eventos en tiempo real.</summary>
    public async Task CommitAsync()
    {
        await db.SaveChangesAsync();
        foreach (var n in _notifications)
            await hub.Clients.Group(EventsHub.UserGroup(n.UserId)).SendAsync("notification",
                new { n.Id, n.Title, n.Body, n.Link, n.CreatedAt });
        var me = CurrentUser.From(http.HttpContext!.User);
        if (_topics.Count > 0)
            await hub.Clients.All.SendAsync("changed", new { topics = _topics.Distinct().ToArray(), actor = me?.Name, actorId = me?.Id });
        _topics.Clear();
        _notifications.Clear();
    }
}
