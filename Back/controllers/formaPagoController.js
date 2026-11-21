const { response } = require('express');
const bcryptjs = require('bcryptjs');

const { dbConnection } = require('../database/config');
const { fn_responderCombo } = require('../helpers/busquedaCombo');


const cbxGetFormaPagoCombo = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP cbxGetFormaPagoCombo pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (5).
    const { idCustomer } = req.body;

    return fn_responderCombo( req, res, {
        sSelect: `CAT.idFormaPago AS id
            , CAT.name
            , CAT.needRef
            , CAT.needFxRate
            , IFNULL( ( SELECT fxR.idFxRate FROM fxRate AS fxR WHERE fxR.referencia = CAT.name ORDER BY fxR.keyx DESC LIMIT 1 ), 0) AS idFxRate
            , IFNULL( ( SELECT ROUND( fxR.fxRate, 2) FROM fxRate AS fxR WHERE fxR.referencia = CAT.name ORDER BY fxR.keyx DESC LIMIT 1 ), 0) AS fxRate
            , IFNULL( ( SELECT ROUND( SUM( EM.amount ), 2) FROM electronic_money AS EM
            WHERE EM.active = 1 AND EM.idCustomer = :idCustomer AND CAT.idFormaPago = 5 ), 0) AS electronicMoneySum`,
        sFrom: `forma_pago AS CAT`,
        sWhere: `CAT.active = 1 AND CAT.idFormaPago <> 0`,
        replacements: { idCustomer: Number( idCustomer ) || 0 },
        sTexto: `CAT.name`,
        sDesempate: `CAT.idFormaPago ASC`,
        bPorPalabras: false,
        iDefault: 5
    }, { iStatusVacio: 3, iStatusError: 2, bHttp500: true });

};

const cbxGetFormaPagoCorteCombo = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP cbxGetFormaPagoCorteCombo pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (5).
    return fn_responderCombo( req, res, {
        sSelect: `CAT.idFormaPago AS id, CAT.name`,
        sFrom: `forma_pago AS CAT`,
        sWhere: `CAT.active = 1 AND CAT.idFormaPago <> 0 AND CAT.bCorte = 1`,
        sTexto: `CAT.name`,
        sDesempate: `CAT.idFormaPago ASC`,
        bPorPalabras: false,
        iDefault: 5
    }, { iStatusVacio: 1, iStatusError: 2 });

};


module.exports = {
    cbxGetFormaPagoCombo
    , cbxGetFormaPagoCorteCombo
  }