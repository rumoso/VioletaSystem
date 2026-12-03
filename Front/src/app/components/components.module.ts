import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { ConfirmComponent } from './confirm/confirm.component';
import { PaginationComponent } from './pagination/pagination.component';
import { SpinnerComponent } from './spinner/spinner.component';
import { FormsModule } from '@angular/forms';
import { MaterialModule } from '../material/material.module';
import { AlertComponent } from './alert/alert.component';
import { DecimalNumberDirective } from './directives/decimal-number.directive';
import { DecimalNumberNegDirective } from './directives/decimal-number-neg.directive';
import { PieChartComponent } from './pie-chart/pie-chart.component';
import { BarChartComponent } from './bar-chart/bar-chart.component';
import { FiltroActivoComponent } from './filtro-activo/filtro-activo.component';
import { CbxPaginadoDirective } from './directives/cbx-paginado.directive';
import { LimpiarTextoDirective } from './directives/limpiar-texto.directive';
import { SinAutocompletarDirective } from './directives/sin-autocompletar.directive';
import { CampoSecretoDirective } from './directives/campo-secreto.directive';
import { BarrasComponent } from './barras/barras.component';



@NgModule({
  declarations: [
    ConfirmComponent,
    PaginationComponent,
    SpinnerComponent,
    AlertComponent,
    DecimalNumberDirective,
    DecimalNumberNegDirective,
    PieChartComponent,
    BarChartComponent,
    FiltroActivoComponent,
    CbxPaginadoDirective,
    LimpiarTextoDirective,
    SinAutocompletarDirective,
    CampoSecretoDirective,
    BarrasComponent
  ],
  exports:[
    SpinnerComponent,
    PaginationComponent,
    DecimalNumberDirective,
    DecimalNumberNegDirective,
    PieChartComponent,
    BarChartComponent,
    FiltroActivoComponent,
    CbxPaginadoDirective,
    LimpiarTextoDirective,
    SinAutocompletarDirective,
    CampoSecretoDirective,
    BarrasComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    MaterialModule,
    A11yModule
  ]
})
export class ComponentsModule { }
