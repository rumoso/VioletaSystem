// Reglas de la jornada y de la comida (analisis/065). Único lugar del
// Back con estas reglas y con los topes de la Ley Federal del Trabajo
// (jornada diurna); su espejo en el Front es
// Front/src/app/protected/utils/jornada-laboral.util.ts.
//
// La comida se define por empleado:
//   minutos      tiempo de comida al día (0 = no tiene)
//   bEnJornada   true  = es tiempo pagado hasta su tiempo asignado
//                false = no es tiempo pagado
// Qué días sale a comer lo dice el horario (bComida de cada día, del
// empleado o de su sucursal): no hay mínimo de horas, lo decide el
// dueño. Un día sin horario (descanso trabajado) no tiene comida
// asignada. Todo se calcula en minutos enteros.

const MAX_HORAS_DIA = 8;
const MAX_HORAS_SEMANA = 48;
const MAX_MINUTOS_COMIDA = 240;

const _fn_aMinutos = (hora) => {
    const [h, m] = String(hora || '').split(':');
    return (Number(h) || 0) * 60 + (Number(m) || 0);
};

// Minutos entre dos horas 'HH:mm[:ss]'. Si la salida es antes que la
// entrada se asume que cruza medianoche (horarios viejos; los nuevos ya
// no se pueden guardar así).
const fn_minutosEntreHoras = (horaEntrada, horaSalida) => {
    const inicio = _fn_aMinutos(horaEntrada);
    let fin = _fn_aMinutos(horaSalida);
    if (fin < inicio) {
        fin += 24 * 60;
    }
    return fin - inicio;
};

// Normaliza los datos de comida de un renglón de `empleados`.
const fn_comidaDeEmpleado = (row) => {
    const minutos = Math.round(Number(row && row.minutosComida) || 0);
    return {
        minutos: Math.min(MAX_MINUTOS_COMIDA, Math.max(0, minutos)),
        bEnJornada: Number(row && row.bComidaEnJornada) === 1
    };
};

// Comida que aplica un día concreto: la del empleado si ese día del
// horario sale a comer; si no (o si el día no tiene horario), no hay
// tiempo asignado — la comida que llegue a marcar se descuenta completa.
const fn_comidaDelDia = (oComida, horario) => {
    const oC = oComida || { minutos: 0, bEnJornada: false };
    const bSaleAComer = !!horario && ( horario.bComida === undefined || horario.bComida === null || Number(horario.bComida) === 1 );
    return bSaleAComer ? oC : { minutos: 0, bEnJornada: oC.bEnJornada };
};

// Minutos que se esperan de un día de horario. La comida fuera de la
// jornada no es tiempo pagado: se resta. Nunca baja de 0.
const fn_minutosEsperadosDia = (horaEntrada, horaSalida, oComida) => {
    const minutos = fn_minutosEntreHoras(horaEntrada, horaSalida);
    if (oComida && !oComida.bEnJornada && oComida.minutos > 0) {
        return Math.max(0, minutos - oComida.minutos);
    }
    return minutos;
};

// Minutos de comida que se restan de la jornada real del día.
//   Fuera de la jornada: lo que marcó; si no marcó y tiene tiempo
//     asignado, su tiempo asignado (bComidaNoMarcada).
//   Dentro de la jornada: solo lo que se pasó de su tiempo asignado.
// Nunca más que la jornada real.
const fn_minutosComidaARestar = (minutosJornadaReal, minutosComidaMarcada, bMarcoComida, oComida) => {

    const oC = oComida || { minutos: 0, bEnJornada: false };
    const tope = Math.max(0, minutosJornadaReal);
    const marcada = Math.max(0, minutosComidaMarcada || 0);

    if (oC.bEnJornada) {
        return { minutos: Math.min(tope, Math.max(0, marcada - oC.minutos)), bComidaNoMarcada: false };
    }

    if (bMarcoComida) {
        return { minutos: Math.min(tope, marcada), bComidaNoMarcada: false };
    }

    if (oC.minutos > 0) {
        return { minutos: Math.min(tope, oC.minutos), bComidaNoMarcada: true };
    }

    return { minutos: 0, bComidaNoMarcada: false };
};

const fn_minutosAHoras = (minutos) => Math.round((minutos / 60) * 100) / 100;

module.exports = {
    MAX_HORAS_DIA,
    MAX_HORAS_SEMANA,
    MAX_MINUTOS_COMIDA,
    fn_minutosEntreHoras,
    fn_comidaDeEmpleado,
    fn_comidaDelDia,
    fn_minutosEsperadosDia,
    fn_minutosComidaARestar,
    fn_minutosAHoras
};
