namespace VitaDev.Domain;

/// <summary>Persona del acceso demostrativo. No representa credenciales reales.</summary>
public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string DisplayName { get; set; } = "";
    public string Subtitle { get; set; } = "";
    public Role Role { get; set; }
    public Guid? PatientId { get; set; }
    public Guid? FamilyMemberId { get; set; }
    public Guid? ProviderId { get; set; }
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Patient
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string FirstNames { get; set; } = "";
    public string LastNames { get; set; } = "";
    public string DocumentNumber { get; set; } = "";
    public DateOnly BirthDate { get; set; }
    public string Phone { get; set; } = "";
    public string Address { get; set; } = "";
    public string District { get; set; } = "";
    public string? Diagnosis { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public string FullName => $"{FirstNames} {LastNames}";

    public static Patient Register(string firstNames, string lastNames, string documentNumber, DateOnly? birthDate,
        string phone, string address, string district, DateOnly today)
    {
        var errors = new Dictionary<string, string[]>();
        void Req(string field, string? value, string label)
        {
            if (string.IsNullOrWhiteSpace(value)) errors[field] = [$"{label} es obligatorio."];
        }
        Req("firstNames", firstNames, "Nombres");
        Req("lastNames", lastNames, "Apellidos");
        Req("documentNumber", documentNumber, "Documento");
        Req("phone", phone, "Teléfono");
        Req("address", address, "Dirección");
        Req("district", district, "Distrito");
        if (birthDate is null) errors["birthDate"] = ["Fecha de nacimiento es obligatoria."];
        if (errors.Count > 0)
            throw DomainException.Validation("Completa los datos obligatorios.", errors);

        var outOfScope = new Dictionary<string, string[]>();
        if (Catalog.AgeOn(birthDate!.Value, today) < Catalog.MinimumAge)
            outOfScope["birthDate"] = ["VitaDev atiende solo a pacientes de 18 años o más."];
        if (!Catalog.Districts.Contains(district))
            outOfScope["district"] = [$"La cobertura inicial es: {string.Join(", ", Catalog.Districts)}."];
        if (outOfScope.Count > 0)
            throw new DomainException("out_of_scope", "La solicitud no cumple el alcance del servicio. No se completó el registro.", outOfScope, 422);

        return new Patient
        {
            FirstNames = firstNames.Trim(), LastNames = lastNames.Trim(), DocumentNumber = documentNumber.Trim(),
            BirthDate = birthDate.Value, Phone = phone.Trim(), Address = address.Trim(), District = district
        };
    }
}

public class FamilyMember
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string FullName { get; set; } = "";
    public string DocumentNumber { get; set; } = "";
    public string Phone { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class FamilyAuthorization
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PatientId { get; set; }
    public Guid FamilyMemberId { get; set; }
    public FamilyMember? FamilyMember { get; set; }
    public string Relationship { get; set; } = "";
    public bool CanViewPlan { get; set; } = true;
    public bool CanViewHistory { get; set; } = true;
    public bool CanRequestServices { get; set; } = true;
    public AuthorizationStatus Status { get; set; } = AuthorizationStatus.Active;
    public DateTime GrantedAt { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAt { get; set; }

    public bool Allows(AccessScope scope) => Status == AuthorizationStatus.Active && scope switch
    {
        AccessScope.Profile => true,
        AccessScope.Plan => CanViewPlan,
        AccessScope.History => CanViewHistory,
        AccessScope.Request => CanRequestServices,
        _ => false
    };

    public void Revoke(DateTime now)
    {
        if (Status == AuthorizationStatus.Revoked)
            throw new DomainException("already_revoked", "La autorización ya estaba revocada.");
        Status = AuthorizationStatus.Revoked;
        RevokedAt = now;
    }
}

public enum AccessScope { Profile, Plan, History, Request }
