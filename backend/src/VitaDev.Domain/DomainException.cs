namespace VitaDev.Domain;

/// <summary>Violación de una regla de negocio. Se traduce a 409/422 con un mensaje comprensible.</summary>
public class DomainException(string code, string message, IDictionary<string, string[]>? errors = null, int status = 409)
    : Exception(message)
{
    public string Code { get; } = code;
    public int Status { get; } = status;
    public IDictionary<string, string[]>? Errors { get; } = errors;

    public static DomainException Validation(string message, IDictionary<string, string[]> errors) =>
        new("validation", message, errors, 422);
}

public class ForbiddenException(string message = "Operación restringida para tu rol.") : Exception(message);

public class NotFoundException(string what) : Exception($"{what} no encontrado.");

public static class Catalog
{
    public static readonly string[] Districts = ["Santiago de Surco", "San Borja", "Surquillo", "Miraflores"];

    public static readonly string[] Services = ["Enfermería", "Rehabilitación", "Medicina", "Laboratorio", "Nutrición"];

    public static readonly string[] RequiredDocuments = ["DNI", "Título profesional", "Colegiatura vigente", "Certificado de antecedentes"];

    /// <summary>Franjas de atención de 2 horas.</summary>
    public static readonly TimeOnly[] Blocks = [new(8, 0), new(10, 0), new(14, 0), new(16, 0)];

    public static readonly TimeSpan BlockLength = TimeSpan.FromHours(2);

    public const int MinimumAge = 18;

    public static int AgeOn(DateOnly birth, DateOnly today)
    {
        var age = today.Year - birth.Year;
        if (birth > today.AddYears(-age)) age--;
        return age;
    }
}
