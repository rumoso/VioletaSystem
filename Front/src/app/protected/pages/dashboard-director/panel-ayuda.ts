// Ayuda de cada sección del panel del director (analisis/055).
//
// Qué es cada cifra, cómo se calcula (en palabras, sin SQL), un ejemplo
// que cuadre con calculadora y lo que no incluye. Es el ÚNICO lugar donde
// vive este texto: si una regla del Back cambia, se cambia aquí.
//
// bCostos: la ayuda entera es de costos (sin `dashboard_VerCostos` ni se
// muestra el ícono). Los campos *Costos son renglones que solo se
// muestran con ese permiso dentro de una ayuda que sí ve todo el mundo.

export interface AyudaPanel {
  titulo: string;
  queEs: string;
  como: string[];
  comoCostos?: string[];
  ejemplo: string[];
  ejemploCostos?: string[];
  noIncluye?: string[];
  bCostos?: boolean;
}

export const AYUDA_PANEL: { [clave: string]: AyudaPanel } = {

  // ── El día ──

  'vendido': {
    titulo: 'Vendido hoy',
    queEs: 'Lo que se vendió en notas creadas ese día, se haya cobrado o no.',
    como: [
      'Se suma el importe de las notas creadas ese día.',
      'Los talleres nuevos cuentan por el precio de su folio; los anteriores al módulo de taller, por sus renglones.',
      'Se compara contra el mismo día de la semana anterior: un lunes contra el lunes pasado.'
    ],
    ejemplo: [
      'Contado de $3,000 + apartado de $10,000 (dejaron $1,000) + taller de $850 = $13,850 vendido.',
      'El lunes pasado se vendieron $11,000: (13,850 − 11,000) ÷ 11,000 = +25.9%.'
    ],
    noIncluye: [ 'Notas canceladas', 'Cotizaciones', 'Trabajos internos de taller' ]
  },

  'utilidad': {
    titulo: 'Utilidad generada',
    queEs: 'Lo que le queda a la joyería de lo vendido hoy, ya sin comisiones del vendedor ni destajo del técnico.',
    como: [
      'Cada nota y cada folio de taller guardan su utilidad cuando se venden; el panel suma lo guardado.',
      'Utilidad bruta = utilidad neta + comisiones y destajo.',
      'Margen = utilidad neta ÷ vendido.'
    ],
    ejemplo: [
      'Vendido $13,850, utilidad bruta $5,200, comisiones y destajo $700.',
      'Utilidad neta = 5,200 − 700 = $4,500.',
      'Margen = 4,500 ÷ 13,850 = 32.5%.'
    ],
    noIncluye: [ 'Los talleres anteriores al módulo de taller: no guardaban utilidad y cuentan como $0' ],
    bCostos: true
  },

  'cobrado': {
    titulo: 'Ingreso de hoy',
    queEs: 'El dinero que realmente entró a la empresa ese día.',
    como: [
      'Se suman los pagos registrados ese día en notas que siguen activas, con cualquier forma de pago menos dinero electrónico.',
      'Cuentan tanto los pagos de ventas de hoy como los abonos a notas de días anteriores.',
      'Es la misma cuenta que el "Ingreso total" del corte de caja y que el Reporte de Pagos / Ingresos.'
    ],
    ejemplo: [
      '$3,000 del contado de hoy + $1,000 del enganche del apartado + $2,000 de abono a un crédito de octubre = $6,000 de ingreso.',
      'Si además un cliente pagó $500 con su dinero electrónico, el ingreso sigue siendo $6,000.'
    ],
    noIncluye: [
      'Pagos con dinero electrónico: es saldo a favor del cliente que ya se había contado cuando entró',
      'Pagos de notas canceladas',
      'Ingresos y egresos manuales de caja (van en el Balance del día)'
    ]
  },

  'balance-dia': {
    titulo: 'Balance del día',
    queEs: 'Lo que quedó en caja ese día: el ingreso por pagos más lo que se metió a mano, menos lo que salió.',
    como: [
      'Ingreso por pagos: el mismo "Ingreso de hoy".',
      'Ingresos manuales: las entradas de caja registradas a mano ese día (por ejemplo, efectivo que se mete para pagar nómina).',
      'Egresos: las salidas de caja registradas ese día (nómina, adelantos, gastos).',
      'Ingreso real = ingreso por pagos + ingresos manuales − egresos. Es la misma cuenta que el "Ingreso real" del corte de caja.',
      'Solo se calcula para el día: no va en el mes ni en el año, porque los egresos caen en picos (días de nómina).'
    ],
    ejemplo: [
      '$39,176 de ingreso + $0 de ingresos manuales − $7,600 de egresos = $31,576 de ingreso real.'
    ],
    noIncluye: [
      'Lo que se paga por banco o fuera del sistema (renta, proveedores): es flujo de caja, no utilidad',
      'Dinero electrónico'
    ]
  },

  'origen-dinero': {
    titulo: '¿De dónde vino el dinero de hoy?',
    queEs: 'Lo cobrado hoy, partido en dos: de las ventas de hoy y de abonos a notas anteriores.',
    como: [
      'Si el pago es del mismo día en que se creó la nota, es "de las ventas de hoy".',
      'Si la nota es de un día anterior, es "abono a créditos y apartados anteriores".',
      'El aviso compara lo vendido hoy contra lo que se cobró de eso.'
    ],
    ejemplo: [
      'Con el ejemplo de "Cobrado hoy" ($6,000): de las ventas de hoy, $3,000 + $1,000 = $4,000 (67%); abonos, $2,000 (33%).',
      '"Hoy se vendió $13,850 pero solo se cobró $4,000 de eso": la diferencia quedó como saldo de los apartados y créditos.'
    ]
  },

  'canales': {
    titulo: 'Mostrador y Taller',
    queEs: 'Lo vendido hoy, partido por canal.',
    como: [
      'Taller son las notas de taller: taller, rápidas y garantías. Todo lo demás es Mostrador.',
      'En taller, los folios nuevos cuentan por el precio del folio y los anteriores al módulo por sus renglones.',
      'Al dar clic en Taller, los folios nuevos se abren en la pantalla de Taller y los anteriores en Ventas. Si hubo de los dos, salen dos accesos.'
    ],
    comoCostos: [
      'Debajo de cada canal: la utilidad neta y lo que se fue en comisiones (mostrador) o destajo (taller).'
    ],
    ejemplo: [
      '$13,000 de mostrador + $850 de taller = $13,850 vendido hoy.'
    ]
  },

  'trabajos-internos': {
    titulo: 'Costo de trabajos internos',
    queEs: 'Lo que le costaron a la joyería los trabajos de taller hechos para ella misma.',
    como: [
      'Se suma el total de los trabajos internos que terminaron ese día (llegaron a mostrador).',
      'No es venta ni utilidad: va aparte.'
    ],
    ejemplo: [
      'Se terminó el ajuste de 3 anillos de exhibición con total de $330: costo $330, 1 terminado.'
    ],
    bCostos: true
  },

  'cajas-sin-corte': {
    titulo: 'Cajas sin corte',
    queEs: 'Las cajas activas que no tienen corte de caja ese día.',
    como: [ 'Se cuentan las cajas activas sin ningún corte con la fecha del panel.' ],
    ejemplo: [ 'Hay 2 cajas y solo la Caja 1 hizo corte: 1 caja sin corte.' ]
  },

  'formas-pago': {
    titulo: 'Formas de pago',
    queEs: 'Los pagos del día agrupados por forma de pago.',
    como: [
      'Se suman los pagos registrados ese día por cada forma de pago (efectivo, tarjeta, transferencia…).',
      'El dinero electrónico sale al final y marcado "no es ingreso": se ve, pero no suma.',
      'El Ingreso es la suma de las demás formas de pago.'
    ],
    ejemplo: [ 'Efectivo $4,500 + tarjeta $1,500 = ingreso $6,000. Dinero electrónico $500 aparte, fuera del ingreso.' ]
  },

  // ── Por vendedor ──

  'por-vendedor': {
    titulo: 'Por vendedor',
    queEs: 'Lo del día, por persona.',
    como: [
      'Notas y vendido: las notas creadas hoy donde esa persona es el vendedor.',
      '"Ingreso de sus ventas": los pagos de hoy a sus notas de hoy, sin dinero electrónico.',
      '"Abonos a notas suyas": los pagos de hoy a sus notas de días anteriores, sin dinero electrónico.',
      'La suma de todos los vendedores da el Ingreso de hoy.',
      'Los abonos se le atribuyen al vendedor de la nota, no a quien estaba en caja.',
      'Sale también quien no vendió hoy pero recibió abonos.'
    ],
    comoCostos: [ 'Utilidad y margen: los mismos que en "Utilidad generada", de sus notas.' ],
    ejemplo: [
      'Ana vendió 2 notas por $5,000 y le pagaron $3,000 de ellas.',
      'Además entró un abono de $1,000 a un apartado que ella vendió en septiembre.',
      'Su renglón: 2 notas · $5,000 vendido · cobró $3,000 · abonos $1,000.'
    ]
  },

  // ── Cartera ──

  'cartera': {
    titulo: 'Cartera viva',
    queEs: 'Lo que deben los clientes en apartados y créditos, a la fecha del panel.',
    como: [
      'Por cada nota: importe menos lo pagado hasta esa fecha.',
      'Cuenta si la nota todavía no se entregaba y le queda más de un centavo.',
      'La antigüedad son los días desde que se creó la nota: 0 a 30, 31 a 60, 61 a 90 y más de 90.'
    ],
    ejemplo: [
      'Un apartado de $10,000 creado hace 45 días, con $4,000 pagados, aporta $6,000 a la cubeta de 31 a 60 días.'
    ],
    noIncluye: [ 'Ventas de contado', 'Notas entregadas', 'Notas canceladas' ]
  },

  'mayores-saldos': {
    titulo: 'Mayores saldos',
    queEs: 'Las notas de la cartera que más deben.',
    como: [
      'La misma cartera viva, ordenada de mayor a menor saldo. Salen las 10 primeras.',
      'Los días son la antigüedad de la nota, no los días de atraso.'
    ],
    ejemplo: [
      'Un crédito de $25,000 con $5,000 pagados (saldo $20,000, hace 5 días) sale antes que un apartado con saldo de $8,000 de hace 200 días.'
    ]
  },

  // ── Capital dormido ──

  'inventario': {
    titulo: 'Inventario a costo y a precio de lista',
    queEs: 'Cuánto vale la mercancía que sí hay en existencia.',
    como: [
      'Solo cuentan los productos activos con existencia. Un producto sin piezas no suma.',
      'La existencia es la autorizada: las entradas pendientes de firma todavía no cuentan.',
      'A costo: costo × existencia de cada producto, sumado.',
      'A precio de lista: precio de venta × existencia, sumado.',
      'Las piezas son la suma de las existencias. El factor es lista ÷ costo.'
    ],
    ejemplo: [
      'Un anillo con costo de $1,000, precio de $2,300 y 3 piezas suma $3,000 a costo y $6,900 a precio de lista.',
      'Costo $1,000,000 y lista $2,300,000: factor 2,300,000 ÷ 1,000,000 = 2.3.'
    ],
    bCostos: true
  },

  'cubetas': {
    titulo: 'Inventario sin movimiento',
    queEs: 'Productos con existencia que no se han vendido en mucho tiempo.',
    como: [
      'Se toma la fecha de la última venta de cada producto activo con existencia.',
      'Nunca se ha vendido; sin venta en 12 meses o más; o sin venta de 6 a 12 meses.',
      'Cada producto suma su costo × existencia y sus piezas.',
      'El porcentaje es contra el inventario a costo.'
    ],
    ejemplo: [
      'Un anillo con costo de $2,000 y 2 piezas, que se vendió por última vez hace 8 meses, suma $4,000 y 2 piezas a "6 a 12 meses".',
      'Si esa cubeta suma $50,000 de un inventario de $1,000,000, es el 5%.'
    ],
    bCostos: true
  },

  'bajo-piso': {
    titulo: 'Precio bajo su piso',
    queEs: 'Productos con un precio de venta demasiado cerca de su costo.',
    como: [ 'El piso es el costo más 30%. Cuenta el producto activo con existencia y precio de venta menor a ese piso.' ],
    ejemplo: [ 'Costo $1,000: el piso es 1,000 × 1.30 = $1,300. Con precio de $1,250 está bajo su piso.' ],
    bCostos: true
  },

  // ── El mes ──

  'mes': {
    titulo: 'Acumulado del mes',
    queEs: 'Lo mismo que "El día", del día 1 del mes a la fecha del panel.',
    como: [
      'Se compara contra el mes anterior del día 1 al mismo día: al 12 de noviembre, contra el 1 al 12 de octubre.',
      'Si el mes anterior no llega a ese día (31 de marzo contra febrero), se usa su último día.',
      'Ticket promedio = vendido ÷ notas.',
      'Ingreso: igual que "Ingreso de hoy", acumulado en el mes (sin dinero electrónico).'
    ],
    comoCostos: [ 'Utilidad, margen y costo de trabajos internos: igual que en El día, acumulados en el mes.' ],
    ejemplo: [
      'Al 12 de noviembre: $300,000 en 120 notas → ticket 300,000 ÷ 120 = $2,500.',
      'Del 1 al 12 de octubre fueron $250,000: (300,000 − 250,000) ÷ 250,000 = +20%.'
    ]
  },

  'venta-diaria': {
    titulo: 'Venta diaria',
    queEs: 'Lo vendido cada día del mes hasta la fecha del panel, en una gráfica por semana (domingo a sábado).',
    como: [
      'Cada barra es lo vendido ese día, con la misma regla que "Vendido hoy" pero contando los renglones de las notas.',
      'Un día sin venta sale en cero. La escala es la misma en todas las semanas.',
      'El total de cada semana es la suma de sus días.'
    ],
    ejemplo: [
      'La barra del "mar 3" en 50k son $50,000 vendidos ese día.',
      'Con el selector en Ingreso, cada barra es el ingreso de ese día (sin dinero electrónico) y la suma de las semanas da el Ingreso del mes.'
    ],
    noIncluye: [ 'Por ahora, los talleres nuevos (sus folios no tienen renglones), así que la suma de la venta puede quedar debajo de "Vendido" del mes' ]
  },

  'anual': {
    titulo: 'Resumen del último año',
    queEs: 'Los 12 meses que terminan en el mes del panel, cada uno contra el mismo mes de un año antes.',
    como: [
      'Con el panel en noviembre 2026 van de diciembre 2025 a noviembre 2026.',
      'Cada mes se calcula igual que el "Acumulado del mes": vendido, ingreso y ticket promedio.',
      'Debajo de cada cifra, en gris, la del mismo mes un año antes y su variación.',
      'El mes en curso se compara al mismo día: al 30 de noviembre de 2026, contra el 1 al 30 de noviembre de 2025. Si ese mes no tiene ese día (29 de febrero), se usa su último día.',
      'El total suma los 12 meses; el ticket del total se recalcula sobre la suma, no se promedia.',
      'Un mes de hace un año sin información sale con guion, no con $0.',
      'La gráfica muestra venta o ingreso por mes, con el mismo mes del año anterior al lado.'
    ],
    comoCostos: [ 'Utilidad bruta, comisiones y destajo, utilidad neta, costo de trabajos internos y margen: igual que en el acumulado del mes. El margen se compara en puntos, y el del total se recalcula sobre la suma, no se promedia.' ],
    ejemplo: [
      'Noviembre 2026: vendido $1,309,641.93; debajo, lo vendido en noviembre 2025 al mismo día y cuánto cambió.'
    ],
    noIncluye: [ 'Ingresos y egresos manuales ni Ingreso real: solo van en el Balance del día' ]
  },

  // ── Operación ──

  'taller-operacion': {
    titulo: 'Taller (sobres)',
    queEs: 'Dónde están los sobres de taller del flujo anterior.',
    como: [
      'Se toma el estatus más reciente del sobre de cada nota de taller y se cuenta por estatus.',
      '"Más detenidos" son los 5 que llevan más días sin cambiar de estatus, sin contar los entregados.'
    ],
    ejemplo: [ 'Un sobre que pasó a "En proceso" el día 10, visto el día 30, lleva 20 días detenido.' ],
    noIncluye: [ 'Los folios del módulo nuevo de taller: esos se ven en la pantalla de Taller' ]
  },

  'asistencia': {
    titulo: 'Asistencia de hoy',
    queEs: 'Cómo va el checador ese día.',
    como: [ 'Se cuentan las jornadas del día y cuántas son falta, retardo o incompletas (sin entrada o sin salida).' ],
    ejemplo: [ '12 jornadas: 1 falta, 2 retardos y 1 incompleta.' ]
  },

  'comisiones-pendientes': {
    titulo: 'Comisiones pendientes',
    queEs: 'Comisiones y destajos generados que todavía no se pagan en nómina.',
    como: [ 'Se suman las comisiones y destajos pendientes con fecha hasta la del panel.' ],
    ejemplo: [ '3 comisiones de $150 y un destajo de $400 sin pagar: 4 pendientes por 3 × 150 + 400 = $850.' ]
  }

};
