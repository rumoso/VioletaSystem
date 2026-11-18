import { Component } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';

// Aviso de la primera vez sobre las dos formas de ver el menú
// (analisis/043). Cierra con el modo escogido ('tradicional' |
// 'secciones') al dar Aceptar; cerrarlo de otra forma devuelve vacío.
@Component({
  selector: 'app-aviso-menu-secciones',
  templateUrl: './aviso-menu-secciones.component.html',
  styleUrls: ['./aviso-menu-secciones.component.css']
})
export class AvisoMenuSeccionesComponent {

  ctrlModo: FormControl<string> = new FormControl<string>( 'tradicional', { nonNullable: true } );

  constructor(
    private dialogRef: MatDialogRef<AvisoMenuSeccionesComponent>
  ) { }

  fn_aceptar(): void {
    this.dialogRef.close( this.ctrlModo.value );
  }

  fn_cerrar(): void {
    this.dialogRef.close();
  }

}
