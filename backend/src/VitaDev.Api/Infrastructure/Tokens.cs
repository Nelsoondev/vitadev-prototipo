using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using VitaDev.Domain;

namespace VitaDev.Api.Infrastructure;

public class TokenService(IConfiguration config)
{
    public const string Issuer = "vitadev-demo";

    public static SymmetricSecurityKey Key(IConfiguration config) =>
        new(Encoding.UTF8.GetBytes(config["Jwt:Key"] is { Length: >= 32 } k ? k : "vitadev-local-development-key-change-me-0123456789"));

    public string Issue(User u)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, u.Id.ToString()),
            new(ClaimTypes.Name, u.DisplayName),
            new(ClaimTypes.Role, u.Role.ToString()),
        };
        if (u.PatientId is { } p) claims.Add(new("patientId", p.ToString()));
        if (u.FamilyMemberId is { } f) claims.Add(new("familyMemberId", f.ToString()));
        if (u.ProviderId is { } pr) claims.Add(new("providerId", pr.ToString()));

        var token = new JwtSecurityToken(Issuer, Issuer, claims, expires: DateTime.UtcNow.AddHours(12),
            signingCredentials: new SigningCredentials(Key(config), SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
