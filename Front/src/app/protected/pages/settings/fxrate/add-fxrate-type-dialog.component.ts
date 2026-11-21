import { Component, Inject, OnInit, OnDestroy } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { FxrateService } from 'src/app/protected/services/fxrate.service';

@Component({
  selector: 'app-add-fxrate-type-dialog',
  template: `
    <div class="vm-modal">
      <div class="vm-header" mat-dialog-title>
        <div class="vm-header-texto">
          <span class="vm-titulo">
            <mat-icon>currency_exchange</mat-icon>
            {{ data?.isEdit ? 'Modificar Referencia' : 'Agregar Nueva Referencia' }}
          </span>
        </div>
      </div>

      <mat-dialog-content class="vm-content">
        <div class="vm-grid">

          <div class="vl-field vm-full">
            <label class="vl-label">Nombre de la Referencia *</label>
            <div class="vl-wrap">
              <input class="vl-input"
              [(ngModel)]="data.nombre"
              placeholder="Ingresa el nombre"
              (keydown.enter)="fn_submit()">
            </div>
          </div>

          <div class="vl-field vm-full">
            <label class="vl-label">Descripción</label>
            <div class="vl-wrap vl-wrap--area">
              <textarea class="vl-input"
              [(ngModel)]="data.descripcion"
              placeholder="Descripción (opcional)"
              rows="3"></textarea>
            </div>
          </div>

          <div class="vl-field">
            <label class="vl-label">Base</label>
            <div class="vl-wrap">
              <input class="vl-input"
              type="number"
              step="0.01"
              [(ngModel)]="data.base"
              placeholder="0.00"
              matTooltip="Divisor de conversión del Metal Fino (Referencia Origen). Fórmula: Costo = (Costo Metal Fino / Base) × Medición"
              matTooltipPosition="above">
              <mat-icon class="afx-info"
                matTooltip="Divisor de conversión del Metal Fino (Referencia Origen). Fórmula: Costo = (Costo Metal Fino / Base) × Medición"
                matTooltipPosition="above">info_outline</mat-icon>
            </div>
          </div>

          <div class="vl-field">
            <label class="vl-label">Medición</label>
            <div class="vl-wrap">
              <input class="vl-input"
              type="number"
              step="0.01"
              [(ngModel)]="data.medicion"
              placeholder="Ej: oro 8-24 kilates / plata ley 925, 720"
              matTooltip="Kilates (oro) o Ley (plata), u otra unidad de medida del metal. Usado en la fórmula: Costo = (Costo Metal Fino / Base) × Medición"
              matTooltipPosition="above">
              <mat-icon class="afx-info"
                matTooltip="Kilates (oro) o Ley (plata), u otra unidad de medida del metal. Usado en la fórmula: Costo = (Costo Metal Fino / Base) × Medición"
                matTooltipPosition="above">info_outline</mat-icon>
            </div>
          </div>

          <div class="vl-field vm-full">
            <label class="vl-label">Referencia Origen</label>
            <div class="vl-wrap">
              <mat-icon class="vl-prefix-icon">search</mat-icon>
              <input class="vl-input vl-input--prefix"
                [(ngModel)]="originSearchText"
                [matAutocomplete]="cbxOriginAuto"
                (keyup)="fn_comboBoxKeyUp(originSearchText, $event)"
                placeholder="Buscar referencia origen...">
              <mat-icon *ngIf="originSearchText"
                class="vl-clear"
                aria-label="Limpiar"
                (click)="$event.stopPropagation(); fn_clearOrigin()">close</mat-icon>
            </div>
            <mat-autocomplete autoActiveFirstOption #cbxOriginAuto="matAutocomplete" (optionSelected)="fn_originSelected($event)">
              <mat-option [value]="null">Sin referencia origen</mat-option>
              <mat-option *ngFor="let item of originReferenceOptions" [value]="item">
                {{ item.nombre }}
              </mat-option>
              <mat-option disabled *ngIf="originReferenceOptions.length === 0 && originSearchText">
                No se encontró nada...
              </mat-option>
            </mat-autocomplete>
          </div>

        </div>
      </mat-dialog-content>

      <mat-dialog-actions align="end" class="vm-actions">
        <button mat-stroked-button class="vl-btn-secondary" (click)="onNoClick()">Cancelar</button>
        <button mat-flat-button class="vl-btn-primary" (click)="fn_submit()">{{ data?.isEdit ? 'Actualizar' : 'Crear' }}</button>
      </mat-dialog-actions>
    </div>
  `,
  styleUrls: ['../../estilos/vio-lista.css', '../../estilos/vio-modal.css'],
  styles: [`
    mat-dialog-content {
      min-width: 350px;
    }

    .afx-info {
      cursor: help;
      color: #888;
      font-size: 18px !important;
      width: 18px !important;
      height: 18px !important;
      margin-right: 8px;
      flex-shrink: 0;
    }
  `]
})
export class AddFxRateTypeDialogComponent implements OnInit, OnDestroy {

