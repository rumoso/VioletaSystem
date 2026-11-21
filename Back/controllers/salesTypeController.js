const { response } = require('express');
const bcryptjs = require('bcryptjs');

const { dbConnection } = require('../database/config');
const { fn_responderCombo } = require('../helpers/busquedaCombo');


const cbxGetSalesTypeCombo = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP cbxGetSalesTypeCombo pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (10).
    return fn_responderCombo( req, res, {
        sSelect: `CAT.idSaleType AS id, CAT.name`,
        sFrom: `sales_type AS CAT`,
        sWhere: `CAT.active = 1`,
        sTexto: `CAT.name`,
        sDesempate: `CAT.idSaleType ASC`,
        bPorPalabras: false,
        iDefault: 10
    }, { iStatusVacio: 3, iStatusError: 2, bHttp500: true });

};

const cbxGetSalesTypeComboSales = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP cbxGetSalesTypeComboSales pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (10).
    // Igual que cbxGetSalesTypeCombo, sin el tipo 5 (Taller): las ventas no se capturan como taller.
    return fn_responderCombo( req, res, {
        sSelect: `CAT.idSaleType AS id, CAT.name`,
        sFrom: `sales_type AS CAT`,
        sWhere: `CAT.active = 1 AND CAT.idSaleType NOT IN ( 5 )`,
        sTexto: `CAT.name`,
        sDesempate: `CAT.idSaleType ASC`,
        bPorPalabras: false,
        iDefault: 10
    }, { iStatusVacio: 3, iStatusError: 2, bHttp500: true });

};


module.exports = {
    cbxGetSalesTypeCombo
    , cbxGetSalesTypeComboSales
  }