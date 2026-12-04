using Microsoft.EntityFrameworkCore;
using VitaDev.Api.Infrastructure;
using VitaDev.Domain;

namespace VitaDev.Api.Features;

/// <summary>HU02 registro de paciente · HU03 autorización familiar · P02, P06, P07.</summary>
public static class PatientEndpoints
{
    public record RegisterPatient(string FirstNames, string LastNames, string DocumentNumber, DateOnly? BirthDate,
        string Phone, string Address, string District);

    public record AuthorizeFamily(string FullName, string DocumentNumber, string Phone, string Relationship,
        bool CanViewPlan, bool CanViewHistory, bool CanRequestServices);

    public static void MapPatients(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").WithTags("Pacientes y autorizaciones");

        g.MapPost("/patients", async (RegisterPatient b, AppDbContext db, TokenService tokens, Session s) =>
        {
            var patient = Patient.Register(b.FirstNames ?? "", b.LastNames ?? "", b.DocumentNumber ?? "", b.BirthDate,
                b.Phone ?? "", b.Address ?? "", b.District ?? "", Clock.Today);
            if (await db.Patients.AnyAsync(p => p.DocumentNumber == patient.DocumentNumber))
                throw DomainException.Validation("Ya existe un paciente con ese documento.",
                    new Dictionary<string, string[]> { ["documentNumber"] = ["Documento ya registrado."] });
            var age = Catalog.AgeOn(patient.BirthDate, Clock.Today);
            var user = new User
            {
                DisplayName = patient.FullName, Subtitle = $"Paciente · {age} años · {patient.District}",
                Role = Role.Patient, PatientId = patient.Id, SortOrder = 12
            };
            db.Patients.Add(patient);
            db.Users.Add(user);
            db.AuditEvents.Add(new AuditEvent
            {
                EntityType = "Patient", EntityId = patient.Id, PatientId = patient.Id, Action = "registered",
                Description = "Perfil de paciente registrado", ActorName = patient.FullName, ActorRole = "Patient"
            });
            s.Publish("patients", "personas");
            await s.CommitAsync();
            return Results.Ok(new { token = tokens.Issue(user), user = await AccessEndpoints.Me(db, user) });
        }).AllowAnonymous();

        // Pacientes visibles para el usuario actual (selector de paciente).
        g.MapGet("/patients", async (Session s) =>
        {
            var me = s.Me;
            IQueryable<Patient> q = s.Db.Patients;
            switch (me.Role)
            {
                case Role.Patient:
                    q = q.Where(p => p.Id == me.PatientId);
                    break;
                case Role.Family:
                    // Incluye autorizaciones revocadas para poder mostrar el acceso restringido.
                    var auths = await s.Db.FamilyAuthorizations.Where(a => a.FamilyMemberId == me.FamilyMemberId).ToListAsync();
                    var ids = auths.Select(a => a.PatientId).ToList();
                    var list = await q.Where(p => ids.Contains(p.Id)).OrderBy(p => p.LastNames).ToListAsync();
                    return Results.Ok(list.Select(p =>
                    {
                        var a = auths.Where(x => x.PatientId == p.Id).OrderByDescending(x => x.GrantedAt).First();
                        return (object)new
                        {
                            p.Id, fullName = p.FullName, p.District, age = Catalog.AgeOn(p.BirthDate, Clock.Today),
                            authorization = new { a.Id, a.Status, a.Relationship, a.CanViewPlan, a.CanViewHistory, a.CanRequestServices, a.RevokedAt }
                        };
                    }));
                case Role.Provider:
                    var provider = await s.Db.Providers.FindAsync(me.ProviderId);
                    if (provider is not { IsApproved: true, CanConfirmPlans: true })
                    {
                        var visitPatients = s.Db.Visits.Where(v => v.ProviderId == me.ProviderId).Select(v => v.PatientId);
                        q = q.Where(p => visitPatients.Contains(p.Id));
                    }
                    break;
            }
            var patients = await q.OrderBy(p => p.LastNames).ToListAsync();
            var plans = await s.Db.CarePlans.Select(p => new { p.PatientId, p.Status }).ToListAsync();
            return Results.Ok(patients.Select(p => (object)new
            {
                p.Id, fullName = p.FullName, p.District, age = Catalog.AgeOn(p.BirthDate, Clock.Today),
                planStatus = plans.FirstOrDefault(x => x.PatientId == p.Id)?.Status
            }));
        });

        // P02: perfil del paciente.
        g.MapGet("/patients/{id:guid}", async (Guid id, Session s) =>
        {
            await s.EnsureCanAccessPatient(id, AccessScope.Profile);
            var p = await s.Db.Patients.FindAsync(id) ?? throw new NotFoundException("Paciente");
            var plan = await s.Db.CarePlans.Include(x => x.Activities).ThenInclude(a => a.Sessions).FirstOrDefaultAsync(x => x.PatientId == id);
            var sessions = plan?.Activities.SelectMany(a => a.Sessions).ToList() ?? [];
            var next = await s.Db.Visits.Where(v => v.PatientId == id && (v.Status == VisitStatus.Confirmed || v.Status == VisitStatus.PendingAcceptance) && v.Date >= Clock.Today)
                .OrderBy(v => v.Date).ThenBy(v => v.Start).FirstOrDefaultAsync();
            return new
            {
                p.Id, fullName = p.FullName, p.FirstNames, p.LastNames, p.DocumentNumber, p.BirthDate,
                age = Catalog.AgeOn(p.BirthDate, Clock.Today), p.Phone, p.Address, p.District, p.Diagnosis, p.CreatedAt,
                plan = plan is null ? null : new
                {
                    plan.Id, plan.Status, plan.ConfirmedByName, plan.ConfirmedAt, total = sessions.Count,
                    done = sessions.Count(x => x.Status == SessionStatus.Done)
                },
                nextVisit = next is null ? null : new { next.Id, next.Code, next.Date, next.Start, next.ActivityName, next.ProviderName, next.Status }
            };
        });

        g.MapGet("/patients/{id:guid}/authorizations", async (Guid id, Session s) =>
        {
            var me = s.Require(Role.Patient, Role.Coordinator);
            if (me.Role == Role.Patient && me.PatientId != id) throw new ForbiddenException();
            var list = await s.Db.FamilyAuthorizations.Include(a => a.FamilyMember)
                .Where(a => a.PatientId == id).OrderByDescending(a => a.GrantedAt).ToListAsync();
            return list.Select(a => new
            {
                a.Id, a.Relationship, a.Status, a.GrantedAt, a.RevokedAt, a.CanViewPlan, a.CanViewHistory, a.CanRequestServices,
                familyMember = new { a.FamilyMember!.Id, a.FamilyMember.FullName, a.FamilyMember.DocumentNumber, a.FamilyMember.Phone }
            });
        });

        // HU03-E1: solo el propio paciente autoriza (un familiar no puede autorizarse a sí mismo).
        g.MapPost("/patients/{id:guid}/authorizations", async (Guid id, AuthorizeFamily b, Session s) =>
        {
            var me = s.Require(Role.Patient);
            if (me.PatientId != id) throw new ForbiddenException("Solo el paciente puede autorizar el acceso a su información.");
            var errors = new Dictionary<string, string[]>();
            if (string.IsNullOrWhiteSpace(b.FullName)) errors["fullName"] = ["Nombre del familiar es obligatorio."];
            if (string.IsNullOrWhiteSpace(b.DocumentNumber)) errors["documentNumber"] = ["Documento del familiar es obligatorio."];
            if (string.IsNullOrWhiteSpace(b.Relationship)) errors["relationship"] = ["Indica el parentesco."];
            if (!b.CanViewPlan && !b.CanViewHistory && !b.CanRequestServices) errors["scope"] = ["Selecciona al menos un permiso."];
            if (errors.Count > 0) throw DomainException.Validation("Completa los datos de la autorización.", errors);

            var family = await s.Db.FamilyMembers.FirstOrDefaultAsync(f => f.DocumentNumber == b.DocumentNumber.Trim());
            if (family is null)
            {
                family = new FamilyMember { FullName = b.FullName.Trim(), DocumentNumber = b.DocumentNumber.Trim(), Phone = b.Phone?.Trim() ?? "" };
                s.Db.FamilyMembers.Add(family);
                s.Db.Users.Add(new User
                {
                    DisplayName = family.FullName, Subtitle = $"Familiar · {b.Relationship.Trim()}", Role = Role.Family,
                    FamilyMemberId = family.Id, SortOrder = 22
                });
            }
            else if (await s.Db.FamilyAuthorizations.AnyAsync(a => a.PatientId == id && a.FamilyMemberId == family.Id && a.Status == AuthorizationStatus.Active))
                throw new DomainException("already_authorized", "Ese familiar ya tiene una autorización activa.");

            var auth = new FamilyAuthorization
            {
                PatientId = id, FamilyMemberId = family.Id, Relationship = b.Relationship.Trim(), CanViewPlan = b.CanViewPlan,
                CanViewHistory = b.CanViewHistory, CanRequestServices = b.CanRequestServices, GrantedAt = s.Now
            };
            s.Db.FamilyAuthorizations.Add(auth);
            s.Audit("FamilyAuthorization", auth.Id, "granted", $"Acceso autorizado a {family.FullName} ({auth.Relationship})", id);
            var familyUsers = await s.Db.Users.Where(u => u.FamilyMemberId == family.Id).Select(u => u.Id).ToListAsync();
            s.Notify(familyUsers, "Nueva autorización", $"{me.Name} te autorizó a consultar su información.", "/familiar");
            s.Publish("authorizations", "personas");
            await s.CommitAsync();
            return Results.Ok(new { auth.Id });
        });

        // HU03-E2: revocar bloquea consultas posteriores.
        g.MapPost("/authorizations/{id:guid}/revoke", async (Guid id, Session s) =>
        {
            var me = s.Require(Role.Patient);
            var auth = await s.Db.FamilyAuthorizations.Include(a => a.FamilyMember).FirstOrDefaultAsync(a => a.Id == id)
                       ?? throw new NotFoundException("Autorización");
            if (auth.PatientId != me.PatientId) throw new ForbiddenException();
            auth.Revoke(s.Now);
            s.Audit("FamilyAuthorization", auth.Id, "revoked", $"Acceso revocado a {auth.FamilyMember!.FullName}", auth.PatientId);
            var familyUsers = await s.Db.Users.Where(u => u.FamilyMemberId == auth.FamilyMemberId).Select(u => u.Id).ToListAsync();
            s.Notify(familyUsers, "Autorización revocada", $"{me.Name} revocó tu acceso a su información.", "/familiar");
            s.Publish("authorizations");
            await s.CommitAsync();
            return Results.Ok();
        });
    }
}
