import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { ProductsService } from 'src/app/protected/services/products.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { Subject, debounceTime } from 'rxjs';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from 'src/app/protected/utils/combo-texto.util';

@Component({
  selector: 'app-seleccionar-producto-modal',
  templateUrl: './seleccionar-producto-modal.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css', './seleccionar-producto-modal.component.css']
})
export class SeleccionarProductoModalComponent implements OnInit {

  productosList: any[] = [];
  // Combo de productos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxProductos = new ComboPaginado(
    ( start, limit ) => this.productsServ.CCbxGetProductsCombo( { iOption: 2, search: this.productDesc, start, limit } )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxProductos(): any[] {
    return this.oCbxProductos.aItems;
  }
  set cbxProductos( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxProductos.fn_limpiar();
    }else{
      this.oCbxProductos.aItems = aValor;
    }
  }
  refaccionActual: any;
  productDesc: string = '';
  selectedProducto: any = null;
  private timeCBXskeyup: Subject<any> = new Subject<any>();

  constructor(
    public dialogRef: MatDialogRef<SeleccionarProductoModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private productsServ: ProductsService,
    private servicesGServ: ServicesGService
  ) {
    this.productosList = data.productosList || [];
    this.refaccionActual = data.refaccionActual || {};
  }

  ngOnInit(): void {
    this.timeCBXskeyup
      .pipe(debounceTime(500))
      .subscribe((value) => {
        if (value.sOption === 'cbxProduct') {
          this.cbxProducts_Search();
        }
      });
  }

  cbxProducts_Search() {
    this.oCbxProductos.fn_buscar( this.productDesc );
  }

  // Lo que necesita el renglón que se convierte (analisis/033).
  get nCantidadNecesaria(): number {
    return Math.round((parseFloat(this.refaccionActual?.cantidad) || 1) * 100) / 100;
  }

  fn_existencia(producto: any): number {
    return Math.round((parseFloat(producto?.catInventary) || 0) * 100) / 100;
  }

  readonly fn_txtProducto = fn_textoCombo('name');

  cbxProducts_SelectedOption(event: MatAutocompleteSelectedEvent) {
    const producto = event.option.value;

    // Sin existencia suficiente para la cantidad del renglón no se escoge.
    if (this.fn_existencia(producto) < this.nCantidadNecesaria) {
      this.servicesGServ.showAlert('W', 'Alerta!', `Solo hay ${ this.fn_existencia(producto) } en existencia de ${ producto.name }; el renglón pide ${ this.nCantidadNecesaria }.`, true);
      this.selectedProducto = null;
      this.productDesc = '';
      return;
    }

    this.selectedProducto = producto;
    this.productDesc = producto.name;
    this.cbxProductos = [];
  }

  comboBoxKeyUp(sOption: string, txt: string, event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      let oCbxKeyUp: any = { sOption, txt: txt };
      this.timeCBXskeyup.next(oCbxKeyUp);
    }
  }

  fn_selectProducto() {
    if (this.selectedProducto && this.selectedProducto.idProduct) {
      this.dialogRef.close(this.selectedProducto);
    }
  }

  fn_cancel() {
    this.dialogRef.close();
  }

}
