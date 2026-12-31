/* eslint-disable react-refresh/only-export-components */
/**
 * Application Routes
 *
 * Configuración de rutas con React Router.
 * Incluye lazy loading, guards de autenticación y permisos.
 *
 * Ubicación: src/app/router/routes.tsx
 */

import {
  createBrowserRouter,
  Navigate,
} from "react-router-dom";
import { Suspense, type ReactNode } from "react";
import { lazyWithRetry } from "@shared/lib/lazyWithRetry";
import { RootScrollLayout } from "./RootScrollLayout";

// ============================================
// Error Boundary
// ============================================
import { RouteErrorBoundary } from "@/pages/errors/components/ErrorBoundary";

// ============================================
// Guards
// ============================================
import {
  PrivateRoute,
  ModuleRoute,
  EntitlementRoute,
  AnyModuleRoute,
  PermissionRoute,
  RoleRoute,
  DenyRolesRoute,
  AdminRoute,
  PlatformRoute,
} from "./guards";
import { GpsAddonPresentationPage } from "@features/monitoring/presentation/pages/GpsAddonPresentationPage";
import { GpsAddonUnavailablePage } from "@features/monitoring/presentation/pages/GpsAddonUnavailablePage";

// ============================================
// Layouts
// ============================================
import { AppLayout } from "@widgets/layout";
import { SettingsRoutes } from "@features/settings";
import {
  CollectionRegisterPermissionRoute,
  StaffFinanceRoute,
} from "@features/finance";
import { ROLES } from "@shared/constants/roles";
import { AuthLayout, FindCompanyPage, ForgotPasswordPage, LoginPage } from "@/pages/auth/accessPages";

// ============================================
// Loading Fallback
// ============================================
function PageLoader() {
  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Cargando...</p>
      </div>
    </div>
  );
}

// ============================================
// Helper para Suspense
// ============================================
function withSuspense(
  Component: React.ComponentType | React.LazyExoticComponent<React.ComponentType>,
): ReactNode {
  return (
    <Suspense fallback={<PageLoader />}>
      <Component />
    </Suspense>
  );
}

// ============================================
// Lazy Loading de Páginas
// ============================================

// Root & Landing
const RootRedirect = lazyWithRetry(() => import("@/pages/root"));
const LandingPage = lazyWithRetry(() => import("@/pages/landing"));
const TermsPage = lazyWithRetry(() => import("@/pages/legal/TermsPage"));
const PrivacyPage = lazyWithRetry(() => import("@/pages/legal/PrivacyPage"));

// Auth
const ResetPasswordPage = lazyWithRetry(() => import("@/pages/auth/reset-password"));
const VerifyEmailPage = lazyWithRetry(() => import("@/pages/auth/verify-email"));
const VerifyEmailChangePage = lazyWithRetry(
  () => import("@/pages/auth/verify-email-change"),
);
const RegisterPage = lazyWithRetry(() => import("@/pages/auth/register"));
const AcceptInvitationPage = lazyWithRetry(() =>
  import("@features/invitations").then((m) => ({
    default: m.AcceptInvitationPage,
  })),
);
const ActivateTenantPage = lazyWithRetry(() =>
  import("@features/tenant-activations").then((m) => ({
    default: m.ActivateTenantPage,
  })),
);

const BillingSubscriptionPage = lazyWithRetry(() =>
  import("@features/billing").then((m) => ({
    default: m.BillingSubscriptionPage,
  })),
);

// Dashboard
const DashboardPage = lazyWithRetry(
  () => import("@features/dashboard/presentation/DashboardPage"),
);

// Trips
const TripCanvasPage = lazyWithRetry(() =>
  import("@features/trips/presentation/pages/create/TripCanvasPage").then(
    (m) => ({
      default: m.TripCanvasPage,
    }),
  ),
);
const FinishTripRedirect = lazyWithRetry(() =>
  import("@features/trips/presentation/pages/FinishTripRedirect").then((m) => ({
    default: m.FinishTripRedirect,
  })),
);
const TripDetailPage = lazyWithRetry(() =>
  import("@features/trips/presentation/pages/TripDetailPage").then((m) => ({
    default: m.TripDetailPage,
  })),
);
const TripEditRedirect = lazyWithRetry(() =>
  import("@features/trips/presentation/pages/TripEditRedirect").then((m) => ({
    default: m.TripEditRedirect,
  })),
);
const TripsListPage = lazyWithRetry(() =>
  import("@features/trips/presentation/pages/TripsListPage").then((m) => ({
    default: m.TripsListPage,
  })),
);
// NOTE: /trips/:id/edit redirects to detail (ADR-0078). TripFormPage remains in repo.
// const TripEditPage = lazyWithRetry(() => import("@/pages/trips/edit"));

// Vehicles
const VehicleListPage = lazyWithRetry(() =>
  import("@features/vehicles/presentation/pages/VehicleListPage").then((m) => ({
    default: m.VehicleListPage,
  })),
);
const VehicleDetailPage = lazyWithRetry(() =>
  import("@features/vehicles/presentation/pages/VehicleDetailPage").then(
    (m) => ({
      default: m.VehicleDetailPage,
    }),
  ),
);
const CreateVehiclePage = lazyWithRetry(() =>
  import("@features/vehicles/presentation/pages/CreateVehiclePage").then(
    (m) => ({
      default: m.CreateVehiclePage,
    }),
  ),
);
const EditVehiclePage = lazyWithRetry(() =>
  import("@features/vehicles/presentation/pages/EditVehiclePage").then((m) => ({
    default: m.EditVehiclePage,
  })),
);

// Fleet documents (Ola 1 F2 — tablero docs por vencer)
const FleetDocumentsListPage = lazyWithRetry(() =>
  import(
    "@features/fleet-documents/presentation/pages/FleetDocumentsListPage"
  ).then((m) => ({
    default: m.FleetDocumentsListPage,
  })),
);