  originSearchText: string = '';
  originReferenceOptions: any[] = [];
  private timeCBXskeyup: Subject<string> = new Subject<string>();

  constructor(
    public dialogRef: MatDialogRef<AddFxRateTypeDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private fxRateServ: FxrateService
  ) {
    this.originSearchText = this.data?.originName || '';
  }

  ngOnInit(): void {
    this.timeCBXskeyup
      .pipe(debounceTime(300), distinctUntilChanged())
      .subscribe((search) => {
        this.fn_searchOriginReferences(search);
      });
    this.fn_searchOriginReferences('', true);
  }

  ngOnDestroy(): void {
    this.timeCBXskeyup.complete();
  }

  fn_comboBoxKeyUp(text: string, event: KeyboardEvent): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      this.timeCBXskeyup.next(text || '');
    }
  }

  fn_originSelected(event: MatAutocompleteSelectedEvent): void {
    const selected = event.option.value;
    if (selected && selected.idFxRateType) {
      this.data.idFxRateTypeOrigin = selected.idFxRateType;
      this.originSearchText = selected.nombre;
    } else {
      this.data.idFxRateTypeOrigin = null;
      this.originSearchText = '';
    }
  }

  fn_clearOrigin(): void {
    this.originSearchText = '';
    this.data.idFxRateTypeOrigin = null;
    this.originReferenceOptions = [];
    this.fn_searchOriginReferences('');
  }

  // Descarta la respuesta de una búsqueda anterior que llegue tarde (analisis/047).
  private iPeticionOrigen = 0;

  fn_searchOriginReferences(search: string, loadSelected: boolean = false): void {
    const excludeId = this.data?.idFxRateType || 0;
    const iPet = ++this.iPeticionOrigen;
    this.fxRateServ.CSearchFxRateTypes(search, excludeId)
      .subscribe({
        next: (resp: any) => {
          if (iPet !== this.iPeticionOrigen) return;
          if (resp?.status === 0 && Array.isArray(resp.data)) {
            this.originReferenceOptions = resp.data;
            if (loadSelected && this.data?.idFxRateTypeOrigin) {
              const found = this.originReferenceOptions.find((x: any) => x.idFxRateType === this.data.idFxRateTypeOrigin);
              if (!found) {
                this.fxRateServ.CSearchFxRateTypes('', 0).subscribe({
                  next: (allResp: any) => {
                    if (allResp?.status === 0 && Array.isArray(allResp.data)) {
                      const selected = allResp.data.find((x: any) => x.idFxRateType === this.data.idFxRateTypeOrigin);
                      if (selected) {
                        this.originReferenceOptions = [selected, ...this.originReferenceOptions];
                      }
                    }
                  }
                });
              }
            }
          }
        }
      });
  }

  onNoClick(): void {
    this.dialogRef.close();
  }

  fn_submit(): void {
    if (this.data.nombre && this.data.nombre.trim().length > 0) {
      this.dialogRef.close(this.data);
    }
  }
}
