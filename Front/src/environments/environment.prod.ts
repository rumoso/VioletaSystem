export const environment = {
    production: true,

    appName: 'Violeta Sistem',
    iconApp: 'assets/img/icons/VioletaIcon.png',

    // OFICINA GUAMUCHIL. Por https (proxy de Instalaciones/https) la API
    // se pide al mismo origen: el proxy manda /api y /uploads al Back. Por
    // http sigue yendo directo al puerto del Back, así las PCs que aún
    // entran por http://192.168.1.2:8089 no se rompen mientras se cambian.
    baseUrl: window.location.protocol === 'https:' ? window.location.origin : 'http://192.168.1.2:8092',

    appMain: 'VioletaSistem',

    idSucursal: 1
  };
