#pragma warning disable EF1002 // SQL construido solo con constantes internas (nombre de esquema/tablas).
using Microsoft.EntityFrameworkCore;
using VitaDev.Domain;

namespace VitaDev.Api.Infrastructure;

/// <summary>Crea el esquema y carga los datos ficticios de la sección 7 de la especificación.</summary>
public static class Seed
{
    private const long InitLockKey = 727274;

    public static async Task InitializeAsync(AppDbContext db, bool recreate = false)
    {
        // Varias instancias pueden arrancar a la vez (p. ej. Vercel): se serializa la inicialización con un
        // bloqueo asesor de Postgres sobre una conexión fija, para que solo una cree el esquema y siembre.
        if (!db.Database.IsNpgsql())
        {
            await InitializeCoreAsync(db, recreate);
            return;
        }

        await db.Database.OpenConnectionAsync();
        try
        {
            await db.Database.ExecuteSqlRawAsync($"SELECT pg_advisory_lock({InitLockKey});");
            try { await InitializeCoreAsync(db, recreate); }
            finally { await db.Database.ExecuteSqlRawAsync($"SELECT pg_advisory_unlock({InitLockKey});"); }
        }
        finally { await db.Database.CloseConnectionAsync(); }
    }

    private static async Task InitializeCoreAsync(AppDbContext db, bool recreate)
    {
        if (db.Database.IsNpgsql())
        {
            var schema = AppDbContext.Schema;
            if (recreate) await db.Database.ExecuteSqlRawAsync($"DROP SCHEMA IF EXISTS {schema} CASCADE;");
            var exists = await db.Database.SqlQueryRaw<bool>(
                $"SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = '{schema}') AS \"Value\"").SingleAsync();
            if (!exists)
            {
                await db.Database.ExecuteSqlRawAsync($"CREATE SCHEMA IF NOT EXISTS {schema};");
                await db.Database.ExecuteSqlRawAsync(db.Database.GenerateCreateScript());
                // El acceso es solo vía API: RLS sin políticas bloquea el acceso directo por la API pública de Supabase.
                await db.Database.ExecuteSqlRawAsync($"""
                    DO $$ DECLARE t record; BEGIN
                      FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = '{schema}' LOOP
                        EXECUTE format('ALTER TABLE {schema}.%I ENABLE ROW LEVEL SECURITY', t.tablename);
                      END LOOP;
                    END $$;
                    """);
            }
        }
        else
        {
            if (recreate) await db.Database.EnsureDeletedAsync();
            await db.Database.EnsureCreatedAsync();
        }

        if (!await db.Users.AnyAsync()) await LoadAsync(db);
    }

    public static async Task ResetAsync(AppDbContext db)
    {
        if (db.Database.IsNpgsql())
        {
            var tables = db.Model.GetEntityTypes().Select(t => $"{AppDbContext.Schema}.\"{t.GetTableName()}\"").Distinct();
            await db.Database.ExecuteSqlRawAsync($"TRUNCATE {string.Join(", ", tables)} CASCADE;");
            db.ChangeTracker.Clear();
            await LoadAsync(db);
        }
        else
        {
            await InitializeAsync(db, recreate: true);
        }
    }

