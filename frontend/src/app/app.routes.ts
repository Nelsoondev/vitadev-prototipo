import { Routes } from '@angular/router';
import { roleGuard } from './core/auth';
import { Shell } from './layout/shell';

// Pantallas compartidas por más de un rol.
const planView = () => import('./features/plan/plan-view').then((m) => m.PlanViewPage);
const requestService = () => import('./features/scheduling/request-service').then((m) => m.RequestServicePage);
const upcoming = () => import('./features/tracking/upcoming').then((m) => m.UpcomingPage);
const history = () => import('./features/tracking/history').then((m) => m.HistoryPage);
const visitDetail = () => import('./features/tracking/visit-detail').then((m) => m.VisitDetailPage);
const extras = () => import('./features/extras/extras');

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/access/access').then((m) => m.AccessPage), title: 'VitaDev · Acceso' },
  { path: 'registro/paciente', loadComponent: () => import('./features/patient/register-patient').then((m) => m.RegisterPatientPage), title: 'VitaDev · Registro de paciente' },
  { path: 'registro/prestador', loadComponent: () => import('./features/providers/register-provider').then((m) => m.RegisterProviderPage), title: 'VitaDev · Registro de prestador' },
  { path: 'restringido', loadComponent: () => import('./features/access/restricted').then((m) => m.RestrictedPage), title: 'VitaDev · Acceso restringido' },
  {
    path: '',
    component: Shell,
    children: [
      {
        path: 'paciente',
        canActivate: [roleGuard('Patient')],
        children: [
          { path: '', loadComponent: () => import('./features/patient/patient-home').then((m) => m.PatientHomePage), title: 'VitaDev · Mi panel' },
          { path: 'autorizaciones', loadComponent: () => import('./features/patient/authorizations').then((m) => m.AuthorizationsPage), title: 'VitaDev · Familiares autorizados' },
          { path: 'plan', loadComponent: planView, title: 'VitaDev · Mi plan' },
          { path: 'solicitar', loadComponent: requestService, title: 'VitaDev · Solicitar atención' },
          { path: 'visitas', loadComponent: upcoming, title: 'VitaDev · Próximas visitas' },
          { path: 'historial', loadComponent: history, title: 'VitaDev · Historial' },
          { path: 'pagos', loadComponent: () => extras().then((m) => m.PaymentsPage), title: 'VitaDev · Pagos' },
        ],
      },
      {
        path: 'familiar',
        canActivate: [roleGuard('Family')],
        children: [
          { path: '', loadComponent: () => import('./features/family/family-home').then((m) => m.FamilyHomePage), title: 'VitaDev · Panel familiar' },
          { path: 'plan', loadComponent: planView, title: 'VitaDev · Plan de cuidados' },
          { path: 'solicitar', loadComponent: requestService, title: 'VitaDev · Solicitar atención' },
          { path: 'visitas', loadComponent: upcoming, title: 'VitaDev · Próximas visitas' },
          { path: 'historial', loadComponent: history, title: 'VitaDev · Historial' },
          { path: 'servicios', loadComponent: () => extras().then((m) => m.FamilyServicesPage), title: 'VitaDev · Servicios' },
          { path: 'pagos', loadComponent: () => extras().then((m) => m.PaymentsPage), title: 'VitaDev · Pagos' },
        ],
      },
      {
        path: 'prestador',
        canActivate: [roleGuard('Provider')],
        children: [
          { path: '', loadComponent: () => import('./features/providers/provider-home').then((m) => m.ProviderHomePage), title: 'VitaDev · Panel profesional' },
          { path: 'visitas', loadComponent: () => import('./features/scheduling/provider-visits').then((m) => m.ProviderVisitsPage), title: 'VitaDev · Mis visitas' },
          { path: 'visitas/:id', loadComponent: visitDetail, title: 'VitaDev · Visita' },
          { path: 'visitas/:id/atencion', loadComponent: () => import('./features/tracking/care-record').then((m) => m.CareRecordPage), title: 'VitaDev · Registro de atención' },
          { path: 'disponibilidad', loadComponent: () => import('./features/providers/availability').then((m) => m.AvailabilityPage), title: 'VitaDev · Disponibilidad' },
          { path: 'planes', loadComponent: () => import('./features/plan/plan-list').then((m) => m.PlanListPage), title: 'VitaDev · Planes' },
          { path: 'planes/:patientId', loadComponent: () => import('./features/plan/plan-editor').then((m) => m.PlanEditorPage), title: 'VitaDev · Plan de cuidados' },
          { path: 'registro', loadComponent: () => import('./features/providers/my-registration').then((m) => m.MyRegistrationPage), title: 'VitaDev · Mi registro' },
          { path: 'liquidacion', loadComponent: () => extras().then((m) => m.SettlementsPage), title: 'VitaDev · Liquidación' },
        ],
      },
      {
        path: 'coordinador',
        canActivate: [roleGuard('Coordinator')],
        children: [
          { path: '', loadComponent: () => import('./features/coordinator/coordinator-home').then((m) => m.CoordinatorHomePage), title: 'VitaDev · Coordinación' },
          { path: 'prestadores', loadComponent: () => import('./features/coordinator/verification').then((m) => m.VerificationPage), title: 'VitaDev · Verificación' },
          { path: 'solicitudes', loadComponent: () => import('./features/coordinator/requests').then((m) => m.RequestsPage), title: 'VitaDev · Solicitudes' },
          { path: 'solicitudes/:id', loadComponent: () => import('./features/coordinator/assign').then((m) => m.AssignPage), title: 'VitaDev · Asignar prestador' },
          { path: 'visitas', loadComponent: () => import('./features/coordinator/coordinator-visits').then((m) => m.CoordinatorVisitsPage), title: 'VitaDev · Visitas' },
          { path: 'visitas/:id', loadComponent: visitDetail, title: 'VitaDev · Visita' },
          { path: 'visitas/:id/reprogramar', loadComponent: () => import('./features/changes/reschedule').then((m) => m.ReschedulePage), title: 'VitaDev · Reprogramar' },
          { path: 'visitas/:id/reemplazar', loadComponent: () => import('./features/changes/replacement').then((m) => m.ReplacementPage), title: 'VitaDev · Reemplazar' },
          { path: 'incidencias', loadComponent: () => extras().then((m) => m.IncidentsAdminPage), title: 'VitaDev · Incidencias' },
          { path: 'servicios', loadComponent: () => extras().then((m) => m.ServicesAdminPage), title: 'VitaDev · Laboratorio y farmacia' },
          { path: 'liquidaciones', loadComponent: () => extras().then((m) => m.SettlementsPage), title: 'VitaDev · Liquidaciones' },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
