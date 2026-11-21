import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { CajasService } from './cajas.service';
import { PrintersService } from './printers.service';

// Caja e impresora del usuario logueado. Se guardan por usuario en la BD
// (no por pantalla) y casi no cambian, así que se eligen en el modal
// "Mi cuenta" y Ventas, Taller y Cortes de caja solo las leen.
//
// Los dos objetos son SIEMPRE los mismos (se modifican en su lugar): las
// pantallas los pasan por referencia a sus modales (nota, taller), y así
// todos ven el cambio sin volver a pedirlos.
//
// Con la caja abierta, la impresora es la de la caja: no se cambia ni se
// quita por separado (misma regla que tenía Ventas).

@Injectable({
  providedIn: 'root'
})
export class CajaImpresoraService {

  readonly selectCajas: any = {
    idSucursal: 0,
    idCaja: 0,
    cajaDesc: '',
    idPrinter: 0
  };

  readonly selectPrinter: any = {
    idSucursal: 0,
    idPrinter: 0,
    printerName: ''
  };

  // Avisa cada vez que se recargan (al abrir/salir de la caja o
  // elegir/quitar la impresora en "Mi cuenta").
  readonly cambio$ = new Subject<void>();

  bCargado: boolean = false;

  constructor(
    private cajasServ: CajasService
    , private printersServ: PrintersService
    , private servicesGServ: ServicesGService
  ) { }

  get bCajaAbierta(): boolean {
    return Number( this.selectCajas.idCaja ) > 0;
  }

  get bConImpresora(): boolean {
    return Number( this.selectPrinter.idPrinter ) > 0;
  }

  // Primero la caja (trae su impresora) y después la impresora: si el
  // usuario tiene una impresora elegida, esa es la que queda.
  async fn_cargar( idUser: number ): Promise<void> {

    await this._fn_cargarCaja( idUser );
    await this._fn_cargarImpresora( idUser );

    this.bCargado = true;
    this.cambio$.next();
  }

  fn_salirCaja( idUser: number ): Promise<boolean> {
    return new Promise<boolean>( ( resolve ) => {
      this.cajasServ.CDeleteSelectCaja({ ...this.selectCajas, idUser })
      .subscribe({
        next: async ( resp: ResponseDB_CRUD ) => {
          this.servicesGServ.showAlertIA( resp );
          if( resp.status === 0 ){
            await this.fn_cargar( idUser );
          }
          resolve( resp.status === 0 );
        },
        error: ( ex ) => {
          this.servicesGServ.showSnakbar( ex.error?.message || 'No se pudo salir de la caja' );
          resolve( false );
        }
      });
    });
  }

  fn_quitarImpresora( idUser: number ): Promise<boolean> {
    return new Promise<boolean>( ( resolve ) => {
      this.printersServ.CDeleteSelectPrinter({ ...this.selectPrinter, idUser })
      .subscribe({
        next: async ( resp: ResponseDB_CRUD ) => {
          this.servicesGServ.showAlertIA( resp );
          if( resp.status === 0 ){
            await this.fn_cargar( idUser );
          }
          resolve( resp.status === 0 );
        },
        error: ( ex ) => {
          this.servicesGServ.showSnakbar( ex.error?.message || 'No se pudo quitar la impresora' );
          resolve( false );
        }
      });
    });
  }

  private _fn_cargarCaja( idUser: number ): Promise<void> {
    return new Promise<void>( ( resolve ) => {
      this.cajasServ.CGetSelectCajaByIdUser( idUser )
      .subscribe({
        next: ( resp: ResponseGet ) => {
          if( resp.status == 0 ){
            this.selectCajas.idSucursal = resp.data.idSucursal;
            this.selectCajas.idCaja = resp.data.idCaja;
            this.selectCajas.cajaDesc = resp.data.name;
            this.selectCajas.idPrinter = resp.data.idPrinter;

            this.selectPrinter.idSucursal = resp.data.idSucursal;
            this.selectPrinter.idPrinter = resp.data.idPrinter;
            this.selectPrinter.printerName = resp.data.printerName;
          } else {
            this.selectCajas.idSucursal = 0;
            this.selectCajas.idCaja = 0;
            this.selectCajas.cajaDesc = '';
            this.selectCajas.idPrinter = 0;
          }
          resolve();
        },
        error: () => resolve()
      });
    });
  }

  private _fn_cargarImpresora( idUser: number ): Promise<void> {
    return new Promise<void>( ( resolve ) => {
      this.printersServ.CGetSelectPrinterByIdUser( idUser )
      .subscribe({
        next: ( resp: ResponseGet ) => {
          if( resp.status == 0 ){
            this.selectPrinter.idSucursal = resp.data.idSucursal;
            this.selectPrinter.idPrinter = resp.data.idPrinter;
            this.selectPrinter.printerName = resp.data.printerName;
          } else if( !this.bCajaAbierta ){
            this.selectPrinter.idSucursal = 0;
            this.selectPrinter.idPrinter = 0;
            this.selectPrinter.printerName = '';
          }
          resolve();
        },
        error: () => resolve()
      });
    });
  }

}