// GPS monitoreo — mapa de flota + historial + alertas (add-on gps_tracking)
const FleetMapPage = lazyWithRetry(() =>
  import("@features/monitoring/presentation/pages/FleetMapPage").then((m) => ({
    default: m.FleetMapPage,
  })),
);
const FleetHistoryPage = lazyWithRetry(() =>
  import("@features/monitoring/presentation/pages/FleetHistoryPage").then(
    (m) => ({
      default: m.FleetHistoryPage,
    }),
  ),
);
const AlertsListPage = lazyWithRetry(() =>
  import("@features/monitoring/presentation/pages/AlertsListPage").then(
    (m) => ({
      default: m.AlertsListPage,
    }),
  ),
);
const GeofencesPage = lazyWithRetry(() =>
  import("@features/monitoring/presentation/pages/GeofencesPage").then((m) => ({
    default: m.GeofencesPage,
  })),
);
const GeofenceVisitsPage = lazyWithRetry(() =>
  import("@features/monitoring/presentation/pages/GeofenceVisitsPage").then(
    (m) => ({
      default: m.GeofenceVisitsPage,
    }),
  ),
);
const AlertSettingsPage = lazyWithRetry(() =>
  import("@features/monitoring/presentation/pages/AlertSettingsPage").then(
    (m) => ({
      default: m.AlertSettingsPage,
    }),
  ),
);

// Trailers (ADR-0077)
const TrailerListPage = lazyWithRetry(() =>
  import("@features/trailers").then((m) => ({
    default: m.TrailerListPage,
  })),
);
const TrailerDetailPage = lazyWithRetry(() =>
  import("@features/trailers").then((m) => ({
    default: m.TrailerDetailPage,
  })),
);
const CreateTrailerPage = lazyWithRetry(() =>
  import("@features/trailers").then((m) => ({
    default: m.CreateTrailerPage,
  })),
);
const EditTrailerPage = lazyWithRetry(() =>
  import("@features/trailers").then((m) => ({
    default: m.EditTrailerPage,
  })),
);

// Drivers
const DriversListPage = lazyWithRetry(() =>
  import("@features/drivers").then((m) => ({
    default: m.DriversListPage,
  })),
);
const DriverDetailPage = lazyWithRetry(() =>
  import("@features/drivers/presentation").then((m) => ({
    default: m.DriverDetailPage,
  })),
);
const DriverCreatePage = lazyWithRetry(() =>
  import("@features/drivers/presentation").then((m) => ({
    default: m.DriverCreatePage,
  })),
);
const DriverEditPage = lazyWithRetry(() =>
  import("@features/drivers/presentation").then((m) => ({
    default: m.DriverEditPage,
  })),
);

// Employees
const EmployeesListPage = lazyWithRetry(() =>
  import("@features/employees").then((m) => ({
    default: m.EmployeesListPage,
  })),
);
const EmployeeDetailPage = lazyWithRetry(() =>
  import("@features/employees").then((m) => ({
    default: m.EmployeeDetailPage,
  })),
);
const EmployeeFormPage = lazyWithRetry(() =>
  import("@features/employees").then((m) => ({
    default: m.EmployeeFormPage,
  })),
);
const EmployeeEditPage = lazyWithRetry(() =>
  import("@features/employees").then((m) => ({
    default: m.EmployeeEditPage,
  })),
);

// Clients
const ClientsListPage = lazyWithRetry(() =>
  import("@features/clients").then((m) => ({
    default: m.ClientsListPage,
  })),
);
const ClientDetailPage = lazyWithRetry(() =>
  import("@features/clients").then((m) => ({ default: m.ClientDetailPage })),
);
const ClientCreatePage = lazyWithRetry(() =>
  import("@features/clients").then((m) => ({ default: m.ClientCreatePage })),
);
const ClientEditPage = lazyWithRetry(() =>
  import("@features/clients").then((m) => ({ default: m.ClientEditPage })),
);

// Branches
const BranchesListPage = lazyWithRetry(() =>
  import("@features/branches").then((m) => ({ default: m.BranchesListPage })),
);
const BranchDetailPage = lazyWithRetry(() =>
  import("@features/branches").then((m) => ({ default: m.BranchDetailPage })),
);
const BranchCreatePage = lazyWithRetry(() =>
  import("@features/branches").then((m) => ({ default: m.BranchCreatePage })),
);
const BranchEditPage = lazyWithRetry(() =>
  import("@features/branches").then((m) => ({ default: m.BranchEditPage })),
);

// Maintenance
// const MaintenanceListPage = lazyWithRetry(() => import("@/pages/maintenance"));
// const MaintenanceCreatePage = lazyWithRetry(() => import("@/pages/maintenance/create"));

// Fuel
// const FuelListPage = lazyWithRetry(() => import("@/pages/fuel"));
// const FuelCreatePage = lazyWithRetry(() => import("@/pages/fuel/create"));

