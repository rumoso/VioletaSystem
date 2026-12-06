
import { CommonModule } from "@angular/common";
import { NgModule } from "@angular/core";
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { MaterialModule } from "../material/material.module";
import { ProtectedRoutingModule } from './protected-routing.module';
import { MainComponent } from './pages/main/main.component';
import { DashboardComponent } from './pages/dashboard/dashboard.component';

import { ComponentsModule } from '../components/components.module';
import { UserListComponent } from './pages/security/users/user-list/user-list.component';
import { UserComponent } from "./pages/security/users/user/user.component";
import { ProductListComponent } from './pages/catssales/product-list/product-list.component';
import { ProductComponent } from './pages/catssales/product/product.component';
import { CustomerListComponent } from './pages/catssales/customer-list/customer-list.component';
import { CustomerComponent } from './pages/catssales/customer/customer.component';
import { FxrateComponent } from './pages/settings/fxrate/fxrate.component';
import { AddFxRateTypeDialogComponent } from './pages/settings/fxrate/add-fxrate-type-dialog.component';
import { SaleListComponent } from './pages/sales/sale-list/sale-list.component';
import { NsaleComponent } from './pages/sales/mdl/nsale/nsale.component';
import { PaymentsComponent } from './pages/sales/mdl/payments/payments.component';
import { ElectronicMoneyMDLComponent } from './pages/catssales/mdl/electronic-money-mdl/electronic-money-mdl.component';
import { InventaryComponent } from './pages/reports/inventary/inventary.component';
import { SelectCajaComponent } from './pages/sales/mdl/select-caja/select-caja.component';
import { CorteCajaComponent } from './pages/sales/mdl/corte-caja/corte-caja.component';
import { EgresosComponent } from './pages/sales/mdl/egresos/egresos.component';
import { SelectPrintComponent } from './pages/sales/mdl/select-print/select-print.component';
import { ActionsComponent } from './pages/security/users/mdl/actions/actions.component';
import { CortesCajaComponent } from './pages/sales/cortes-caja/cortes-caja.component';
import { RoleComponent } from './pages/security/roles/role/role.component';
import { RoleListComponent } from './pages/security/roles/role-list/role-list.component';
import { ActionAuthorizationComponent } from './pages/security/users/mdl/action-authorization/action-authorization.component';
import { FaceVerificationComponent } from './pages/security/mdl/face-verification/face-verification.component';
import { FaceLogComponent } from './pages/security/face-log/face-log.component';
import { EmpleadoDatosComponent } from './pages/personal/mdl/empleado-datos/empleado-datos.component';
import { EmpleadoBajaComponent } from './pages/personal/mdl/empleado-baja/empleado-baja.component';
import { NominaConceptosListComponent } from './pages/personal/nomina-conceptos-list/nomina-conceptos-list.component';
import { NominaConceptoComponent } from './pages/personal/mdl/nomina-concepto/nomina-concepto.component';
import { ComisionesTrackListComponent } from './pages/personal/comisiones-track-list/comisiones-track-list.component';
import { ComisionManualComponent } from './pages/personal/mdl/comision-manual/comision-manual.component';
import { ComisionesTrackDetalleComponent } from './pages/personal/mdl/comisiones-track-detalle/comisiones-track-detalle.component';
import { NominaListComponent } from './pages/personal/nomina-list/nomina-list.component';
import { DashboardDirectorComponent } from './pages/dashboard-director/dashboard-director.component';
import { PanelAyudaComponent } from './pages/dashboard-director/mdl/panel-ayuda/panel-ayuda.component';
import { NominaGenerarComponent } from './pages/personal/mdl/nomina-generar/nomina-generar.component';
import { NominaReciboComponent } from './pages/personal/mdl/nomina-recibo/nomina-recibo.component';
import { NominaHistorialEmpleadoComponent } from './pages/personal/mdl/nomina-historial-empleado/nomina-historial-empleado.component';
import { CortecajadetailComponent } from './pages/sales/mdl/cortecajadetail/cortecajadetail.component';
import { InventarylogComponent } from './pages/catssales/mdl/inventarylog/inventarylog.component';
import { UtilidadComponent } from './pages/reports/utilidad/utilidad.component';
import { SuppliersComponent } from './pages/catssales/suppliers/suppliers.component';
import { ActionsconfComponent } from './pages/security/mdl/actionsconf/actionsconf.component';
import { PhysicalInventoryComponent } from './pages/reports/physical-inventory/physical-inventory.component';
import { PhysicalInventoryMovimientosComponent } from './pages/reports/physical-inventory/movimientos/physical-inventory-movimientos.component';
import { PhysicalInventoryListComponent } from './pages/reports/physical-inventory-list/physical-inventory-list.component';
import { PhysicalInventoryAuditComponent } from './pages/reports/physical-inventory-audit/physical-inventory-audit.component';
import { MetalInventarioComponent } from './pages/reports/metal-inventario/metal-inventario.component';
import { MetalKardexModalComponent } from './pages/reports/metal-inventario/metal-kardex-modal/metal-kardex-modal.component';
import { ComisionesComponent } from './pages/operation/comisiones/comisiones.component';
import { ComisionComponent } from './pages/operation/comision/comision.component';
import { EgresosListComponent } from './pages/sales/egresos-list/egresos-list.component';
import { PagoNominasComponent } from './pages/sales/pago-nominas/pago-nominas.component';
import { PagoNominaCajaComponent } from './pages/sales/pago-nominas/mdl/pago-nomina-caja/pago-nomina-caja.component';
import { NominaPagoTransferenciaComponent } from './pages/personal/mdl/nomina-pago-transferencia/nomina-pago-transferencia.component';
import { CatComponent } from './pages/catssales/mdl/cat/cat.component';
import { QuestionCancelPaymentComponent } from './pages/sales/mdl/question-cancel-payment/question-cancel-payment.component';
import { GenComisionComponent } from './pages/operation/gen-comision/gen-comision.component';
import { RepcomprasproveedorComponent } from './pages/reports/repcomprasproveedor/repcomprasproveedor.component';
import { VerificacionEntradasComponent } from './pages/operation/verificacion-entradas/verificacion-entradas.component';
import { RepMobDineoelectComponent } from './pages/reports/rep-mob-dineoelect/rep-mob-dineoelect.component';
import { MenupermisosComponent } from './pages/security/mdl/menupermisos/menupermisos.component';
import { EditTallerComponent } from './pages/sales/mdl/edit-taller/edit-taller.component';
import { SalesComponent } from './pages/reports/sales/sales.component';
import { DevoluInventarioComponent } from './pages/operation/devolu-inventario/devolu-inventario.component';
import { IngresosComponent } from './pages/sales/mdl/ingresos/ingresos.component';
import { IngresosListComponent } from './pages/sales/ingresos-list/ingresos-list.component';
import { PagosCanceladosComponent } from './pages/reports/pagos-cancelados/pagos-cancelados.component';
import { QuestionCancelSalePaymentsComponent } from './pages/sales/mdl/question-cancel-sale-payments/question-cancel-sale-payments.component';
import { MotivoCancelacionComponent } from './pages/sales/mdl/motivo-cancelacion/motivo-cancelacion.component';
import { TallerReimprimirComponent } from './pages/sales/mdl/taller-reimprimir/taller-reimprimir.component';
import { ChangepwdsecretwordComponent } from './pages/security/mdl/changepwdsecretword/changepwdsecretword.component';
import { RepPaymentsComponent } from './pages/reports/rep-payments/rep-payments.component';
import { RepAsistenciaComponent } from './pages/reports/rep-asistencia/rep-asistencia.component';
import { InfFinancieraComponent } from './pages/finanzas/inf-financiera/inf-financiera.component';
import { InventaryLogComponent } from './pages/sales/mdl/inventary-log/inventary-log.component';
import { ActionsectionComponent } from './pages/security/mdl/actionsection/actionsection.component';
import { ActionComponent } from './pages/security/mdl/action/action.component';
import { TallerListComponent } from "./pages/sales/taller-list/taller-list.component";
import { TallerComponent } from './pages/sales/mdl/taller/taller.component';
import { MetalClienteImagesComponent } from './pages/sales/mdl/taller/metal-cliente-images.component';
import { TallerHeaderImagesComponent } from './pages/sales/mdl/taller/taller-header-images.component';
import { ServiciosExternosModalComponent } from './pages/sales/mdl/taller/servicios-externos-modal/servicios-externos-modal.component';
import { ServicioExternoFormModalComponent } from './pages/sales/mdl/taller/servicio-externo-form-modal/servicio-externo-form-modal.component';
import { SeleccionarProductoModalComponent } from './pages/sales/mdl/taller/seleccionar-producto-modal.component';
import { TallerFirmaModalComponent } from './pages/sales/mdl/taller/taller-firma-modal.component';
import { TallerFirmaHistorialModalComponent } from './pages/sales/mdl/taller/taller-firma-historial-modal.component';
import { TallerResponsablesDevolucionModalComponent } from './pages/sales/mdl/taller/taller-responsables-devolucion-modal.component';
import { GarantiaComponent } from './pages/sales/mdl/garantia/garantia.component';
import { TimecardChecadorComponent } from './pages/personal/timecard-checador/timecard-checador.component';
import { TimecardListComponent } from './pages/personal/timecard-list/timecard-list.component';
import { TimecardComentarComponent } from './pages/personal/mdl/timecard-comentar/timecard-comentar.component';
import { HorarioSucursalComponent } from './pages/personal/mdl/horario-sucursal/horario-sucursal.component';
import { SucursalListComponent } from './pages/configuracion/sucursal-list/sucursal-list.component';
import { SucursalComponent } from './pages/configuracion/mdl/sucursal/sucursal.component';
import { ConstanteListComponent } from './pages/configuracion/constante-list/constante-list.component';
import { ConstanteComponent } from './pages/configuracion/mdl/constante/constante.component';
import { FaceEvidenciaComponent } from './pages/security/mdl/face-evidencia/face-evidencia.component';
import { TimecardTimelineComponent } from './pages/personal/timecard-timeline/timecard-timeline.component';
import { TimecardSemanaDetalleComponent } from './pages/personal/mdl/timecard-semana-detalle/timecard-semana-detalle.component';
import { FaceIdManagerComponent } from './pages/security/mdl/face-id-manager/face-id-manager.component';
import { FaceIdButtonComponent } from './pages/security/mdl/face-id-button/face-id-button.component';
import { FotoPerfilComponent } from './pages/security/users/mdl/foto-perfil/foto-perfil.component';
import { AvisoMenuSeccionesComponent } from './pages/dashboard/mdl/aviso-menu-secciones/aviso-menu-secciones.component';
import { IconPickerComponent } from '../components/icon-picker/icon-picker.component';
import { MenusListComponent } from './pages/security/menus-list/menus-list.component';
import { SeccionMenuComponent } from './pages/security/menus-list/mdl/seccion-menu/seccion-menu.component';
import { PantallaMenuComponent } from './pages/security/menus-list/mdl/pantalla-menu/pantalla-menu.component';