    private static async Task LoadAsync(AppDbContext db)
    {
        var today = Clock.Today;
        var now = Clock.Now;
        DateTime At(DateOnly d, TimeOnly t) => d.ToDateTime(t, DateTimeKind.Utc).AddHours(5); // hora de Lima → UTC

        // ---- Pacientes (ficticios) ----
        var patientA = new Patient
        {
            FirstNames = "Carlos Alberto", LastNames = "Mendoza Quispe", DocumentNumber = "70000001",
            BirthDate = today.AddYears(-42).AddDays(-37), Phone = "999 000 001", Address = "Av. Los Fresnos 245, dpto. 302 (ficticia)",
            District = "Santiago de Surco", Diagnosis = "Post-operatorio de colecistectomía laparoscópica", CreatedAt = now.AddDays(-12)
        };
        var patientB = new Patient
        {
            FirstNames = "Elena", LastNames = "Vargas Huamán", DocumentNumber = "70000002",
            BirthDate = today.AddYears(-67).AddDays(-120), Phone = "999 000 002", Address = "Calle Las Dalias 118 (ficticia)",
            District = "Miraflores", CreatedAt = now.AddDays(-5)
        };
        db.Patients.AddRange(patientA, patientB);

        // ---- Familiares y autorizaciones ----
        var familyA = new FamilyMember { FullName = "Lucía Mendoza Vargas", DocumentNumber = "70000011", Phone = "999 000 011" };
        var familyB = new FamilyMember { FullName = "Jorge Mendoza Quispe", DocumentNumber = "70000012", Phone = "999 000 012" };
        db.FamilyMembers.AddRange(familyA, familyB);
        db.FamilyAuthorizations.AddRange(
            new FamilyAuthorization { PatientId = patientA.Id, FamilyMemberId = familyA.Id, Relationship = "Hija", GrantedAt = now.AddDays(-11) },
            new FamilyAuthorization { PatientId = patientB.Id, FamilyMemberId = familyA.Id, Relationship = "Hija", GrantedAt = now.AddDays(-5) },
            new FamilyAuthorization
            {
                PatientId = patientA.Id, FamilyMemberId = familyB.Id, Relationship = "Hermano", GrantedAt = now.AddDays(-11),
                Status = AuthorizationStatus.Revoked, RevokedAt = now.AddDays(-3)
            });

        // ---- Prestadores ----
        List<ProviderDocument> Docs() => Catalog.RequiredDocuments
            .Select(d => new ProviderDocument { Type = d, FileName = $"{d.ToLowerInvariant().Replace(' ', '-')}-ficticio.pdf" }).ToList();
        var provA = new Provider
        {
            FullName = "Lic. Ana Torres Salas", DocumentNumber = "40000001", LicenseNumber = "CEP 00001 (ficticio)", Phone = "988 000 001",
            Email = "ana.torres@demo.vitadev", Services = ["Enfermería"], Specialty = "Enfermería quirúrgica",
            Competencies = "Curación de heridas, control de signos vitales, administración de medicamentos",
            Districts = ["Santiago de Surco", "San Borja", "Surquillo"], Status = ProviderStatus.Approved, ReviewedBy = "Valeria Ríos",
            ReviewedAt = now.AddDays(-30), VisitFee = 90, Documents = Docs()
        };
        var provB = new Provider
        {
            FullName = "Lic. Bruno Castillo Paredes", DocumentNumber = "40000002", LicenseNumber = "CTMP 00002 (ficticio)", Phone = "988 000 002",
            Email = "bruno.castillo@demo.vitadev", Services = ["Rehabilitación", "Enfermería"], Specialty = "Terapia física y rehabilitación",
            Competencies = "Fisioterapia respiratoria, movilidad, curaciones básicas", Districts = [.. Catalog.Districts],
            Status = ProviderStatus.Approved, ReviewedBy = "Valeria Ríos", ReviewedAt = now.AddDays(-28), VisitFee = 100, Documents = Docs()
        };
        var provC = new Provider
        {
            FullName = "Lic. Carla Núñez Vega", DocumentNumber = "40000003", LicenseNumber = "CEP 00003 (ficticio)", Phone = "988 000 003",
            Email = "carla.nunez@demo.vitadev", Services = ["Enfermería"], Specialty = "Enfermería geriátrica",
            Competencies = "Cuidado del adulto mayor, prevención de escaras", Districts = ["Santiago de Surco", "Miraflores"],
            Status = ProviderStatus.PendingReview, VisitFee = 85, Documents = Docs(), CreatedAt = now.AddDays(-2)
        };
        var provD = new Provider
        {
            FullName = "Tec. Diego Ramos Chávez", DocumentNumber = "40000004", LicenseNumber = "Registro técnico 004 (ficticio)", Phone = "988 000 004",
            Email = "diego.ramos@demo.vitadev", Services = ["Laboratorio"], Specialty = "Toma de muestras",
            Competencies = "Venopunción, toma de muestras a domicilio", Districts = ["San Borja", "Surquillo"],
            Status = ProviderStatus.PendingReview, VisitFee = 60, Documents = Docs()[..3], CreatedAt = now.AddDays(-1)
        };
        var provM = new Provider
        {
            FullName = "Dr. Martín Salazar León", DocumentNumber = "40000005", LicenseNumber = "CMP 00005 (ficticio)", Phone = "988 000 005",
            Email = "martin.salazar@demo.vitadev", Services = ["Medicina"], Specialty = "Medicina interna",
            Competencies = "Seguimiento post-alta, emisión de planes de cuidado", Districts = [.. Catalog.Districts],
            Status = ProviderStatus.Approved, ReviewedBy = "Valeria Ríos", ReviewedAt = now.AddDays(-40), CanConfirmPlans = true,
            VisitFee = 150, Documents = Docs()
        };
        db.Providers.AddRange(provA, provB, provC, provD, provM);

        // ---- Disponibilidad (próximos 14 días, lunes a sábado) ----
        var slots = new List<AvailabilitySlot>();
        void Offer(Provider p, TimeOnly[] blocks, Func<int, bool>? skip = null)
        {
            for (var i = 0; i <= 14; i++)
            {
                var d = today.AddDays(i);
                if (d.DayOfWeek == DayOfWeek.Sunday || (skip?.Invoke(i) ?? false)) continue;
                foreach (var b in blocks)
                    slots.Add(new AvailabilitySlot { ProviderId = p.Id, Date = d, Start = b, End = b.Add(Catalog.BlockLength) });
            }
        }
        var b8 = Catalog.Blocks[0]; var b10 = Catalog.Blocks[1]; var b14 = Catalog.Blocks[2]; var b16 = Catalog.Blocks[3];
        Offer(provA, [b8, b10, b14]);
        Offer(provB, [b10, b14, b16], i => i == 4); // sin disponibilidad el día +4 → escenario HU10-E2
        Offer(provM, [b8, b10]);
        db.Slots.AddRange(slots);

        // ---- Plan A (confirmado) ----
        var plan = new CarePlan
        {
            PatientId = patientA.Id, Diagnosis = patientA.Diagnosis!, StartDate = today.AddDays(-10),
            Notes = "Paciente estable. Vigilar signos de infección en herida y dolor abdominal.",
            CreatedByProviderId = provM.Id, CreatedAt = now.AddDays(-11)
        };
        var nursing = new PlanActivity
        {
            PlanId = plan.Id, Order = 1, ServiceType = "Enfermería", Name = "Curación de herida operatoria y control de signos vitales",
            Frequency = "2 veces por semana", DurationMinutes = 60, TotalSessions = 4, Responsible = "Enfermería",
            Observations = "Usar técnica estéril. Registrar aspecto de la herida."
        };
        var rehab = new PlanActivity
        {
            PlanId = plan.Id, Order = 2, ServiceType = "Rehabilitación", Name = "Terapia física respiratoria y movilidad",
            Frequency = "1 vez por semana", DurationMinutes = 45, TotalSessions = 3, Responsible = "Terapia física",
            Observations = "Ejercicios de respiración incentivada y caminata progresiva."
        };
        plan.Activities.AddRange([nursing, rehab]);
        plan.Confirm(provM, now.AddDays(-10));
        db.CarePlans.Add(plan);

        var seq = 0;
        string ReqCode() => $"SOL-{++seq:0000}";
        var vseq = 0;
        string VisCode() => $"VIS-{++vseq:0000}";
        var coordName = "Valeria Ríos";

        // Sesiones 1 y 2 de enfermería: realizadas (con registro de atención y pago).
        for (var i = 0; i < 2; i++)
        {
            var date = today.AddDays(-8 + i * 4);
            var session = nursing.Sessions[i];
            var req = new ServiceRequest
            {
                Code = ReqCode(), PatientId = patientA.Id, SessionId = session.Id, ServiceType = nursing.ServiceType,
                ActivityName = $"{nursing.Name} · sesión {i + 1}/4", RequestedByUserId = Guid.Empty, RequestedByName = familyA.FullName,
                Address = patientA.Address, District = patientA.District, PreferredDate = date, PreferredStart = b10,
                Status = RequestStatus.Done, CreatedAt = At(date.AddDays(-2), b10)
            };
            var visit = Visit.FromRequest(req, VisCode());
            visit.ProviderId = provA.Id; visit.ProviderName = provA.FullName; visit.Status = VisitStatus.Done;
            visit.CreatedAt = req.CreatedAt;
            visit.Assignments.Add(new VisitAssignment
            {
                VisitId = visit.Id, ProviderId = provA.Id, ProviderName = provA.FullName, Kind = AssignmentKind.Initial,
                Status = AssignmentStatus.Accepted, Date = date, Start = b10, CreatedAt = req.CreatedAt.AddHours(1), RespondedAt = req.CreatedAt.AddHours(2)
            });
            req.VisitId = visit.Id;
            session.Status = SessionStatus.Done; session.VisitId = visit.Id;
            session.CompletedAt = At(date, b10).AddMinutes(55); session.CompletedBy = provA.FullName;
            db.ServiceRequests.Add(req);
            db.Visits.Add(visit);
            db.CareRecords.Add(new CareRecord
            {
                VisitId = visit.Id, PatientId = patientA.Id, ProviderId = provA.Id, ProviderName = provA.FullName,
                PerformedAt = session.CompletedAt.Value, Activity = nursing.Name,
                Observations = i == 0
                    ? "Herida limpia, bordes afrontados, sin secreción. Se realiza curación y se educa a la familia."
                    : "Evolución favorable. Leve eritema perilesional, sin signos de infección. Dolor 2/10.",
                BloodPressure = i == 0 ? "128/82" : "122/78", HeartRate = i == 0 ? 84 : 78, Temperature = i == 0 ? 36.9m : 36.6m, OxygenSaturation = 97
            });
            db.Payments.Add(new Payment
            {
                Code = $"PAG-{i + 1:0000}", PatientId = patientA.Id, VisitId = visit.Id, ProviderId = provA.Id,
                Concept = $"{nursing.ServiceType} · {visit.Code}", Amount = provA.VisitFee,
                Status = i == 0 ? PaymentStatus.Paid : PaymentStatus.Pending, Method = i == 0 ? "Pago simulado" : null,
                ReceiptNumber = i == 0 ? "SIM-000001" : null, PaidBy = i == 0 ? familyA.FullName : null,
                PaidAt = i == 0 ? At(date, b14) : null, CreatedAt = At(date, b10).AddHours(1)
            });
            Audit(db, "Visit", visit.Id, "created", $"Solicitud {req.Code} creada por {familyA.FullName}", patientA.Id, visit.Id, familyA.FullName, "Family", req.CreatedAt);
            Audit(db, "Visit", visit.Id, "assigned", $"Asignada a {provA.FullName}", patientA.Id, visit.Id, coordName, "Coordinator", req.CreatedAt.AddHours(1));
            Audit(db, "Visit", visit.Id, "accepted", $"{provA.FullName} aceptó la visita", patientA.Id, visit.Id, provA.FullName, "Provider", req.CreatedAt.AddHours(2));
            Audit(db, "Visit", visit.Id, "completed", "Atención registrada como Realizada", patientA.Id, visit.Id, provA.FullName, "Provider", session.CompletedAt.Value);
        }

        // Sesión 3 de enfermería: visita confirmada en 2 días (para simular ausencia → reprogramar/reemplazar).
        {
            var date = today.AddDays(2);
            if (date.DayOfWeek == DayOfWeek.Sunday) date = date.AddDays(1);
            var session = nursing.Sessions[2];
            var req = new ServiceRequest
            {
                Code = ReqCode(), PatientId = patientA.Id, SessionId = session.Id, ServiceType = nursing.ServiceType,
                ActivityName = $"{nursing.Name} · sesión 3/4", RequestedByName = familyA.FullName, Address = patientA.Address,
                District = patientA.District, PreferredDate = date, PreferredStart = b10, Status = RequestStatus.Confirmed, CreatedAt = now.AddDays(-1)
            };
            var visit = Visit.FromRequest(req, VisCode());
            var slot = slots.First(s => s.ProviderId == provA.Id && s.Date == date && s.Start == b10);
            visit.ProviderId = provA.Id; visit.ProviderName = provA.FullName; visit.SlotId = slot.Id; visit.Status = VisitStatus.Confirmed;
            visit.CreatedAt = req.CreatedAt;
            visit.Assignments.Add(new VisitAssignment
            {
                VisitId = visit.Id, ProviderId = provA.Id, ProviderName = provA.FullName, Kind = AssignmentKind.Initial,
                Status = AssignmentStatus.Accepted, Date = date, Start = b10, CreatedAt = now.AddHours(-20), RespondedAt = now.AddHours(-18)
            });
            slot.Status = SlotStatus.Occupied; slot.VisitId = visit.Id;
            req.VisitId = visit.Id;
            session.Status = SessionStatus.Scheduled; session.VisitId = visit.Id;
            db.ServiceRequests.Add(req);
            db.Visits.Add(visit);
            Audit(db, "Visit", visit.Id, "created", $"Solicitud {req.Code} creada por {familyA.FullName}", patientA.Id, visit.Id, familyA.FullName, "Family", req.CreatedAt);
            Audit(db, "Visit", visit.Id, "assigned", $"Asignada a {provA.FullName}", patientA.Id, visit.Id, coordName, "Coordinator", now.AddHours(-20));
            Audit(db, "Visit", visit.Id, "accepted", $"{provA.FullName} aceptó la visita", patientA.Id, visit.Id, provA.FullName, "Provider", now.AddHours(-18));
        }

        // Rehabilitación sesión 1: solicitud sin prestadores disponibles ese día (HU10-E2).
        {
            var date = today.AddDays(4);
            if (date.DayOfWeek == DayOfWeek.Sunday) date = date.AddDays(1);
            var session = rehab.Sessions[0];
            session.Status = SessionStatus.Requested;
            var req = new ServiceRequest
            {
                Code = ReqCode(), PatientId = patientA.Id, SessionId = session.Id, ServiceType = rehab.ServiceType,
                ActivityName = $"{rehab.Name} · sesión 1/3", RequestedByName = familyA.FullName, Address = patientA.Address,
                District = patientA.District, PreferredDate = date, PreferredStart = b8, Notes = "Preferible por la mañana.",
                CreatedAt = now.AddHours(-3)
            };
            db.ServiceRequests.Add(req);
        }

        Audit(db, "CarePlan", plan.Id, "confirmed", $"Plan confirmado por {provM.FullName}", patientA.Id, null, provM.FullName, "Provider", plan.ConfirmedAt!.Value);

        // ---- Personas del acceso demostrativo ----
        var coordinator = new User { DisplayName = coordName, Subtitle = "Coordinadora VitaDev", Role = Role.Coordinator, SortOrder = 1 };
        db.Users.AddRange(
            new User { DisplayName = patientA.FullName, Subtitle = "Paciente A · 42 años · Santiago de Surco", Role = Role.Patient, PatientId = patientA.Id, SortOrder = 10 },
            new User { DisplayName = patientB.FullName, Subtitle = "Paciente B · 67 años · Miraflores · sin plan", Role = Role.Patient, PatientId = patientB.Id, SortOrder = 11 },
            new User { DisplayName = familyA.FullName, Subtitle = "Familiar A · autorización activa", Role = Role.Family, FamilyMemberId = familyA.Id, SortOrder = 20 },
            new User { DisplayName = familyB.FullName, Subtitle = "Familiar B · autorización revocada", Role = Role.Family, FamilyMemberId = familyB.Id, SortOrder = 21 },
            new User { DisplayName = provA.FullName, Subtitle = "Profesional A · Enfermería · aprobada", Role = Role.Provider, ProviderId = provA.Id, SortOrder = 30 },
            new User { DisplayName = provB.FullName, Subtitle = "Profesional B · Rehabilitación · aprobado", Role = Role.Provider, ProviderId = provB.Id, SortOrder = 31 },
            new User { DisplayName = provC.FullName, Subtitle = "Profesional C · Enfermería · pendiente", Role = Role.Provider, ProviderId = provC.Id, SortOrder = 32 },
            new User { DisplayName = provM.FullName, Subtitle = "Médico tratante · confirma planes", Role = Role.Provider, ProviderId = provM.Id, SortOrder = 33 },
            new User { DisplayName = provD.FullName, Subtitle = "Laboratorio · pendiente", Role = Role.Provider, ProviderId = provD.Id, SortOrder = 34 },
            coordinator);

        // ---- Complementarias (simuladas) ----
        db.Incidents.Add(new Incident
        {
            Code = "INC-0001", PatientId = patientA.Id, Category = "Puntualidad", Severity = "Baja",
            Description = "La primera visita inició 20 minutos tarde.", ReportedBy = familyA.FullName, Status = IncidentStatus.Resolved,
            Resolution = "Se coordinó con la prestadora y se ajustó la ruta.", CreatedAt = now.AddDays(-8), UpdatedAt = now.AddDays(-7)
        });
        db.LabOrders.AddRange(
            new LabOrder
            {
                Code = "LAB-0001", PatientId = patientA.Id, Tests = "Hemograma completo, PCR", ScheduledDate = today.AddDays(-6),
                Status = LabOrderStatus.ResultAvailable, ResultSummary = "Valores dentro de rangos de referencia (resultado simulado).", CreatedAt = now.AddDays(-9)
            },
            new LabOrder { Code = "LAB-0002", PatientId = patientA.Id, Tests = "Perfil hepático", Status = LabOrderStatus.Requested, CreatedAt = now.AddHours(-5) });
        db.MedicationDeliveries.Add(new MedicationDelivery
        {
            Code = "MED-0001", PatientId = patientA.Id, PrescriptionCode = "RX-2026-0101 (ficticia)", PrescribedBy = provM.FullName,
            Items = "Paracetamol 500 mg · 1 tableta cada 8 h por 5 días\nOmeprazol 20 mg · 1 cápsula en ayunas por 14 días",
            Status = DeliveryStatus.OnTheWay, EstimatedDate = today, CreatedAt = now.AddDays(-1)
        });

        db.Notifications.Add(new Notification
        {
            UserId = coordinator.Id, Title = "Solicitud sin asignar", Body = "Terapia física de Carlos Alberto Mendoza Quispe espera asignación.",
            Link = "/coordinador/solicitudes", CreatedAt = now.AddHours(-3)
        });

        await db.SaveChangesAsync();
    }

    private static void Audit(AppDbContext db, string type, Guid id, string action, string desc, Guid? patientId, Guid? visitId,
        string actor, string role, DateTime at) =>
        db.AuditEvents.Add(new AuditEvent
        {
            EntityType = type, EntityId = id, Action = action, Description = desc, PatientId = patientId, VisitId = visitId,
            ActorName = actor, ActorRole = role, CreatedAt = at
        });
}