// Finance / Invoices
const FinanceIndexRoute = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.FinanceIndexRoute })),
);
const FinanceInvoicesPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.FinanceInvoicesPage })),
);
const FinanceInvoiceablePage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.FinanceInvoiceablePage })),
);
const FinanceCobrosPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.FinanceCobrosPage })),
);
const FinanceEfectivoPorCobrarPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.FinanceEfectivoPorCobrarPage,
  })),
);
const OperationalReceiptBatchCreatePage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.OperationalReceiptBatchCreatePage,
  })),
);
const RegisterCollectionPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.RegisterCollectionPage,
  })),
);
const FinanceApprovalsPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.FinanceApprovalsPage })),
);
const FinanceDispatchPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.FinanceDispatchPage })),
);
const FinanceDispatchPeriodPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.FinanceDispatchPeriodPage,
  })),
);
const FinanceAnalysisPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.FinanceAnalysisPage })),
);
const InvoiceDetailPage = lazyWithRetry(() =>
  import("@features/invoicing").then((m) => ({ default: m.InvoiceDetailPage })),
);
const CreateInvoicePage = lazyWithRetry(() =>
  import("@features/invoicing").then((m) => ({ default: m.CreateInvoicePage })),
);
const FinanceSendInvoicesLegacyRedirect = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.FinanceSendInvoicesLegacyRedirect,
  })),
);
const FinanceDispatchRunsLegacyRedirect = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.FinanceDispatchRunsLegacyRedirect,
  })),
);
const FinanceDispatchRunDetailLegacyRedirect = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.FinanceDispatchRunDetailLegacyRedirect,
  })),
);
const FinanceCobrosLegacyRedirect = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.FinanceCobrosLegacyRedirect,
  })),
);
const FinanceEfectivoPorCobrarLegacyRedirect = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({
    default: m.FinanceEfectivoPorCobrarLegacyRedirect,
  })),
);
const DispatchRunDetailPage = lazyWithRetry(() =>
  import("@features/finance").then((m) => ({ default: m.DispatchRunDetailPage })),
);

// Settlements / Pagos a operadores (canónico /finance/operator-payments — TEC-B F2: siempre workbench)
const OperatorPaymentsEntryPage = lazyWithRetry(
  () => import("@features/settlements/presentation/pages/OperatorPaymentsEntryPage"),
);
const SettlementsAdvancesPage = lazyWithRetry(() =>
  import("@features/settlements").then((m) => ({
    default: m.SettlementsAdvancesPage,
  })),
);
const ExternalTripPaymentsPage = lazyWithRetry(() =>
  import("@features/settlements").then((m) => ({
    default: m.ExternalTripPaymentsPage,
  })),
);
const OperatorPaymentsOperatorsPage = lazyWithRetry(() =>
  import("@features/settlements").then((m) => ({
    default: m.OperatorPaymentsOperatorsPage,
  })),
);
const SettlementCreatePage = lazyWithRetry(() =>
  import("@features/settlements").then((m) => ({ default: m.SettlementCreateEntryPage })),
);
const PayRunPage = lazyWithRetry(
  () => import("@features/settlements/presentation/pages/PayRunPage"),
);
const SettlementDetailPage = lazyWithRetry(() =>
  import("@features/settlements").then((m) => ({ default: m.SettlementDetailPage })),
);

const OperatorPaymentsTariffsPage = lazyWithRetry(() =>
  import("@features/compensation").then((m) => ({
    default: m.OperatorPaymentsTariffsPage,
  })),
);
const CompensationSchemeBuilderPage = lazyWithRetry(() =>
  import("@features/compensation").then((m) => ({
    default: m.CompensationSchemeBuilderPage,
  })),
);
const CompensationTemplateDetailRedirect = lazyWithRetry(() =>
  import("@features/compensation").then((m) => ({
    default: m.CompensationTemplateDetailRedirect,
  })),
);
const AgreementsLegacyRedirect = lazyWithRetry(() =>
  import("@features/compensation").then((m) => ({
    default: m.AgreementsLegacyRedirect,
  })),
);
const CompensationLegacyRedirect = lazyWithRetry(() =>
  import("@features/compensation/presentation/routes/CompensationLegacyRedirect").then(
    (m) => ({ default: m.CompensationLegacyRedirect }),
  ),
);
const SettlementsLegacyRedirect = lazyWithRetry(() =>
  import("@features/settlements/presentation/routes/SettlementsLegacyRedirect").then(
    (m) => ({ default: m.SettlementsLegacyRedirect }),
  ),
);
const FinanceSettlementsLegacyRedirect = lazyWithRetry(() =>
  import("@features/settlements/presentation/routes/FinanceSettlementsLegacyRedirect").then(
    (m) => ({ default: m.FinanceSettlementsLegacyRedirect }),
  ),
);

// Reports
const ReportsPage = lazyWithRetry(() =>
  import("@features/reports").then((m) => ({ default: m.ReportsPage })),
);

// Users (Admin)
const UsersListPage = lazyWithRetry(() =>
  import("@features/users").then((m) => ({ default: m.UsersListPage })),
);
const UserDetailPage = lazyWithRetry(() =>
  import("@features/users").then((m) => ({ default: m.UserDetailPage })),
);
const UserManagementActivityPage = lazyWithRetry(() =>
  import("@features/users").then((m) => ({
    default: m.UserManagementActivityPage,
  })),
);
const UserCreatePage = lazyWithRetry(() =>
  import("@features/users").then((m) => ({ default: m.UserCreatePage })),
);
const UserEditPage = lazyWithRetry(() =>
  import("@features/users").then((m) => ({ default: m.UserEditPage })),
);

// Settings (Admin)
// const SettingsPage = lazyWithRetry(() => import("@/pages/settings"));

// Mi cuenta (autoservicio — todos los autenticados)
const AccountShell = lazyWithRetry(() =>
  import("@/pages/account").then((m) => ({ default: m.AccountShell })),
);
const AccountProfilePage = lazyWithRetry(() =>
  import("@/pages/account").then((m) => ({ default: m.AccountProfilePage })),
);
const AccountSecurityPage = lazyWithRetry(() =>
  import("@/pages/account").then((m) => ({ default: m.AccountSecurityPage })),
);

const NotificationsInboxPage = lazyWithRetry(() =>
  import("@features/notifications").then((m) => ({
    default: m.NotificationsInboxPage,
  })),
);

// Design System (gated a admin)
const DesignSystemPage = lazyWithRetry(() => import("@/pages/design-system"));