@NgModule({
    declarations: [
    MainComponent,
    DashboardComponent,
    UserListComponent,
    UserComponent,
    ProductListComponent,
    ProductComponent,
    CustomerListComponent,
    CustomerComponent,
    FxrateComponent,
    SaleListComponent,
    TallerListComponent,
    NsaleComponent,
    PaymentsComponent,
    ElectronicMoneyMDLComponent,
    InventaryComponent,
    SelectCajaComponent,
    CorteCajaComponent,
    EgresosComponent,
    SelectPrintComponent,
    ActionsComponent,
    CortesCajaComponent,
    RoleComponent,
    RoleListComponent,
    ActionAuthorizationComponent,
    FaceVerificationComponent,
    FaceLogComponent,
    EmpleadoDatosComponent,
    EmpleadoBajaComponent,
    NominaConceptosListComponent,
    NominaConceptoComponent,
    ComisionesTrackListComponent,
    ComisionManualComponent,
    ComisionesTrackDetalleComponent,
    NominaListComponent,
    DashboardDirectorComponent,
    PanelAyudaComponent,
    NominaGenerarComponent,
    NominaReciboComponent,
    NominaHistorialEmpleadoComponent,
    CortecajadetailComponent,
    InventarylogComponent,
    UtilidadComponent,
    SuppliersComponent,
    ActionsconfComponent,
    PhysicalInventoryComponent,
    PhysicalInventoryMovimientosComponent,
    PhysicalInventoryListComponent,
    PhysicalInventoryAuditComponent,
    MetalInventarioComponent,
    MetalKardexModalComponent,
    ComisionesComponent,
    ComisionComponent,
    EgresosListComponent,
    PagoNominasComponent,
    PagoNominaCajaComponent,
    NominaPagoTransferenciaComponent,
    CatComponent,
    QuestionCancelPaymentComponent,
    GenComisionComponent,
    RepcomprasproveedorComponent,
    VerificacionEntradasComponent,
    RepMobDineoelectComponent,
    MenupermisosComponent,
    EditTallerComponent,
    SalesComponent,
    DevoluInventarioComponent,
    IngresosComponent,
    IngresosListComponent,
    PagosCanceladosComponent,
    QuestionCancelSalePaymentsComponent,
    MotivoCancelacionComponent,
    TallerReimprimirComponent,
    ChangepwdsecretwordComponent,
    RepPaymentsComponent,
    RepAsistenciaComponent,
    InfFinancieraComponent,
    InventaryLogComponent,
    ActionsectionComponent,
    ActionComponent,
    TallerComponent,
    MetalClienteImagesComponent,
    TallerHeaderImagesComponent,
    ServiciosExternosModalComponent,
    ServicioExternoFormModalComponent,
    SeleccionarProductoModalComponent,
    AddFxRateTypeDialogComponent,
    TallerFirmaModalComponent,
    TallerFirmaHistorialModalComponent,
    TallerResponsablesDevolucionModalComponent,
    GarantiaComponent,
    TimecardChecadorComponent,
    TimecardListComponent,
    TimecardComentarComponent,
    HorarioSucursalComponent,
    SucursalListComponent,
    SucursalComponent,
    ConstanteListComponent,
    ConstanteComponent,
    FaceEvidenciaComponent,
    TimecardTimelineComponent,
    TimecardSemanaDetalleComponent,
    FaceIdManagerComponent,
    FaceIdButtonComponent,
    FotoPerfilComponent,
    AvisoMenuSeccionesComponent,
    IconPickerComponent,
    MenusListComponent,
    SeccionMenuComponent,
    PantallaMenuComponent,
  ],
    imports: [
        CommonModule,
        ReactiveFormsModule,
        FormsModule,
        MaterialModule,
        ProtectedRoutingModule,
        ComponentsModule
    ]
})
export class ProtectedModule {}
