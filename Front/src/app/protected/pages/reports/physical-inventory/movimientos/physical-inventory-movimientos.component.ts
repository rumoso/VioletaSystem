import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ProductsService } from 'src/app/protected/services/products.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';

// analisis/063: movimientos de un producto desde que se creó el
// inventario físico, para decidir si se empareja la foto.
@Component({
  selector: 'app-physical-inventory-movimientos',
  templateUrl: './physical-inventory-movimientos.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css']
})
export class PhysicalInventoryMovimientosComponent implements OnInit {

  bShowSpinner: boolean = false;
  aMovimientos: any[] = [];

  constructor(
    private dialogRef: MatDialogRef<PhysicalInventoryMovimientosComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any
    , private productsServ: ProductsService
    , private servicesGServ: ServicesGService
  ) { }

  ngOnInit(): void {

    this.bShowSpinner = true;

    this.productsServ.CGetMovimientosPhysicalInventoryDetail( this.ODataP.idPhysicalInventory, this.ODataP.idProduct )
    .subscribe({
      next: (resp: ResponseGet) => {
        this.aMovimientos = resp.status == 0 ? ( resp.data?.rows || [] ) : [];
        if( resp.status != 0 ){
          this.servicesGServ.showAlertIA( resp );
        }
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar( ex.error?.message || 'Problemas con el servicio' );
        this.bShowSpinner = false;
      }
    });

  }

  fn_CerrarMDL(){
    this.dialogRef.close();
  }

}
