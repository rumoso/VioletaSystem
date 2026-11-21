const { response } = require('express');
const bcryptjs = require('bcryptjs');

const { dbConnection } = require('../database/config');
const { fn_responderCombo } = require('../helpers/busquedaCombo');


const cbxGetGroupsCombo = async(req, res = response) => {

    // Combo estándar (helpers/busquedaCombo.js, analisis/046): búsqueda
    // simple (catálogo de una frase), paginada y con total. Antes
    // llamaba al SP cbxGetGroupsCombo pegando la búsqueda en el SQL; mismo filtro
    // y orden. Sin start/limit, el mismo tope de antes (5).
    return fn_responderCombo( req, res, {
        sSelect: `G.idGroup, G.name`,
        sFrom: '`groups` AS G',
        sWhere: `G.active = 1`,
        sTexto: `CONCAT_WS( ' ', G.name, G.description )`,
        sDesempate: `G.idGroup DESC`,
        bPorPalabras: false,
        iDefault: 5
    }, { iStatusVacio: 3, iStatusError: 2 });

};


module.exports = {
    cbxGetGroupsCombo
  }