// Onboarding guiado (post-invite / primera sesión heurística)
const OnboardingPage = lazyWithRetry(() => import("@/pages/onboarding/OnboardingPage"));

// Help Center (ADR-0100)
const HelpIndexPage = lazyWithRetry(() =>
  import("@features/help-center").then((m) => ({ default: m.HelpIndexPage })),
);
const HelpArticlePage = lazyWithRetry(() =>
  import("@features/help-center").then((m) => ({ default: m.HelpArticlePage })),
);
const HelpTicketsPage = lazyWithRetry(() =>
  import("@features/help-center").then((m) => ({ default: m.HelpTicketsPage })),
);
const HelpTicketDetailPage = lazyWithRetry(() =>
  import("@features/help-center").then((m) => ({
    default: m.HelpTicketDetailPage,
  })),
);

const PlatformLoginPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformLoginPage").then(
    (m) => ({ default: m.PlatformLoginPage }),
  ),
);
const PlatformShell = lazyWithRetry(() =>
  import("@features/platform/presentation/layout/PlatformShell").then((m) => ({
    default: m.PlatformShell,
  })),
);
const PlatformNotFoundPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformNotFoundPage").then(
    (m) => ({ default: m.PlatformNotFoundPage }),
  ),
);
const PlatformDashboardPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformDashboardPage").then(
    (m) => ({ default: m.PlatformDashboardPage }),
  ),
);
const PlatformTenantsListPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformTenantsListPage").then(
    (m) => ({ default: m.PlatformTenantsListPage }),
  ),
);
const PlatformTenantCreatePage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformTenantCreatePage").then(
    (m) => ({ default: m.PlatformTenantCreatePage }),
  ),
);
const PlatformTenantDetailPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformTenantDetailPage").then(
    (m) => ({ default: m.PlatformTenantDetailPage }),
  ),
);
const PlatformAccountDetailPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformAccountDetailPage").then(
    (m) => ({ default: m.PlatformAccountDetailPage }),
  ),
);
const PlatformChargeDetailPage = lazyWithRetry(() =>
  import("@features/platform/presentation/ops/PlatformChargeDetailPage").then((m) => ({
    default: m.PlatformChargeDetailPage,
  })),
);
const PlatformEmitterPage = lazyWithRetry(() =>
  import("@features/platform/presentation/ops/PlatformEmitterPage").then((m) => ({
    default: m.PlatformEmitterPage,
  })),
);
const PlatformGlobalCatalogsPage = lazyWithRetry(() =>
  import(
    "@features/platform/presentation/pages/PlatformGlobalCatalogsPage"
  ).then((m) => ({ default: m.PlatformGlobalCatalogsPage })),
);
const PlatformAuditLogPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformAuditLogPage").then(
    (m) => ({ default: m.PlatformAuditLogPage }),
  ),
);
const PlatformArLedgerPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformArLedgerPage").then(
    (m) => ({ default: m.PlatformArLedgerPage }),
  ),
);
const PlatformSecurityPage = lazyWithRetry(() =>
  import("@features/platform/presentation/pages/PlatformSecurityPage").then(
    (m) => ({ default: m.PlatformSecurityPage }),
  ),
);
const PlatformUsagePage = lazyWithRetry(() =>
  import("@features/platform/presentation/ops/PlatformUsagePage").then(
    (m) => ({ default: m.PlatformUsagePage }),
  ),
);
const PlatformCommercialCatalogPage = lazyWithRetry(() =>
  import(
    "@features/platform/presentation/ops/PlatformCommercialCatalogPage"
  ).then((m) => ({ default: m.PlatformCommercialCatalogPage })),
);
const PlatformOpsDesignSystemPage = lazyWithRetry(() =>
  import("@features/platform/presentation/ops/design-system"),
);

// Errors
const NotFoundPage = lazyWithRetry(() => import("@/pages/errors/not-found"));
const ForbiddenPage = lazyWithRetry(() => import("@/pages/errors/forbidden"));
const ServerErrorPage = lazyWithRetry(() => import("@/pages/errors/server-error"));
const MaintenancePage = lazyWithRetry(() => import("@/pages/errors/maintenance"));

/** Routes backed by gitignored `src/pages/dev/` — only registered in Vite dev */
const devOnlyAppChildRoutes = import.meta.env.DEV
  ? ([
      {
        path: "/dev/address-input",
        element: withSuspense(lazyWithRetry(() => import("@/pages/dev/address-input"))),
      },
    ] as const)
  : [];

// ============================================
// Router Configuration
// ============================================

