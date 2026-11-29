// ══════════════════════════════════════════════════════════════════════════
// PRUEBA DE HUMO — TEXTOS SIN ESPACIOS SOBRANTES (analisis/049)
//
// Uso (desde Back/):   node smoke049.js
//
// Levanta el server real en un puerto libre (8099) y le pega por HTTP, para
// que pase por el middleware global igual que el Front:
//   - alta de producto con espacios de más -> se guarda limpio;
//   - alta con " 00009734" -> "ya existe" (choca con 00009734);
//   - catálogo (familia) con nombre de solo espacios -> no se guarda;
//   - combo de productos con "  anillo  " = "anillo";
//   - búsqueda por código con espacios -> encuentra el producto;
//   - contraseña, código de autorización y foto pasan intactos.
// Al final borra el producto de prueba: deja la BD como estaba.
// ══════════════════════════════════════════════════════════════════════════

require('dotenv').config();
process.env.PORT = 8099;

const express = require('express');
const { dbConnection } = require('./database/config');
const { limpiarTextos } = require('./middlewares/limpiar-textos');
const Server = require('./models/server');

const sBase = `http://localhost:${ process.env.PORT }/api`;
const aResultados = [];

const fn_check = ( sNombre, bOK, sDetalle = '' ) => {
    aResultados.push({ sNombre, bOK });
    console.log( `${ bOK ? 'OK   ' : 'FALLA' } ${ sNombre }${ sDetalle ? ' — ' + sDetalle : '' }` );
};

const fn_post = async ( sRuta, oBody ) => {
    const r = await fetch( `${ sBase }${ sRuta }`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify( oBody )
    });
    return r.json();
};

const fn_sql = ( sSQL, oRep = {} ) => dbConnection.query( sSQL, { replacements: oRep, type: dbConnection.QueryTypes.SELECT } );

