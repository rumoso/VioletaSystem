import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { MetalInventarioService } from 'src/app/protected/services/metal-inventario.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';

// Histórico de movimientos de UN metal de un origen (sucursal o técnico).
// Parámetros: tipoPropietario, idPropietario, origenDesc, idProduct,
// productName, tipoMetal, gramos y gramosFino (saldo al día del sumarizado).
//
// La sucursal solo maneja fino: su histórico trae todos los movimientos de
// ese metal (oro o plata) del kilataje/ley que sean, y lo que cuenta es el
// fino que le entró o le salió. Al técnico se le pide por producto y lo
// que cuenta son los gramos de ese kilataje/ley.
@Component({
  selector: 'app-metal-kardex-modal',
  templateUrl: './metal-kardex-modal.component.html',
  styleUrls: ['./metal-kardex-modal.component.css']
})
export class MetalKardexModalComponent implements OnInit {

  bShowSpinner: boolean = false;

  trackList: any[] = [];
  pagination: Pagination = {
    search: '',
    length: 0,
    pageSize: 10,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  };

  parametersForm: any = {
    startDate: '',
    endDate: ''
  };

  get bSucursal(): boolean {
    return this.ODataP.tipoPropietario === 'SUCURSAL';
  }

  // El movimiento vino o se fue en otro kilataje/ley (la sucursal convirtió)
  fn_esConversion( item: any ): boolean {
    return this.bSucursal && item.idProduct != this.ODataP.idProduct;
  }

  // Etiqueta y color de cada tipo de movimiento del kardex. Los del
  // metal del cliente (analisis/044): entra a la sucursal ya como fino al
  // volverse el folio taller o rápida, y sale al corregir o quitar el
  // renglón. El folio y el metal original van en Folio y Referencia.
  private readonly _oMovimientos: { [ tipo: string ]: { etiqueta: string, clase: string } } = {
    ENTRADA:             { etiqueta: 'Entrada',                  clase: 'bg-success' },
    TRASPASO:            { etiqueta: 'Traspaso',                 clase: 'bg-primary' },
    ASIGNACION:          { etiqueta: 'Asignación',               clase: 'bg-primary' },
    METAL_CLIENTE:       { etiqueta: 'Metal del cliente',        clase: 'bg-info text-dark' },
    REVERSA_CLIENTE:     { etiqueta: 'Sale metal del cliente',   clase: 'bg-secondary' },
    METAL_FINAL:         { etiqueta: 'Entregado en la pieza',    clase: 'bg-danger' },
    REVERSA_METAL_FINAL: { etiqueta: 'Regresa por desbloqueo',   clase: 'bg-warning text-dark' },
    REVERSA_ASIGNACION:  { etiqueta: 'Reversa de asignación',    clase: 'bg-warning text-dark' },
    REVERSA:             { etiqueta: 'Reversa',                  clase: 'bg-warning text-dark' }
  };

  fn_etiquetaMovimiento( tipoMovimiento: string ): string {
    return this._oMovimientos[ tipoMovimiento ]?.etiqueta || tipoMovimiento;
  }

  fn_claseMovimiento( tipoMovimiento: string ): string {
    return this._oMovimientos[ tipoMovimiento ]?.clase || 'bg-secondary';
  }

  constructor(
    private dialogRef: MatDialogRef<MetalKardexModalComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
    , private metalInvServ: MetalInventarioService
    , private servicesGServ: ServicesGService
  ) { }

  ngOnInit(): void {
    this.fn_getTrack();
  }

  fn_buscar() {
    this.pagination.pageIndex = 0;
    this.fn_getTrack();
  }

  fn_limpiarFechas() {
    this.parametersForm = { startDate: '', endDate: '' };
    this.fn_buscar();
  }

  changePagination(pag: Pagination) {
    this.pagination = pag;
    this.fn_getTrack();
  }

  fn_getTrack() {

    const oFiltro: any = {
      tipoPropietario: this.ODataP.tipoPropietario,
      idPropietario: this.ODataP.idPropietario,
      idProduct: this.bSucursal ? 0 : this.ODataP.idProduct,
      tipoMetal: this.bSucursal ? this.ODataP.tipoMetal : '',
      startDate: this.parametersForm.startDate,
      endDate: this.parametersForm.endDate
    };

    this.bShowSpinner = true;
    this.metalInvServ.CGetMetalInventarioTrack(this.pagination, oFiltro)
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.trackList = resp.data.rows || [];
          this.pagination.length = resp.data.count || 0;
        } else {
          this.servicesGServ.showSnakbar(resp.message);
        }
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error?.message || 'Error al cargar los movimientos');
        this.bShowSpinner = false;
      }
    });
  }

  fn_cerrar(): void {
    this.dialogRef.close();
  }

}
