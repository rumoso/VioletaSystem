import { Component, OnInit } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { TimecardService } from 'src/app/protected/services/timecard.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ResumenHorario, fn_resumenHorario } from 'src/app/protected/utils/jornada-laboral.util';
import { fn_minutosDesc } from 'src/app/protected/utils/numero.util';
import {
  PortapapelesHorario, fn_capturarHora, fn_copiarLunesASemana, fn_enterHora, fn_marcarDia, fn_puedeCopiarLunes
} from 'src/app/protected/utils/horario-copiar.util';

// Horario esperado por sucursal (analisis/011, T15): un renglón por día
// de la semana. Un día sin checar "trabaja" es descanso — no se guarda
// renglón para él.

const DIAS = [
  { diaSemana: 1, nombre: 'Lunes' },
  { diaSemana: 2, nombre: 'Martes' },
  { diaSemana: 3, nombre: 'Miércoles' },
  { diaSemana: 4, nombre: 'Jueves' },
  { diaSemana: 5, nombre: 'Viernes' },
  { diaSemana: 6, nombre: 'Sábado' },
  { diaSemana: 7, nombre: 'Domingo' }
];

@Component({
  selector: 'app-horario-sucursal',
  templateUrl: './horario-sucursal.component.html',
  styleUrls: ['../../estilos/personal-modal.css', './horario-sucursal.component.css']
})
export class HorarioSucursalComponent implements OnInit {

  bShowSpinner: boolean = false;
  banner: { tipo: string, mensaje: string } | null = null;

  sucursales: any[] = [];
  idSucursalSeleccionada: number | null = null;

  // Un renglón por día, con bTrabaja para saber si captura horas o no
  // bComida: ese día se sale a comer (aplica a quien usa este horario).
  dias: any[] = DIAS.map(d => ({ ...d, bTrabaja: false, horaEntrada: '', horaSalida: '', bComida: true }));

  // Copiar y pegar el horario de un día (analisis/066).
  portapapeles = new PortapapelesHorario();

  get bPuedeCopiarLunes(): boolean {
    return fn_puedeCopiarLunes(this.dias);
  }

  fn_copiarLunes() {
    fn_copiarLunesASemana(this.dias);
  }

  // Captura rápida: Enter avanza y un día con entrada y salida pasa a laboral.
  fn_marcarDia = fn_marcarDia;
  fn_capturarHora = fn_capturarHora;
  fn_enterHora = fn_enterHora;

  constructor(
    private dialogRef: MatDialogRef<HorarioSucursalComponent>
    , private authServ: AuthService
    , private servicesGServ: ServicesGService
    , private sucursalesServ: SucursalesService
    , private timecardServ: TimecardService
    ) { }

  ngOnInit(): void {

    this.sucursalesServ.CCbxGetSucursalesCombo('', this.authServ.getIdUserSession())
      .subscribe({
        next: (resp: ResponseGet) => {
          this.sucursales = resp.status === 0 ? (resp.data || []) : [];
          if (this.sucursales.length === 1) {
            this.idSucursalSeleccionada = this.sucursales[0].idSucursal;
            this.fn_cargarHorario();
          }
        },
        error: () => { this.sucursales = []; }
      });

  }

  // Suma del horario y avisos de ley (analisis/065). Aquí no hay comida:
  // se define por empleado. Se recalcula solo cuando cambia el horario.
  private resumenLlave: string = '';
  private resumenCache: ResumenHorario = fn_resumenHorario([], null);

  get resumenHorario(): ResumenHorario {
    const llave = JSON.stringify(this.dias.map(d => [d.diaSemana, d.bTrabaja, d.horaEntrada, d.horaSalida]));
    if (llave !== this.resumenLlave) {
      this.resumenLlave = llave;
      this.resumenCache = fn_resumenHorario(this.dias, null);
    }
    return this.resumenCache;
  }

  fn_horasDia(dia: any): string {
    return fn_minutosDesc(this.resumenHorario.minutosPorDia[dia.diaSemana] || 0);
  }

  fn_cambiarSucursal() {
    this.fn_cargarHorario();
  }

  private fn_cargarHorario() {

    if (!this.idSucursalSeleccionada) {
      return;
    }

    this.bShowSpinner = true;
    this.banner = null;

    this.timecardServ.CGetHorarioSucursal(this.idSucursalSeleccionada)
      .subscribe({
        next: (resp: ResponseGet) => {

          this.bShowSpinner = false;
          const filas = resp.status === 0 ? (resp.data || []) : [];
          const porDia: { [key: number]: any } = {};
          filas.forEach((f: any) => { porDia[f.diaSemana] = f; });

          this.dias = DIAS.map(d => {
            const fila = porDia[d.diaSemana];
            return {
              ...d,
              bTrabaja: !!fila,
              horaEntrada: fila ? fila.horaEntrada.substring(0, 5) : '',
              horaSalida: fila ? fila.horaSalida.substring(0, 5) : '',
              bComida: fila ? Number(fila.bComida) !== 0 : true
            };
          });

        },
        error: () => {
          this.bShowSpinner = false;
          this.servicesGServ.showSnakbar('Problemas con el servicio');
        }
      });

  }

  fn_close() {
    this.dialogRef.close();
  }

  fn_guardar() {

    if (!this.idSucursalSeleccionada) {
      return;
    }

    if (this.resumenHorario.bInvalido) {
      this.banner = { tipo: 'error', mensaje: this.resumenHorario.avisos.find(a => a.tipo === 'error')?.texto || 'Revisa el horario.' };
      return;
    }

    const diasAGuardar = this.dias
      .filter(d => d.bTrabaja)
      .map(d => ({ diaSemana: d.diaSemana, horaEntrada: d.horaEntrada, horaSalida: d.horaSalida, bComida: d.bComida !== false ? 1 : 0 }));

    this.bShowSpinner = true;
    this.banner = null;

    this.timecardServ.CGuardarHorarioSucursal(this.idSucursalSeleccionada, diasAGuardar)
      .subscribe({
        next: (resp: any) => {

          this.bShowSpinner = false;

          if (resp.status === 0) {
            this.banner = { tipo: 'ok', mensaje: 'Horario guardado.' };
          } else {
            this.banner = { tipo: 'error', mensaje: resp.message };
          }

        },
        error: () => {
          this.bShowSpinner = false;
          this.servicesGServ.showSnakbar('Problemas con el servicio');
        }
      });

  }

}
