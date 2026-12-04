using System.Security.Claims;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;
using VitaDev.Api.Features;
using VitaDev.Api.Infrastructure;
using VitaDev.Api.Realtime;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

if (Environment.GetEnvironmentVariable("PORT") is { Length: > 0 } port)
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// ---- Persistencia: Supabase Postgres en producción, SQLite para desarrollo local sin dependencias ----
builder.Services.AddDbContext<AppDbContext>(o =>
{
    var cs = config.GetConnectionString("Db");
    if (config["Database:Provider"] == "Postgres")
        o.UseNpgsql(cs, npg => npg.MigrationsHistoryTable("__ef_migrations", AppDbContext.Schema)).UseSnakeCaseNamingConvention();
    else
        o.UseSqlite(cs ?? "Data Source=vitadev.db");
});

// ---- Acceso demostrativo con JWT firmado: los permisos se validan en el servidor ----
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidIssuer = TokenService.Issuer, ValidAudience = TokenService.Issuer, IssuerSigningKey = TokenService.Key(config),
        NameClaimType = ClaimTypes.Name, RoleClaimType = ClaimTypes.Role
    };
    // SignalR envía el token por query string en WebSockets.
    o.Events = new JwtBearerEvents
    {
        OnMessageReceived = ctx =>
        {
            if (ctx.Request.Path.StartsWithSegments("/hubs") && ctx.Request.Query["access_token"] is { Count: > 0 } t)
                ctx.Token = t;
            return Task.CompletedTask;
        }
    };
});
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new Microsoft.AspNetCore.Authorization.AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

var origins = (config["Cors:Origins"] ?? "http://localhost:4200").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .SetIsOriginAllowed(origin => origins.Contains(origin) || origins.Contains("*") ||
                                  (origins.Contains("*.vercel.app") && new Uri(origin).Host.EndsWith(".vercel.app")))
    .AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.Never;
});
builder.Services.AddSignalR().AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<DomainExceptionHandler>();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<Session>();
builder.Services.AddSingleton<TokenService>();
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

var app = builder.Build();

app.UseExceptionHandler();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

app.MapOpenApi().AllowAnonymous();
app.MapScalarApiReference(o => o.WithTitle("VitaDev API · prototipo")).AllowAnonymous();
app.MapHealthChecks("/health").AllowAnonymous();
app.MapGet("/", () => Results.Redirect("/scalar")).AllowAnonymous().ExcludeFromDescription();
app.MapHub<EventsHub>("/hubs/events");

app.MapAccess();
app.MapPatients();
app.MapPlans();
app.MapProviders();
app.MapScheduling();
app.MapVisits();
app.MapExtras();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await Seed.InitializeAsync(db, recreate: config.GetValue<bool>("Database:RecreateOnStart"));
}

app.Run();
