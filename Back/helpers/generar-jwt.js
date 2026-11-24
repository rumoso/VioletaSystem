
const jwt = require('jsonwebtoken');

const generarJWT = ( uid = '') =>{

        return new Promise((resolve, reject) =>{

            const payload = { uid };

            jwt.sign( payload, process.env.SECRETPRIVATEKEY, {
                expiresIn: '3d' // 3 días: evita que la sesión venza a media jornada
            }, ( err, token ) => {
                if(err){
                    console.log(err);
                    reject('No se pudo generar el token');
                }else{
                    resolve( token );
                }
            });

        });

}

module.exports ={
    generarJWT
}