( async () => {

    new Server().listen();

    // Eco: lo que llega al controlador después del middleware.
    const oEco = express();
    oEco.use( express.json(), limpiarTextos );
    oEco.post( '/eco', ( req, res ) => res.json( req.body ) );
    const oEcoServer = oEco.listen( 8098 );

    await new Promise( ( r ) => setTimeout( r, 1500 ) );

    let idProductPrueba = 0;

    try{

        // Ids válidos (familia/calidad/origen del mismo grupo, analisis/036).
        const [ oBase ] = await fn_sql(`
            SELECT idSucursal, idFamily, idGroup, idQuality, idOrigin
            FROM products WHERE active = 1 AND barCode NOT LIKE 'METAL-%'
            ORDER BY idProduct DESC LIMIT 1`);
        const [ oUser ] = await fn_sql(`SELECT idUser FROM users WHERE active = 1 ORDER BY idUser LIMIT 1`);

        const oProducto = {
            idUser: oUser.idUser, idUserLogON: oUser.idUser, idSucursalLogON: oBase.idSucursal,
            ...oBase, idSupplier: 0, gramos: 0, cost: 0, price: 0, active: 1, addInv: 0
        };

        // 1. Alta con espacios de más.
        const sCodigo = `SMK049-${ Date.now() }`;
        const r1 = await fn_post( '/products/insertProduct', { ...oProducto, barCode: `  ${ sCodigo } `, name: ' ANILLO   ORO  10K  SMOKE049 ' } );
        const [ oGuardado ] = await fn_sql( `SELECT idProduct, CONCAT('[', barCode, ']') b, CONCAT('[', name, ']') n FROM products WHERE barCode LIKE :c`, { c: `%${ sCodigo }%` } );
        idProductPrueba = oGuardado?.idProduct || 0;
        fn_check( 'Alta de producto se guarda limpia',
            r1.status === 0 && oGuardado?.b === `[${ sCodigo }]` && oGuardado?.n === '[ANILLO ORO 10K SMOKE049]',
            `${ r1.message } ${ oGuardado?.b } ${ oGuardado?.n }` );

        // 2. Código que choca al limpiarse.
        const r2 = await fn_post( '/products/insertProduct', { ...oProducto, barCode: ' 00009734', name: 'SMOKE049 DUPLICADO' } );
        const [ oDup ] = await fn_sql( `SELECT COUNT(*) n FROM products WHERE name = 'SMOKE049 DUPLICADO'` );
        fn_check( '" 00009734" -> ya existe', r2.status !== 0 && Number( oDup.n ) === 0, r2.message );

        // 3. Catálogo con nombre de solo espacios.
        const r3 = await fn_post( '/products/insertUpdateCat', { sOption: 'Family', idRelation: 0, name: '     ', description: '', iActive: 1, idGroups: [ oBase.idGroup ] } );
        fn_check( 'Familia con nombre de solo espacios no se guarda', r3.status !== 0, JSON.stringify( r3 ).slice( 0, 120 ) );

        // 4. Combo con espacios = combo sin espacios.
        const rA = await fn_post( '/products/cbxGetProductsCombo', { search: '  anillo  ', idUserLogON: oUser.idUser, start: 0, limiter: 10 } );
        const rB = await fn_post( '/products/cbxGetProductsCombo', { search: 'anillo', idUserLogON: oUser.idUser, start: 0, limiter: 10 } );
        fn_check( 'Combo "  anillo  " = "anillo"', JSON.stringify( rA ) === JSON.stringify( rB ), `${ rA?.data?.length ?? '?' } resultados` );

        // 5. Búsqueda por código con espacios.
        const r5 = await fn_post( '/products/getProductByBarCode', { barCode: ` ${ sCodigo }  `, idUser: oUser.idUser } );
        fn_check( 'Código con espacios encuentra el producto', r5.status === 0 && JSON.stringify( r5.data ).includes( sCodigo ), r5.message );

        // 6. Lo que no se toca.
        const sFoto = 'data:image/jpeg;base64,  AAAA  ';
        const rEco = await ( await fetch( 'http://localhost:8098/eco', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: ' admin ', pwd: ' clave ', pwd2: ' clave ', authorizationCode: ' 12 34 ', imgFoto: sFoto, nota: 'a \n  b  c \n' })
        }) ).json();
        fn_check( 'Contraseña, código de autorización y foto intactos; usuario y nota limpios',
            rEco.pwd === ' clave ' && rEco.pwd2 === ' clave ' && rEco.authorizationCode === ' 12 34 ' && rEco.imgFoto === sFoto
            && rEco.username === 'admin' && rEco.nota === 'a\nb c',
            JSON.stringify( rEco ) );

    } catch( error ){
        fn_check( 'Sin errores inesperados', false, error.message );
    } finally {

        if( idProductPrueba ){
            const aTablas = await fn_sql(`
                SELECT C.TABLE_NAME t FROM information_schema.COLUMNS C
                JOIN information_schema.TABLES T ON T.TABLE_SCHEMA = C.TABLE_SCHEMA AND T.TABLE_NAME = C.TABLE_NAME AND T.TABLE_TYPE = 'BASE TABLE'
                WHERE C.TABLE_SCHEMA = DATABASE() AND C.COLUMN_NAME = 'idProduct' AND C.TABLE_NAME <> 'products'`);
            for( const { t } of aTablas ){
                await dbConnection.query( `DELETE FROM \`${ t }\` WHERE idProduct = :id`, { replacements: { id: idProductPrueba } } );
            }
            await dbConnection.query( `DELETE FROM products WHERE idProduct = :id`, { replacements: { id: idProductPrueba } } );
            console.log( `Producto de prueba ${ idProductPrueba } borrado.` );
        }

        const iFallas = aResultados.filter( ( r ) => !r.bOK ).length;
        console.log( `\n${ aResultados.length - iFallas } de ${ aResultados.length } OK` );
        oEcoServer.close();
        process.exit( iFallas ? 1 : 0 );
    }
})();
