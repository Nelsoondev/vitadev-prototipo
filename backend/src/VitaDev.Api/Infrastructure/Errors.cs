using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using VitaDev.Domain;

namespace VitaDev.Api.Infrastructure;

/// <summary>Traduce excepciones de dominio a ProblemDetails con mensajes comprensibles.</summary>
public class DomainExceptionHandler(IProblemDetailsService problems, ILogger<DomainExceptionHandler> log) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext ctx, Exception ex, CancellationToken ct)
    {
        var (status, code, title, errors) = ex switch
        {
            DomainException d => (d.Status, d.Code, d.Message, d.Errors),
            ForbiddenException f => (StatusCodes.Status403Forbidden, "forbidden", f.Message, null),
            NotFoundException n => (StatusCodes.Status404NotFound, "not_found", n.Message, null),
            BadHttpRequestException b => (StatusCodes.Status400BadRequest, "bad_request", "La solicitud no es válida.", (IDictionary<string, string[]>?)null),
            _ => (StatusCodes.Status500InternalServerError, "server_error", "Ocurrió un error inesperado.", null)
        };
        if (status >= 500) log.LogError(ex, "Unhandled error");

        ctx.Response.StatusCode = status;
        var pd = new ProblemDetails { Status = status, Title = title };
        pd.Extensions["code"] = code;
        if (errors is not null) pd.Extensions["errors"] = errors;
        return await problems.TryWriteAsync(new ProblemDetailsContext { HttpContext = ctx, ProblemDetails = pd, Exception = ex });
    }
}
