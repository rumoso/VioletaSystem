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

  // Una vez por sesión (analisis/047): si ya se cargó para este usuario y
  // este token (mismo inicio de sesión), no se vuelve a pedir. Mi cuenta,
  // Cortes de caja, salir de la caja y quitar la impresora mandan
  // bForzar = true. Un inicio de sesión nuevo trae otro token y recarga.
  private sLlaveCargada: string = '';
  private pCargando: Promise<void> | null = null;
  private sLlaveCargando: string = '';

  fn_cargar( idUser: number, bForzar: boolean = false ): Promise<void> {

    const sLlave = `${ idUser }|${ localStorage.getItem('token') || '' }`;

    if( !bForzar && this.bCargado && this.sLlaveCargada === sLlave ){
      this.cambio$.next();
      return Promise.resolve();
    }

    // Si ya hay una carga en curso para la misma llave, se espera esa.
    if( !bForzar && this.pCargando && this.sLlaveCargando === sLlave ){
      return this.pCargando;
    }

    this.sLlaveCargando = sLlave;
    const pCarga = this._fn_cargar( idUser, sLlave );
    this.pCargando = pCarga;
    pCarga.finally( () => { if( this.pCargando === pCarga ) this.pCargando = null; } );
    return pCarga;
  }

  // Caja e impresora se piden en paralelo, pero se aplican en orden:
  // primero la caja (trae su impresora) y después la impresora, para que
  // si el usuario tiene una impresora elegida, esa sea la que queda.
  private async _fn_cargar( idUser: number, sLlave: string ): Promise<void> {

    const [ respCaja, respImpresora ] = await Promise.all([
      this._fn_pedir( this.cajasServ.CGetSelectCajaByIdUser( idUser ) ),
      this._fn_pedir( this.printersServ.CGetSelectPrinterByIdUser( idUser ) )
    ]);

    this._fn_aplicarCaja( respCaja );
    this._fn_aplicarImpresora( respImpresora );

    this.bCargado = true;
    this.sLlaveCargada = sLlave;
    this.cambio$.next();
  }

  fn_salirCaja( idUser: number ): Promise<boolean> {
    return new Promise<boolean>( ( resolve ) => {
      this.cajasServ.CDeleteSelectCaja({ ...this.selectCajas, idUser })
      .subscribe({
        next: async ( resp: ResponseDB_CRUD ) => {
          this.servicesGServ.showAlertIA( resp );
          if( resp.status === 0 ){
            await this.fn_cargar( idUser, true );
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
            await this.fn_cargar( idUser, true );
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

  // Respuesta del Back o null si falló (la pantalla sigue sin caja).
  private _fn_pedir( obs: any ): Promise<ResponseGet | null> {
    return new Promise( ( resolve ) => {
      obs.subscribe({
        next: ( resp: ResponseGet ) => resolve( resp ),
        error: () => resolve( null )
      });
    });
  }

  private _fn_aplicarCaja( resp: ResponseGet | null ): void {
    if( !resp ) return;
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
  }

  private _fn_aplicarImpresora( resp: ResponseGet | null ): void {
    if( !resp ) return;
    if( resp.status == 0 ){
      this.selectPrinter.idSucursal = resp.data.idSucursal;
      this.selectPrinter.idPrinter = resp.data.idPrinter;
      this.selectPrinter.printerName = resp.data.printerName;
    } else if( !this.bCajaAbierta ){
      this.selectPrinter.idSucursal = 0;
      this.selectPrinter.idPrinter = 0;
      this.selectPrinter.printerName = '';
    }
  }

}
