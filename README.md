# VitaDev — Prototipo MVP

Coordinación de cuidados domiciliarios después del alta hospitalaria.
Curso 1ASI0722 · Agile Project Management · UPC 2026-2.

> **Prototipo académico.** Datos clínicos y personales **ficticios**. No se prestan servicios de salud reales.
> La selección de perfil (P01) es un **acceso demostrativo**: no constituye autenticación real, aunque los permisos por rol
> y por autorización **sí se validan en el servidor**.

## Arquitectura

```
Angular 22 (Vercel) ──HTTPS / WebSocket──▶ ASP.NET Core .NET 10 (Render, Docker) ──Npgsql──▶ Supabase Postgres (esquema vitadev)
```

| Capa | Tecnología | Notas |
|---|---|---|
| Frontend | Angular 22 (standalone, signals, zoneless), Tailwind CSS 4 | `frontend/` · desplegado en Vercel |
| Backend | ASP.NET Core Minimal APIs, EF Core 10, SignalR, JWT, OpenAPI + Scalar | `backend/` · contenedor en Render |
| Datos | Supabase Postgres (prod) · SQLite (desarrollo local) | Esquema `vitadev` con RLS habilitado: solo la API accede |
| Tiempo real | SignalR `/hubs/events` | Cada cambio de dominio refresca las vistas abiertas y notifica a los involucrados |

### Backend (`backend/src`)

- `VitaDev.Domain` — entidades, estados y **reglas de negocio** (sin dependencias): registro de paciente (≥18 años, 4 distritos),
  autorización/revocación familiar, confirmación de plan por profesional autorizado, verificación de prestadores, franjas
  (Libre/Reservada/Ocupada), asignación, aceptación/rechazo, registro de atención, reprogramación y reemplazo con trazabilidad.
- `VitaDev.Api` — endpoints por módulo (`Features/`), `Session` (unidad de trabajo: usuario actual, permisos, auditoría,
  notificaciones y eventos en vivo), seed de datos ficticios y traducción de errores a ProblemDetails comprensibles.

### Frontend (`frontend/src/app`)

- `core/` — cliente API con recursos reactivos que se recargan por SignalR, sesión demo, guards por rol, toasts.
- `shared/` — sistema de diseño (badges de estado, línea de tiempo, modales, iconos).
- `layout/shell.ts` — navegación filtrada por rol (HU01), cambio rápido de perfil, notificaciones en vivo, modo oscuro.
- `features/` — pantallas P01–P21 y módulos complementarios simulados.

## Alcance implementado

| Módulo | HU | Pantallas |
|---|---|---|
| Acceso por roles | HU01 | P01–P05, acceso restringido |
| Registro y autorización | HU02, HU03 | P06, P07 |
| Plan domiciliario | HU04, HU05 | P08, P09 |
| Prestadores | HU06, HU07, HU08 | P10, P11, P12 |
| Programación | HU09, HU10, HU11 | P13, P14, P15, P16 |
| Seguimiento | HU12, HU13 | P17, P18, P19 |
| Cambios de visita | HU15, HU16 | P20, P21 |
| **Complementarias (simuladas)** | HU14, HU17, HU18, HU19, HU20 | Incidencias, laboratorio, medicamentos, pagos ficticios, liquidación |

Cada pantalla muestra su identificador (Pxx · HUxx) para facilitar la trazabilidad con el TF1. Las complementarias llevan la etiqueta **SIM**.
Este repositorio **no** registra resultados de pruebas: los 30 escenarios Given/When/Then deben ejecutarse y documentarse aparte.

## Datos ficticios (seed)

| Perfil | Uso |
|---|---|
| Carlos Alberto Mendoza Quispe — Paciente A, 42, Surco | Flujo principal; Plan A (4 sesiones de enfermería: 2 realizadas) + terapia física |
| Elena Vargas Huamán — Paciente B, 67, Miraflores | Sin plan (HU05-E2) |
| Lucía Mendoza Vargas — Familiar A | Autorización activa |
| Jorge Mendoza Quispe — Familiar B | Autorización revocada (HU03-E2, HU13-E2) |
| Lic. Ana Torres Salas — Profesional A | Enfermería, aprobada |
| Lic. Bruno Castillo Paredes — Profesional B | Rehabilitación + enfermería, aprobado (reemplazo) |
| Lic. Carla Núñez Vega — Profesional C | Pendiente de verificación (no elegible) |
| Dr. Martín Salazar León | Médico tratante: confirma planes |
| Tec. Diego Ramos Chávez | Laboratorio, pendiente (falta un documento) |
| Valeria Ríos | Coordinadora |

La solicitud de terapia física sembrada no tiene prestadores disponibles ese día (HU10-E2). Una persona de 17 años o un distrito
fuera de cobertura sirven para HU02-E2. **“Reiniciar datos demo”** (menú lateral) restablece todo.

## Ejecución local

Requisitos: .NET SDK 10, Node 24+.

```bash
# API (SQLite local, se crea y siembra sola) → http://localhost:5080  ·  docs: /scalar
cd backend/src/VitaDev.Api && dotnet run --urls http://localhost:5080

# Frontend → http://localhost:4200
cd frontend && npm install && npm start
```

Para usar Postgres localmente: `Database__Provider=Postgres` y `ConnectionStrings__Db="Host=...;Database=...;Username=...;Password=..."`.

## Despliegue

1. **Supabase**: crear proyecto (región `us-east-1`). Copiar la cadena **Session pooler** (puerto 5432) en formato Npgsql:
   `Host=aws-0-us-east-1.pooler.supabase.com;Port=5432;Database=postgres;Username=postgres.<ref>;Password=<pwd>;SSL Mode=Require;Trust Server Certificate=true`.
   La API crea el esquema `vitadev`, habilita RLS y siembra los datos al primer arranque.
2. **Render**: *New → Blueprint* con este repositorio (`render.yaml`). Completar `ConnectionStrings__Db` y
   `Cors__Origins` (URL de Vercel; admite `*.vercel.app`).
3. **Vercel**: importar el repositorio con *Root Directory* `frontend` y variable `API_URL=https://<servicio>.onrender.com`.
4. **GitHub**: variable de repositorio `API_URL` para el workflow `keepalive.yml` (reduce el arranque en frío del plan gratuito).

## Guion de demostración (§14.1)

1. **P01** — presentar VitaDev y los perfiles.
2. **Paciente** — *Registrarme como paciente* (P06) → autorizar un familiar (P07).
3. **Dr. Martín Salazar** — *Planes de cuidado* → plan del nuevo paciente → confirmar (P08).
4. **Lucía (Familiar A)** — *Plan* (P09) → *Solicitar atención* (P13).
5. **Valeria (Coordinadora)** — *Solicitudes* (P14) → *Asignar* a Ana Torres (P15).
6. **Ana Torres** — *Mis visitas* → *Aceptar* (P16; la franja pasa a Ocupada en P12) → *Registrar atención* (P18).
7. **Lucía** — *Historial* (P19): la sesión aparece como **Realizada** en plan e historial.
8. **Valeria** — visita VIS-0003 → *Simular ausencia* → *Buscar reemplazo* (P21) → Bruno acepta; o *Reprogramar* (P20).

Abre dos navegadores (p. ej. coordinador y prestador) para ver la sincronización en tiempo real.
