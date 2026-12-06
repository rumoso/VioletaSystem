import { NgModule } from "@angular/core";
import { Routes, RouterModule } from '@angular/router';
import { DashboardComponent } from "./pages/dashboard/dashboard.component";
import { DashboardDirectorComponent } from "./pages/dashboard-director/dashboard-director.component";
import { MainComponent } from './pages/main/main.component';
import { UserListComponent } from "./pages/security/users/user-list/user-list.component";
import { ProductListComponent } from "./pages/catssales/product-list/product-list.component";
import { ProductComponent } from "./pages/catssales/product/product.component";
import { CustomerListComponent } from "./pages/catssales/customer-list/customer-list.component";
import { FxrateComponent } from "./pages/settings/fxrate/fxrate.component";
import { SaleListComponent } from "./pages/sales/sale-list/sale-list.component";
import { InventaryComponent } from "./pages/reports/inventary/inventary.component";
import { CortesCajaComponent } from "./pages/sales/cortes-caja/cortes-caja.component";
import { UtilidadComponent } from "./pages/reports/utilidad/utilidad.component";
import { RoleListComponent } from "./pages/security/roles/role-list/role-list.component";
import { PhysicalInventoryListComponent } from "./pages/reports/physical-inventory-list/physical-inventory-list.component";
import { MetalInventarioComponent } from "./pages/reports/metal-inventario/metal-inventario.component";
import { FaceLogComponent } from "./pages/security/face-log/face-log.component";
import { MenusListComponent } from "./pages/security/menus-list/menus-list.component";
import { NominaConceptosListComponent } from "./pages/personal/nomina-conceptos-list/nomina-conceptos-list.component";
import { ComisionesTrackListComponent } from "./pages/personal/comisiones-track-list/comisiones-track-list.component";
import { NominaListComponent } from "./pages/personal/nomina-list/nomina-list.component";
import { TimecardListComponent } from "./pages/personal/timecard-list/timecard-list.component";
import { ComisionesComponent } from "./pages/operation/comisiones/comisiones.component";
import { EgresosListComponent } from "./pages/sales/egresos-list/egresos-list.component";
import { PagoNominasComponent } from "./pages/sales/pago-nominas/pago-nominas.component";
import { RepcomprasproveedorComponent } from "./pages/reports/repcomprasproveedor/repcomprasproveedor.component";
import { VerificacionEntradasComponent } from "./pages/operation/verificacion-entradas/verificacion-entradas.component";
import { RepMobDineoelectComponent } from "./pages/reports/rep-mob-dineoelect/rep-mob-dineoelect.component";
import { SalesComponent } from "./pages/reports/sales/sales.component";
import { DevoluInventarioComponent } from "./pages/operation/devolu-inventario/devolu-inventario.component";
import { IngresosListComponent } from "./pages/sales/ingresos-list/ingresos-list.component";
import { PagosCanceladosComponent } from "./pages/reports/pagos-cancelados/pagos-cancelados.component";
import { RepPaymentsComponent } from "./pages/reports/rep-payments/rep-payments.component";
import { RepAsistenciaComponent } from "./pages/reports/rep-asistencia/rep-asistencia.component";
import { SucursalListComponent } from "./pages/configuracion/sucursal-list/sucursal-list.component";
import { ConstanteListComponent } from "./pages/configuracion/constante-list/constante-list.component";
import { InfFinancieraComponent } from "./pages/finanzas/inf-financiera/inf-financiera.component";
import { InventaryLogComponent } from "./pages/sales/mdl/inventary-log/inventary-log.component";
import { TallerListComponent } from "./pages/sales/taller-list/taller-list.component";
import { permisosGuard } from "../auth/guards/permisos.guard";

const routes: Routes = [
    {
      path: '',
      component: MainComponent,
      // Permisos de acciones y menú al día en cada pantalla y con F5
      // (regla de Rubén, ver permisos.guard.ts). No quitar.
      canActivateChild: [ permisosGuard ],
      children: [
        {
          path: 'dashboard',
          component: DashboardComponent
        },
        {
          path: 'dashboardDirector',
          component: DashboardDirectorComponent
        },
        {
          path: 'userList',
          component: UserListComponent
        },
        {
          path: 'roleList',
          component: RoleListComponent
        },
        {
          path: 'menusList',
          component: MenusListComponent
        },
        {
          path: 'product',
          component: ProductComponent
        },
        {
          path: 'editProduct/:id',
          component: ProductComponent
        },
        {
          path: 'productList',
          component: ProductListComponent
        },
        {
          path: 'customerList',
          component: CustomerListComponent
        },
        {
          path: 'saleList',
          component: SaleListComponent
        },
        {
          path: 'sucursalList',
          component: SucursalListComponent
        },
        {
          path: 'constanteList',
          component: ConstanteListComponent
        },
        {
          path: 'tiposDeCambio',
          component: FxrateComponent
        },
        {
          path: 'repinventario',
          component: InventaryComponent
        },
        {
          path: 'cortesCaja',
          component: CortesCajaComponent
        },
        {
          path: 'rep_utilidad',
          component: UtilidadComponent
        },
        {
          path: 'inventarioFisicoList',
          component: PhysicalInventoryListComponent
        },
        {
          path: 'inventarioMetal',
          component: MetalInventarioComponent
        },
        {
          path: 'facialLog',
          component: FaceLogComponent
        },
        {
          path: 'comisiones',
          component: ComisionesComponent
        },
        {
          path: 'egresosList',
          component: EgresosListComponent
        },
        {
          path: 'pagoNominas',
          component: PagoNominasComponent
        },
        {
          path: 'rep_compras_proveedor',
          component: RepcomprasproveedorComponent
        },
        {
          path: 'verifi_entradas',
          component: VerificacionEntradasComponent
        },
        {
          path: 'rep_mod_dineroelect',
          component: RepMobDineoelectComponent
        },
        {
          path: 'rep_sales',
          component: SalesComponent
        },
        {
          path: 'devolu_inv',
          component: DevoluInventarioComponent
        },
        {
          path: 'ingresosList',
          component: IngresosListComponent
        },
        {
          path: 'rep_pagoscancelados',
          component: PagosCanceladosComponent
        },
        {
          path: 'rep_pagos',
          component: RepPaymentsComponent
        },
        {
          path: 'rep_asistencia',
          component: RepAsistenciaComponent
        },
        {
          path: 'inffinanciera',
          component: InfFinancieraComponent
        },
        {
          path: 'inventaryLog',
          component: InventaryLogComponent
        },
        {
          path: 'tallerList',
          component: TallerListComponent
        },
{
          path: 'nominaConceptosList',
          component: NominaConceptosListComponent
        },
        {
          path: 'comisionesTrackList',
          component: ComisionesTrackListComponent
        },
        {
          path: 'nominaList',
          component: NominaListComponent
        },
        {
          path: 'timecardList',
          component: TimecardListComponent
        },

      ]
    }
  ]

@NgModule({
    imports: [
        RouterModule.forChild( routes )
    ],
    exports: [
        RouterModule
    ]
})
export class ProtectedRoutingModule {}