export const router = createBrowserRouter([
  {
    element: <RootScrollLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
  // ==========================================
  // Ruta Raíz - Redirect dinámico
  // ==========================================
  {
    path: "/",
    element: withSuspense(RootRedirect),
    errorElement: <RouteErrorBoundary />,
  },

  // ==========================================
  // Landing Page (Pública)
  // ==========================================
  {
    path: "/welcome",
    element: withSuspense(LandingPage),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/terms",
    element: withSuspense(TermsPage),
    errorElement: <RouteErrorBoundary />,
  },
  {
    path: "/privacy",
    element: withSuspense(PrivacyPage),
    errorElement: <RouteErrorBoundary />,
  },

  // ==========================================
  // Rutas Públicas (Auth)
  // ==========================================
  {
    element: withSuspense(AuthLayout),
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: "/login",
        element: withSuspense(LoginPage),
      },
      {
        path: "/login/find-company",
        element: withSuspense(FindCompanyPage),
      },
      {
        path: "/forgot-password",
        element: withSuspense(ForgotPasswordPage),
      },
      {
        path: "/reset-password",
        element: withSuspense(ResetPasswordPage),
      },
      {
        path: "/verify-email",
        element: withSuspense(VerifyEmailPage),
      },
      {
        path: "/verify-email-change",
        element: withSuspense(VerifyEmailChangePage),
      },
      {
        path: "/register",
        element: withSuspense(RegisterPage),
      },
      {
        path: "/accept-invitation",
        element: withSuspense(AcceptInvitationPage),
      },
      {
        path: "/activate-tenant",
        element: withSuspense(ActivateTenantPage),
      },
    ],
  },

  // ==========================================
  // Rutas Privadas (requieren autenticación)
  // ==========================================
  {
    element: <PrivateRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: <AppLayout />,
        errorElement: <RouteErrorBoundary />,
        children: [
          // ========================================
          // Dashboard (todos los autenticados)
          // ========================================
          {
            path: "/dashboard",
            element: withSuspense(DashboardPage),
          },
          ...devOnlyAppChildRoutes,

          // ========================================
          // Mi cuenta (todos los autenticados)
          // ========================================
          {
            path: "/account",
            element: withSuspense(AccountShell),
            children: [
              {
                index: true,
                element: withSuspense(AccountProfilePage),
              },
              {
                path: "security",
                element: withSuspense(AccountSecurityPage),
              },
            ],
          },
          {
            path: "/profile",
            element: <Navigate to="/account" replace />,
          },
          {
            path: "/notifications",
            element: withSuspense(NotificationsInboxPage),
          },
          {
            path: "/onboarding",
            element: withSuspense(OnboardingPage),
          },

          // Centro de Ayuda (ADR-0100) — todos los autenticados
          {
            path: "/ayuda",
            element: withSuspense(HelpIndexPage),
          },
          {
            path: "/ayuda/tickets",
            element: withSuspense(HelpTicketsPage),
          },
          {
            path: "/ayuda/tickets/:id",
            element: withSuspense(HelpTicketDetailPage),
          },
          {
            path: "/ayuda/:id",
            element: withSuspense(HelpArticlePage),
          },

          // SaaS subscription paywall (reachable without settings/billing RBAC)
          {
            path: "/settings/subscription",
            element: withSuspense(BillingSubscriptionPage),
          },

          // ========================================
          // Módulo: Trips (Viajes)
          // ========================================
          {
            element: <ModuleRoute module="trips" />,
            children: [
              {
                path: "/trips/:id",
                element: withSuspense(TripDetailPage),
              },
              {
                path: "/trips/:id/edit",
                element: withSuspense(TripEditRedirect),
              },
              {
                path: "/trips",
                element: withSuspense(TripsListPage),
              },
              // Legacy finish → Seguimiento; read basta (driver no tiene update).
              {
                path: "/trips/:id/finish",
                element: withSuspense(FinishTripRedirect),
              },
            ],
          },
          // Trips - Create (requiere permiso)
          {
            element: <PermissionRoute module="trips" action="create" />,
            children: [
              {
                path: "/trips/new",
                element: withSuspense(TripCanvasPage),
              },
            ],
          },

          // ========================================
          // Módulo: Monitoreo GPS (mapa de flota)
          // ModuleRoute (RBAC) → EntitlementRoute (contrato DC4/DC7)
          // ========================================
          {
            element: <ModuleRoute module="gps_tracking" />,
            children: [
              {
                element: (
                  <EntitlementRoute
                    code="gps_tracking"
                    notContracted={<GpsAddonPresentationPage />}
                    unavailable={<GpsAddonUnavailablePage />}
                  />
                ),
                children: [
                  {
                    path: "/monitoring/fleet",
                    // Full-bleed under AppLayout chrome (LayoutShell reads handle.flush)
                    handle: { flush: true },
                    element: withSuspense(FleetMapPage),
                  },
                  {
                    path: "/monitoring/fleet/history/:vehicleId",
                    handle: { flush: true },
                    element: withSuspense(FleetHistoryPage),
                  },
                  {
                    path: "/monitoring/alerts",
                    element: withSuspense(AlertsListPage),
                  },
                  {
                    // Página propia: no carga el mapa de Geocercas.
                    path: "/monitoring/geofences/visits",
                    element: withSuspense(GeofenceVisitsPage),
                  },
                  {
                    // Una sola página para lista, ficha y formulario: no se recarga el mapa.
                    path: "/monitoring/geofences",
                    handle: { flush: true },
                    element: withSuspense(GeofencesPage),
                    children: [
                      { index: true },
                      {
                        element: (
                          <PermissionRoute
                            module="gps_tracking"
                            action="execute"
                            redirectTo="/monitoring/geofences"
                          />
                        ),
                        children: [
                          { path: "new" },
                          { path: ":geofenceId/edit" },
                        ],
                      },
                      { path: ":geofenceId" },
                    ],
                  },
                  {
                    element: (
                      <PermissionRoute
                        module="gps_tracking"
                        action="admin"
                        redirectTo="/monitoring/alerts"
                      />
                    ),
                    children: [
                      {
                        path: "/monitoring/settings",
                        element: withSuspense(AlertSettingsPage),
                      },
                    ],
                  },
                ],
              },
            ],
          },

          // ========================================
          // Módulo: Vehicles (Vehículos)
          // Ola 9: driver denegado en web (permisos API/mobile intactos)
          // ========================================
          {
            element: <DenyRolesRoute roles={[ROLES.DRIVER]} />,
            children: [
              {
                element: <ModuleRoute module="vehicles" />,
                children: [
                  {
                    path: "/vehicles",
                    element: withSuspense(VehicleListPage),
                  },
                  {
                    path: "/vehicles/:id",
                    element: withSuspense(VehicleDetailPage),
                  },
                ],
              },
              {
                element: <PermissionRoute module="vehicles" action="create" />,
                children: [
                  {
                    path: "/vehicles/new",
                    element: withSuspense(CreateVehiclePage),
                  },
                ],
              },
              {
                element: <PermissionRoute module="vehicles" action="update" />,
                children: [
                  {
                    path: "/vehicles/:id/edit",
                    element: withSuspense(EditVehiclePage),
                  },
                ],
              },
            ],
          },

          // ========================================
          // Módulo: Trailers (Remolques) — ADR-0077
          // Ola 9: driver denegado en web (permisos API/mobile intactos)
          // ========================================
          {
            element: <DenyRolesRoute roles={[ROLES.DRIVER]} />,
            children: [
              {
                element: <ModuleRoute module="trailers" />,
                children: [
                  {
                    path: "/trailers",
                    element: withSuspense(TrailerListPage),
                  },
                  {
                    path: "/trailers/:id",
                    element: withSuspense(TrailerDetailPage), // redirect → /trailers
                  },
                ],
              },
              {
                element: <PermissionRoute module="trailers" action="create" />,
                children: [
                  {
                    path: "/trailers/new",
                    element: withSuspense(CreateTrailerPage),
                  },
                ],
              },
              {
                element: <PermissionRoute module="trailers" action="update" />,
                children: [
                  {
                    path: "/trailers/:id/edit",
                    element: withSuspense(EditTrailerPage),
                  },
                ],
              },
            ],
          },

          // ========================================
          // Módulo: Fleet documents (Documentos por vencer)
          // RBAC: vehicles.read OR drivers.read (paridad API)
          // Ola 9: driver denegado en web (permisos API/mobile intactos)
          // ========================================
          {
            element: <DenyRolesRoute roles={[ROLES.DRIVER]} />,
            children: [
              {
                element: (
                  <AnyModuleRoute modules={["vehicles", "drivers"]} />
                ),
                children: [
                  {
                    path: "/fleet/documents",
                    element: withSuspense(FleetDocumentsListPage),
                  },
                ],
              },
            ],
          },

          // ========================================
          // Módulo: Drivers (Conductores)
          // ========================================
          {
            element: <ModuleRoute module="drivers" />,
            children: [
              {
                path: "/drivers",
                element: withSuspense(DriversListPage),
              },
              {
                path: "/drivers/:id",
                element: withSuspense(DriverDetailPage),
              },
            ],
          },
          {
            element: <PermissionRoute module="drivers" action="create" />,
            children: [
              {
                path: "/drivers/new",
                element: withSuspense(DriverCreatePage),
              },
            ],
          },
          {
            element: <PermissionRoute module="drivers" action="update" />,
            children: [
              {
                path: "/drivers/:id/edit",
                element: withSuspense(DriverEditPage),
              },
            ],
          },

          // ========================================
          // Módulo: Employees (Empleados)
          // ========================================
          {
            element: <ModuleRoute module="employees" />,
            children: [
              {
                path: "/employees",
                element: withSuspense(EmployeesListPage),
              },
              {
                path: "/employees/:id",
                element: withSuspense(EmployeeDetailPage),
              },
            ],
          },
          {
            element: <PermissionRoute module="employees" action="create" />,
            children: [
              {
                path: "/employees/new",
                element: withSuspense(EmployeeFormPage),
              },
            ],
          },
          {
            element: <PermissionRoute module="employees" action="update" />,
            children: [
              {
                path: "/employees/:id/edit",
                element: withSuspense(EmployeeEditPage),
              },
            ],
          },

          // ========================================
          // Módulo: Clients (Clientes)
          // ========================================
          {
            element: <ModuleRoute module="clients" />,
            children: [
              {
                path: "/clients",
                element: withSuspense(ClientsListPage),
              },
              {
                path: "/clients/:id",
                element: withSuspense(ClientDetailPage),
              },
            ],
          },
          {
            element: <PermissionRoute module="clients" action="create" />,
            children: [
              {
                path: "/clients/new",
                element: withSuspense(ClientCreatePage),
              },
            ],
          },
          {
            element: <PermissionRoute module="clients" action="update" />,
            children: [
              {
                path: "/clients/:id/edit",
                element: withSuspense(ClientEditPage),
              },
            ],
          },
          {
            element: (
              <PermissionRoute module="operational_cash" action="create" />
            ),
            children: [
              {
                path: "/clients/:id/operational-receipt-batches/new",
                element: withSuspense(OperationalReceiptBatchCreatePage),
              },
            ],
          },

          // ========================================
          // Módulo: Branches (Sucursales)
          // ========================================
          {
            element: <ModuleRoute module="branches" />,
            children: [
              {
                path: "/branches",
                element: withSuspense(BranchesListPage),
              },
              {
                path: "/branches/:id",
                element: withSuspense(BranchDetailPage),
              },
            ],
          },
          {
            element: <PermissionRoute module="branches" action="create" />,
            children: [
              {
                path: "/branches/new",
                element: withSuspense(BranchCreatePage),
              },
            ],
          },
          {
            element: <PermissionRoute module="branches" action="update" />,
            children: [
              {
                path: "/branches/:id/edit",
                element: withSuspense(BranchEditPage),
              },
            ],
          },

          // ========================================
          // Módulo: Maintenance (Mantenimiento)
          // ========================================
          {
            element: <ModuleRoute module="maintenance" />,
            children: [
              // {
              //   path: "/maintenance",
              //   element: withSuspense(MaintenanceListPage),
              // },
            ],
          },
          {
            element: <PermissionRoute module="maintenance" action="create" />,
            children: [
              // {
              //   path: "/maintenance/new",
              //   element: withSuspense(MaintenanceCreatePage),
              // },
            ],
          },

          // ========================================
          // Módulo: Fuel (Combustible)
          // ========================================
          {
            element: <ModuleRoute module="fuel" />,
            children: [
              // {
              //   path: "/fuel",
              //   element: withSuspense(FuelListPage),
              // },
            ],
          },
          {
            element: <PermissionRoute module="fuel" action="create" />,
            children: [
              // {
              //   path: "/fuel/new",
              //   element: withSuspense(FuelCreatePage),
              // },
            ],
          },

          // ========================================
          // Módulo: Invoices / Finance (Facturación)
          // ========================================
          {
            element: <ModuleRoute module="invoices" />,
            children: [
              {
                path: "/finance",
                element: withSuspense(FinanceIndexRoute),
              },
              {
                path: "/finance/invoices",
                element: withSuspense(FinanceInvoicesPage),
              },
              {
                path: "/invoices/:id",
                element: withSuspense(InvoiceDetailPage),
              },
            ],
          },
          {
            element: <StaffFinanceRoute />,
            children: [
              {
                element: <PermissionRoute module="invoices" action="create" />,
                children: [
                  {
                    path: "/finance/invoiceable",
                    element: withSuspense(FinanceInvoiceablePage),
                  },
                ],
              },
              {
                element: <PermissionRoute module="finance" action="create" />,
                children: [
                  {
                    path: "/finance/payments",
                    element: withSuspense(FinanceCobrosPage),
                  },
                  {
                    path: "/finance/cobros",
                    element: withSuspense(FinanceCobrosLegacyRedirect),
                  },
                ],
              },
              {
                element: <CollectionRegisterPermissionRoute />,
                children: [
                  {
                    path: "/finance/collections/new",
                    element: withSuspense(RegisterCollectionPage),
                  },
                ],
              },
              {
                element: <ModuleRoute module="finance_approvals" />,
                children: [
                  {
                    path: "/finance/approvals",
                    element: withSuspense(FinanceApprovalsPage),
                  },
                ],
              },
              {
                // Alineado al sidebar: admin / manager / accountant (no dispatcher).
                element: (
                  <RoleRoute
                    roles={[ROLES.ADMIN, ROLES.MANAGER, ROLES.ACCOUNTANT]}
                  />
                ),
                children: [
                  {
                    path: "/finance/dispatch",
                    element: withSuspense(FinanceDispatchPage),
                  },
                  {
                    path: "/finance/dispatch/period",
                    element: withSuspense(FinanceDispatchPeriodPage),
                  },
                  {
                    path: "/finance/dispatch/:id",
                    element: withSuspense(DispatchRunDetailPage),
                  },
                  {
                    path: "/finance/send-invoices",
                    element: withSuspense(FinanceSendInvoicesLegacyRedirect),
                  },
                  {
                    path: "/finance/dispatch-runs",
                    element: withSuspense(FinanceDispatchRunsLegacyRedirect),
                  },
                  {
                    path: "/finance/dispatch-runs/:id",
                    element: withSuspense(FinanceDispatchRunDetailLegacyRedirect),
                  },
                ],
              },
              {
                element: <PermissionRoute module="finance" action="read" />,
                children: [
                  {
                    path: "/finance/operational-cash-pending",
                    element: withSuspense(FinanceEfectivoPorCobrarPage),
                  },
                  {
                    path: "/finance/efectivo-por-cobrar",
                    element: withSuspense(FinanceEfectivoPorCobrarLegacyRedirect),
                  },
                  {
                    path: "/finance/analysis",
                    element: withSuspense(FinanceAnalysisPage),
                  },
                ],
              },
              {
                element: <PermissionRoute module="settlements" action="create" />,
                children: [
                  {
                    path: "/finance/operator-payments/new",
                    element: withSuspense(SettlementCreatePage),
                  },
                ],
              },
              {
                element: <ModuleRoute module="settlements" />,
                children: [
                  {
                    path: "/finance/operator-payments/advances",
                    element: withSuspense(SettlementsAdvancesPage),
                  },
                  {
                    path: "/finance/operator-payments/external-trips",
                    element: withSuspense(ExternalTripPaymentsPage),
                  },
                  {
                    path: "/finance/operator-payments/operators",
                    element: withSuspense(OperatorPaymentsOperatorsPage),
                  },
                  {
                    path: "/finance/operator-payments/tariffs/:id/build",
                    element: withSuspense(CompensationSchemeBuilderPage),
                  },
                  {
                    path: "/finance/operator-payments/tariffs/:id",
                    element: withSuspense(CompensationTemplateDetailRedirect),
                  },
                  {
                    path: "/finance/operator-payments/tariffs",
                    element: withSuspense(OperatorPaymentsTariffsPage),
                  },
                  {
                    path: "/finance/operator-payments",
                    element: withSuspense(OperatorPaymentsEntryPage),
                  },
                  {
                    path: "/finance/operator-payments/runs/:salaryPeriod",
                    element: withSuspense(PayRunPage),
                  },
                  {
                    path: "/finance/operator-payments/:id",
                    element: withSuspense(SettlementDetailPage),
                  },
                  // Asistente de corte retirado (QA-42) → Pagos
                  {
                    path: "/finance/operator-payments/cuts/new",
                    element: withSuspense(FinanceSettlementsLegacyRedirect),
                  },
                  // Legacy /finance/settlements/* → canónico (sin 404)
                  {
                    path: "/finance/settlements/*",
                    element: withSuspense(FinanceSettlementsLegacyRedirect),
                  },
                  {
                    path: "/finance/settlements",
                    element: withSuspense(FinanceSettlementsLegacyRedirect),
                  },
                  // Legacy /finance/compensation/* → Tarifas
                  {
                    path: "/finance/compensation/*",
                    element: withSuspense(CompensationLegacyRedirect),
                  },
                  {
                    path: "/finance/compensation",
                    element: withSuspense(CompensationLegacyRedirect),
                  },
                  {
                    path: "/finance/agreements",
                    element: withSuspense(AgreementsLegacyRedirect),
                  },
                ],
              },
            ],
          },
          {
            element: <PermissionRoute module="invoices" action="create" />,
            children: [
              {
                path: "/invoices/new",
                element: withSuspense(CreateInvoicePage),
              },
            ],
          },
          {
            element: <PermissionRoute module="invoices" action="update" />,
            children: [
              {
                path: "/invoices/:id/edit",
                element: withSuspense(CreateInvoicePage),
              },
            ],
          },

          // ========================================
          // Módulo: Settlements (Liquidaciones — ADR-0085)
          // Legacy /settlements/* → redirect; canónicas bajo StaffFinanceRoute
          // ========================================
          {
            element: <PermissionRoute module="settlements" action="create" />,
            children: [
              {
                path: "/settlements/new",
                element: withSuspense(SettlementsLegacyRedirect),
              },
            ],
          },
          {
            element: <ModuleRoute module="settlements" />,
            children: [
              {
                path: "/settlements",
                element: withSuspense(SettlementsLegacyRedirect),
              },
              {
                path: "/settlements/:id",
                element: withSuspense(SettlementsLegacyRedirect),
              },
            ],
          },


          // ========================================
          // Módulo: Reports (Reportes)
          // ========================================
          {
            element: <ModuleRoute module="reports" />,
            children: [
              {
                path: "/reports",
                element: withSuspense(ReportsPage),
              },
            ],
          },

          // ========================================
          // Módulo: Users (Admin)
          // ========================================
          {
            element: <ModuleRoute module="users" />,
            children: [
              {
                path: "/users",
                element: withSuspense(UsersListPage),
              },
              {
                // Lockstep sidebar `users-activity` (roles: ADMIN only).
                element: <RoleRoute roles={[ROLES.ADMIN]} />,
                children: [
                  {
                    path: "/users/activity",
                    element: withSuspense(UserManagementActivityPage),
                  },
                ],
              },
              {
                path: "/users/:id",
                element: withSuspense(UserDetailPage),
              },
            ],
          },
          {
            element: <PermissionRoute module="users" action="create" />,
            children: [
              {
                path: "/users/new",
                element: withSuspense(UserCreatePage),
              },
            ],
          },
          {
            element: <PermissionRoute module="users" action="update" />,
            children: [
              {
                path: "/users/:id/edit",
                element: withSuspense(UserEditPage),
              },
            ],
          },

          // ========================================
          // Módulo: Settings
          // ========================================
          {
            element: <ModuleRoute module="settings" />,
            children: [
              // {
              //   path: "/settings",
              //   element: withSuspense(SettingsPage),
              // },
              {
                path: "/settings/*",
                element: <SettingsRoutes />,
              },
            ],
          },

          // ========================================
          // Design System — gated a admin
          // Referencia visual viva (tokens, tipografía, componentes).
          // ========================================
          {
            element: <AdminRoute />,
            children: [
              {
                path: "/design-system",
                element: withSuspense(DesignSystemPage),
              },
            ],
          },
        ],
      },
    ],
  },

  // ==========================================
  // Plataforma SaaS (tenant 0) — fuera del AppLayout tenant
  // ==========================================
  {
    path: "/platform/login",
    element: withSuspense(PlatformLoginPage),
    errorElement: <RouteErrorBoundary />,
  },
  {
    element: <PlatformRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        element: withSuspense(PlatformShell),
        children: [
          {
            path: "/platform",
            element: withSuspense(PlatformDashboardPage),
          },
          {
            path: "/platform/tenants",
            element: withSuspense(PlatformTenantsListPage),
          },
          {
            path: "/platform/tenants/new",
            element: withSuspense(PlatformTenantCreatePage),
          },
          {
            path: "/platform/tenants/:id",
            element: withSuspense(PlatformTenantDetailPage),
          },
          {
            path: "/platform/accounts/:accountId",
            element: withSuspense(PlatformAccountDetailPage),
          },
          {
            path: "/platform/accounts/:accountId/subscriptions/:tenantId",
            element: withSuspense(PlatformTenantDetailPage),
          },
          {
            path: "/platform/catalogs",
            element: withSuspense(PlatformGlobalCatalogsPage),
          },
          {
            path: "/platform/plans",
            element: withSuspense(PlatformCommercialCatalogPage),
          },
          {
            path: "/platform/audit",
            element: withSuspense(PlatformAuditLogPage),
          },
          {
            path: "/platform/billing/ar",
            element: withSuspense(PlatformArLedgerPage),
          },
          {
            path: "/platform/billing/ar/:tenantId/:invoiceId",
            element: withSuspense(PlatformChargeDetailPage),
          },
          {
            path: "/platform/billing/emitter",
            element: withSuspense(PlatformEmitterPage),
          },
          {
            path: "/platform/security",
            element: withSuspense(PlatformSecurityPage),
          },
          {
            path: "/platform/usage",
            element: withSuspense(PlatformUsagePage),
          },
          {
            path: "/platform/design-system",
            element: withSuspense(PlatformOpsDesignSystemPage),
          },
          {
            path: "/platform/*",
            element: withSuspense(PlatformNotFoundPage),
          },
        ],
      },
    ],
  },

  // ==========================================
  // Páginas de Error (acceso directo)
  // ==========================================
  {
    path: "/forbidden",
    element: withSuspense(ForbiddenPage),
  },
  {
    path: "/error",
    element: withSuspense(ServerErrorPage),
  },
  {
    path: "/maintenance",
    element: withSuspense(MaintenancePage),
  },

  // ==========================================
  // 404 - Catch all
  // ==========================================
  {
    path: "*",
    element: withSuspense(NotFoundPage),
  },
    ],
  },
]);

