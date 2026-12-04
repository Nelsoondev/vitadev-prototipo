using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using VitaDev.Domain;

namespace VitaDev.Api.Infrastructure;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public const string Schema = "vitadev";

    public DbSet<User> Users => Set<User>();
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<FamilyMember> FamilyMembers => Set<FamilyMember>();
    public DbSet<FamilyAuthorization> FamilyAuthorizations => Set<FamilyAuthorization>();
    public DbSet<Provider> Providers => Set<Provider>();
    public DbSet<ProviderDocument> ProviderDocuments => Set<ProviderDocument>();
    public DbSet<AvailabilitySlot> Slots => Set<AvailabilitySlot>();
    public DbSet<CarePlan> CarePlans => Set<CarePlan>();
    public DbSet<PlanActivity> PlanActivities => Set<PlanActivity>();
    public DbSet<PlanSession> PlanSessions => Set<PlanSession>();
    public DbSet<ServiceRequest> ServiceRequests => Set<ServiceRequest>();
    public DbSet<Visit> Visits => Set<Visit>();
    public DbSet<VisitAssignment> VisitAssignments => Set<VisitAssignment>();
    public DbSet<VisitChange> VisitChanges => Set<VisitChange>();
    public DbSet<CareRecord> CareRecords => Set<CareRecord>();
    public DbSet<AuditEvent> AuditEvents => Set<AuditEvent>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<Incident> Incidents => Set<Incident>();
    public DbSet<LabOrder> LabOrders => Set<LabOrder>();
    public DbSet<MedicationDelivery> MedicationDeliveries => Set<MedicationDelivery>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<Settlement> Settlements => Set<Settlement>();

    protected override void ConfigureConventions(ModelConfigurationBuilder b)
    {
        // Enums como texto: legible en el panel de Supabase y estable ante reordenamientos.
        b.Properties<Role>().HaveConversion<string>();
        b.Properties<AuthorizationStatus>().HaveConversion<string>();
        b.Properties<ProviderStatus>().HaveConversion<string>();
        b.Properties<PlanStatus>().HaveConversion<string>();
        b.Properties<SessionStatus>().HaveConversion<string>();
        b.Properties<RequestStatus>().HaveConversion<string>();
        b.Properties<VisitStatus>().HaveConversion<string>();
        b.Properties<AssignmentStatus>().HaveConversion<string>();
        b.Properties<AssignmentKind>().HaveConversion<string>();
        b.Properties<SlotStatus>().HaveConversion<string>();
        b.Properties<ChangeType>().HaveConversion<string>();
        b.Properties<ChangeStatus>().HaveConversion<string>();
        b.Properties<IncidentStatus>().HaveConversion<string>();
        b.Properties<LabOrderStatus>().HaveConversion<string>();
        b.Properties<DeliveryStatus>().HaveConversion<string>();
        b.Properties<PaymentStatus>().HaveConversion<string>();
        b.Properties<SettlementStatus>().HaveConversion<string>();
        b.Properties<decimal>().HavePrecision(10, 2);
    }

    protected override void OnModelCreating(ModelBuilder m)
    {
        if (Database.IsNpgsql()) m.HasDefaultSchema(Schema);

        // Los Id se generan en el dominio: así EF marca como nuevas las entidades agregadas a colecciones.
        foreach (var t in m.Model.GetEntityTypes())
            t.FindProperty("Id")?.ValueGenerated = Microsoft.EntityFrameworkCore.Metadata.ValueGenerated.Never;

        var listComparer = new ValueComparer<List<string>>(
            (a, b) => a!.SequenceEqual(b!), l => l.Aggregate(0, (h, s) => HashCode.Combine(h, s.GetHashCode())), l => l.ToList());

        m.Entity<Provider>(e =>
        {
            e.Property(p => p.Services).HasConversion(v => string.Join('|', v), v => v.Split('|', StringSplitOptions.RemoveEmptyEntries).ToList())
                .Metadata.SetValueComparer(listComparer);
            e.Property(p => p.Districts).HasConversion(v => string.Join('|', v), v => v.Split('|', StringSplitOptions.RemoveEmptyEntries).ToList())
                .Metadata.SetValueComparer(listComparer);
            e.HasMany(p => p.Documents).WithOne().HasForeignKey(d => d.ProviderId).OnDelete(DeleteBehavior.Cascade);
            e.Ignore(p => p.IsApproved);
        });

        m.Entity<Patient>().Ignore(p => p.FullName);
        m.Entity<FamilyAuthorization>().HasOne(a => a.FamilyMember).WithMany().HasForeignKey(a => a.FamilyMemberId);
        m.Entity<FamilyAuthorization>().HasOne<Patient>().WithMany().HasForeignKey(a => a.PatientId);

        m.Entity<AvailabilitySlot>(e =>
        {
            e.HasIndex(s => new { s.ProviderId, s.Date, s.Start }).IsUnique();
            e.HasOne<Provider>().WithMany().HasForeignKey(s => s.ProviderId).OnDelete(DeleteBehavior.Cascade);
        });

        m.Entity<CarePlan>(e =>
        {
            e.HasMany(p => p.Activities).WithOne().HasForeignKey(a => a.PlanId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(p => p.PatientId).IsUnique();
            e.HasOne<Patient>().WithMany().HasForeignKey(p => p.PatientId);
        });
        m.Entity<PlanActivity>().HasMany(a => a.Sessions).WithOne(s => s.Activity).HasForeignKey(s => s.ActivityId).OnDelete(DeleteBehavior.Cascade);

        m.Entity<ServiceRequest>().HasIndex(r => r.Status);
        m.Entity<Visit>(e =>
        {
            e.HasMany(v => v.Assignments).WithOne().HasForeignKey(a => a.VisitId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(v => v.Changes).WithOne().HasForeignKey(c => c.VisitId).OnDelete(DeleteBehavior.Cascade);
            e.Ignore(v => v.PendingChange);
            e.HasIndex(v => v.PatientId);
            e.HasIndex(v => v.ProviderId);
        });
        m.Entity<AuditEvent>().HasIndex(a => a.PatientId);
        m.Entity<AuditEvent>().HasIndex(a => a.VisitId);
        m.Entity<Notification>().HasIndex(n => n.UserId);
    }
}
