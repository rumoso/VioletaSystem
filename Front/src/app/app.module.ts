import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { MaterialModule } from './material/material.module';
import { HTTP_INTERCEPTORS, HttpClientModule } from '@angular/common/http';
import { SesionVencidaInterceptor } from './http-interceptors/sesion-vencida.interceptor';
import { LimpiarTextosInterceptor } from './http-interceptors/limpiar-textos.interceptor';

import { CurrencyMaskConfig, CurrencyMaskModule, CURRENCY_MASK_CONFIG } from 'ng2-currency-mask';

export const CustomCurrencyMaskConfig: CurrencyMaskConfig = {
    align: "right",
    allowNegative: true,
    decimal: ".",
    precision: 2,
    prefix: "$ ",
    suffix: "",
    thousands: ","
};

@NgModule({
  declarations: [
    AppComponent,
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    BrowserAnimationsModule,

    MaterialModule,
    HttpClientModule,

    CurrencyMaskModule
  ],
  exports: [
  ],
  providers: [
    { provide: CURRENCY_MASK_CONFIG, useValue: CustomCurrencyMaskConfig },
    // Sesión vencida: cierra sesión y manda al login.
    { provide: HTTP_INTERCEPTORS, useClass: SesionVencidaInterceptor, multi: true },
    // Textos sin espacios sobrantes (analisis/049).
    { provide: HTTP_INTERCEPTORS, useClass: LimpiarTextosInterceptor, multi: true }
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }
