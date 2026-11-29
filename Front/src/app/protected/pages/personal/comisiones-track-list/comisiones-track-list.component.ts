import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Subscription, debounceTime } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ComisionesTrackService } from 'src/app/protected/services/comisiones-track.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { ComisionesTrackDetalleComponent } from '../mdl/comisiones-track-detalle/comisiones-track-detalle.component';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { TIPO_ROL } from 'src/app/protected/utils/puestos.const';
import { UsersService } from 'src/app/protected/services/users.service';
import { RolesService } from 'src/app/protected/services/roles.service';

// Comisiones (analisis/008) — pantalla principal: RESUMEN por empleado
// del total pendiente (sin cobrar) dentro del rango de fechas. El
// tracking detallado (con captura manual y cancelación, ambas bajo
// autorización especial) se abre por empleado en
// ComisionesTrackDetalleComponent.
//
// Filtros: fechas, empleado (combo paginado, analisis/046), puesto
// ACTUAL del empleado y las casillas combinables Pendientes / Pagadas
// (pagada = ya entró a una nómina). Cada renglón se expande en un
// subgrid de solo consulta con sus comisiones, paginado y con los
// mismos filtros; las acciones (captura manual, cancelar) siguen en el
// modal de tracking.

const AVATAR_COLORS = ['#5C6BC0', '#26A69A', '#7E57C2', '#EF5350', '#42A5F5', '#8D6E63', '#EC407A', '#66BB6A'];

