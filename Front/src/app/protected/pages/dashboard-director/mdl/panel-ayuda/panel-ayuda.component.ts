import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AYUDA_PANEL, AyudaPanel } from '../../panel-ayuda';

// Ayuda de una sección del panel del director (analisis/055): qué es,
// cómo se calcula, un ejemplo y lo que no incluye. Solo lee texto fijo
// (panel-ayuda.ts): no consulta nada al servidor.
//
// Parámetros: sClave (la sección) y bVerCostos (sin ese permiso no se
// muestran los renglones de costo, utilidad ni margen).
@Component({
  selector: 'app-panel-ayuda',
  templateUrl: './panel-ayuda.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css', './panel-ayuda.component.css']
})
export class PanelAyudaComponent {

  readonly oAyuda: AyudaPanel | null;
  readonly bVerCostos: boolean;

  constructor(
    private dialogRef: MatDialogRef<PanelAyudaComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
  ) {
    this.oAyuda = AYUDA_PANEL[ String( ODataP?.sClave || '' ) ] || null;
    this.bVerCostos = !!ODataP?.bVerCostos;
  }

  get aComo(): string[] {
    const o = this.oAyuda;
    if( !o ) return [];
    return this.bVerCostos ? [ ...o.como, ...( o.comoCostos || [] ) ] : o.como;
  }

  get aEjemplo(): string[] {
    const o = this.oAyuda;
    if( !o ) return [];
    return this.bVerCostos ? [ ...o.ejemplo, ...( o.ejemploCostos || [] ) ] : o.ejemplo;
  }

  fn_cerrar(): void {
    this.dialogRef.close();
  }

}
