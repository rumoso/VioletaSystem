// Constantes de negocio compartidas por los controllers
// (analisis/018-empleados-y-puestos.md).

// Puesto de sistema "Empleado": id FIJO. Tenerlo es lo que hace a un
// usuario empleado (datos en `empleados`, asistencia, checador, nómina).
// No se renombra, no cambia de tipo, no se inactiva ni se elimina.
const ID_ROL_EMPLEADO = 7;

// Tipos de rol (tabla `roles_tipo`, catálogo fijo). Definen en qué combos
// aparece la persona; NO dan permisos.
const TIPO_ROL = {
    VENDEDOR: 1,
    TECNICO: 2,
    EMPLEADO: 3,
    // Encargado de taller (analisis/029): revisa el trabajo del técnico y
    // acepta el folio antes de que pase a mostrador. El encargado de un
    // folio es quien tiene este tipo de puesto Y la sucursal del folio.
    ENCARGADO_TALLER: 4,
    // Encargado de sucursal (analisis/052): firma al crear un trabajo
    // interno y es quien lo acepta para pasarlo a mostrador. Mismo
    // criterio: tipo de puesto Y la sucursal del folio.
    ENCARGADO_SUCURSAL: 5
};

// Quién hace de encargado de un folio de taller (analisis/052). En un
// taller o rápida es el encargado de taller; en un trabajo interno, el
// encargado de sucursal. Cada uno con su autorización especial para
// actuar en su lugar (código o rostro).
const ENCARGADO_TALLER_FOLIO = {
    idTipoRol: TIPO_ROL.ENCARGADO_TALLER,
    sAccion: 'tall_AceptarComoEncargado',
    sNombre: 'encargado de taller'
};

const ENCARGADO_SUCURSAL_FOLIO = {
    idTipoRol: TIPO_ROL.ENCARGADO_SUCURSAL,
    sAccion: 'tall_FirmarComoEncargadoSucursal',
    sNombre: 'encargado de sucursal'
};

const fn_encargadoDelFolio = (bTrabajoInterno) =>
    Number(bTrabajoInterno) === 1 ? ENCARGADO_SUCURSAL_FOLIO : ENCARGADO_TALLER_FOLIO;

// Concepto de nómina de sistema "Sueldo base" (`nomina_conceptos`, id
// FIJO del catálogo inicial). Un empleado sin este concepto base queda
// "pendiente de configurar" en la pantalla Empleados (analisis/050).
const ID_CONCEPTO_SUELDO_BASE = 1;

module.exports = {
    ID_ROL_EMPLEADO
    , TIPO_ROL
    , ID_CONCEPTO_SUELDO_BASE
    , ENCARGADO_TALLER_FOLIO
    , ENCARGADO_SUCURSAL_FOLIO
    , fn_encargadoDelFolio
};