@Component({
  selector: 'app-comisiones-track-list',
  templateUrl: './comisiones-track-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', '../estilos/personal-lista.css', './comisiones-track-list.component.css']
})
export class ComisionesTrackListComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'comisionesTrackList' );

  bShowSpinner: boolean = false;
  catlist: any[] = [];

  startDateControl: FormControl = new FormControl('');
  endDateControl: FormControl = new FormControl('');
  idRolControl: FormControl = new FormControl(0);
  bPendientesControl: FormControl = new FormControl(true);
  bPagadasControl: FormControl = new FormControl(true);

  cbxPuestos: any[] = [];

  // Combo de empleado con scroll infinito (regla de combos, analisis/046):
  // los mismos que cobran comisión o destajo.
  empleadoSearchControl: FormControl = new FormControl('');
  empleadoSeleccionado: any = null;
  private _sBusquedaEmpleado: string = '';
  readonly oCbxEmpleados = new ComboPaginado(
    ( start, limit ) => this.usersServ.CCbxGetAllUsersCombo( this._sBusquedaEmpleado, [ TIPO_ROL.VENDEDOR, TIPO_ROL.TECNICO ], start, limit )
  );
  private empleadoSearchSub: Subscription | null = null;

  // Subgrid por empleado: idUser abiertos y su estado (renglones,
  // paginación). Se carga al expandir; al recargar la lista, los que
  // sigan en pantalla se vuelven a pedir con los filtros nuevos.
  aAbiertos = new Set<number>();
  oSubgrid: { [idUser: number]: { bCargando: boolean; aRows: any[]; pagination: Pagination } } = {};

  pagination: Pagination = {
    search: '',
    length: 10,
    pageSize: 10,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  }

  constructor(
    private authServ: AuthService
    , private servicesGServ: ServicesGService
    , private comisionesServ: ComisionesTrackService
    , private pageTitleServ: PageTitleService
    , private usersServ: UsersService
    , private rolesServ: RolesService
    ) { }

  ngOnInit(): void {
    this.authServ.checkSession();
    this.pageTitleServ.set('paid', 'Comisiones', 'Bitácora de comisiones por empleado');
    // Rango default VACÍO: se muestra TODO lo pendiente sin acotar por
    // fechas; el rango es solo un filtro opcional.
    this.fn_getList();
    this.fn_cargarPuestos();

    this.empleadoSearchSub = this.empleadoSearchControl.valueChanges
      .pipe(debounceTime(600))
      .subscribe((valor: any) => {
        if (typeof valor === 'string') {
          const bTenia = !!this.empleadoSeleccionado;
          this.empleadoSeleccionado = null;
          this._sBusquedaEmpleado = valor;
          this.oCbxEmpleados.fn_buscar( valor );
          // Quitó el empleado elegido: la lista vuelve a todos.
          if (bTenia) { this.fn_buscar(); }
        }
      });
  }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
    this.empleadoSearchSub?.unsubscribe();
  }

  private fn_cargarPuestos() {
    this.rolesServ.CGetRolesListWithPage({ search: '', length: 0, pageSize: 200, pageIndex: 0, pageSizeOptions: [] })
      .subscribe({
        next: ( resp: ResponseGet ) => {
          this.cbxPuestos = resp.status === 0 ? ( resp.data.rows || [] ) : [];
        }
      });
  }

  fn_displayEmpleado( empleado: any ): string {
    if (!empleado) { return ''; }
    return empleado.userName ? `${ empleado.userName } — ${ empleado.nombre }` : empleado.nombre;
  }

  fn_empleadoSeleccionado( empleado: any ) {
    this.empleadoSeleccionado = empleado;
    this.fn_buscar();
  }

  private fn_filtros() {
    return {
      startDate: this.startDateControl.value || '',
      endDate: this.endDateControl.value || '',
      idUser: this.empleadoSeleccionado?.id || 0,
      idRol: Number(this.idRolControl.value) || 0,
      bPendientes: !!this.bPendientesControl.value,
      bPagadas: !!this.bPagadasControl.value
    };
  }

  private fn_aEstatus(): string[] {
    const a: string[] = [];
    if (this.bPendientesControl.value) { a.push('PENDIENTE'); }
    if (this.bPagadasControl.value) { a.push('INCLUIDA_EN_NOMINA'); }
    return a;
  }

  fn_avatarColor( nombre: string ): string {
    let hash = 0;
    for (let i = 0; i < (nombre || '').length; i++) {
      hash = (hash * 31 + nombre.charCodeAt(i)) | 0;
    }
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  }

  fn_inicial( nombre: string ): string {
    return (nombre || '?').trim().charAt(0).toUpperCase();
  }

  fn_buscar() {
    this.pagination.pageIndex = 0;
    this.fn_getList();
  }

  fn_limpiar() {
    this.startDateControl.setValue('');
    this.endDateControl.setValue('');
    this.idRolControl.setValue(0);
    this.bPendientesControl.setValue(true);
    this.bPagadasControl.setValue(true);
    this.empleadoSeleccionado = null;
    this.empleadoSearchControl.setValue('', { emitEvent: false });
    this.fn_buscar();
  }

  changePagination(pag: Pagination) {
    this.pagination = pag;
    this.fn_getList();
  }

  fn_getList() {

    this.bShowSpinner = true;
    this.comisionesServ.CGetResumen(this.pagination, this.fn_filtros())
      .subscribe({
        next: (resp: ResponseGet) => {
          this.catlist = resp.data.rows;
          this.pagination.length = resp.data.count;
          this.bShowSpinner = false;

          // Subgrids abiertos: se recargan los que siguen en pantalla.
          const aVisibles = new Set<number>( this.catlist.map( ( r: any ) => Number(r.idUser) ) );
          Array.from( this.aAbiertos ).forEach( ( idUser ) => {
            if (aVisibles.has(idUser)) {
              this.oSubgrid[idUser].pagination.pageIndex = 0;
              this.fn_getSubgrid(idUser);
            } else {
              this.aAbiertos.delete(idUser);
            }
          });
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });
  }

  // ── Subgrid (solo consulta) ──
  fn_toggleSubgrid( item: any ) {
    const idUser = Number(item.idUser);
    if (this.aAbiertos.has(idUser)) {
      this.aAbiertos.delete(idUser);
      return;
    }
    this.aAbiertos.add(idUser);
    this.oSubgrid[idUser] = {
      bCargando: false,
      aRows: [],
      pagination: { search: '', length: 0, pageSize: 10, pageIndex: 0, pageSizeOptions: [10, 25, 50] }
    };
    this.fn_getSubgrid(idUser);
  }

  fn_paginarSubgrid( idUser: number, pag: Pagination ) {
    this.oSubgrid[idUser].pagination = pag;
    this.fn_getSubgrid(idUser);
  }

  private fn_getSubgrid( idUser: number ) {
    const oSub = this.oSubgrid[idUser];
    if (!oSub) { return; }
    oSub.bCargando = true;
    this.comisionesServ.CGetList(oSub.pagination, {
      idUser,
      aEstatus: this.fn_aEstatus(),
      startDate: this.startDateControl.value || '',
      endDate: this.endDateControl.value || ''
    })
      .subscribe({
        next: (resp: ResponseGet) => {
          oSub.aRows = resp.status === 0 ? resp.data.rows : [];
          oSub.pagination.length = resp.status === 0 ? resp.data.count : 0;
          oSub.bCargando = false;
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          oSub.bCargando = false;
        }
      });
  }

  fn_abrirTracking( item: any ) {

    const oRefMdl = this.servicesGServ.showModalWithParams(ComisionesTrackDetalleComponent, {
      idUser: item ? item.idUser : 0,
      nombreEmpleado: item ? item.nombreEmpleado : '',
      startDate: this.startDateControl.value || '',
      endDate: this.endDateControl.value || ''
    }, '950px');
    oRefMdl.afterClosed().subscribe({
      next: () => {
        if( ( oRefMdl.componentInstance as any )?.huboCambios ){ this.fn_getList(); } // solo si guardó (analisis/047)
      }
    });
  }

}
