const { Sequelize } = require('sequelize');
const mysql = require('mysql2/promise');

// Log de consultas (analisis/047): Sequelize escribía CADA consulta a la
// consola. Ahora solo con SQL_LOG=1 en el .env (para diagnosticar).
const fn_logging = process.env.SQL_LOG === '1' ? console.log : false;

// Conexiones de la conexión compartida. El tope por defecto de Sequelize es
// 5 y el panel del director lanza unas 20 consultas en paralelo: se
// formaban en fila.
const oPool = { max: 20, min: 2, idle: 10000, acquire: 30000 };

const dbConnection = new Sequelize(process.env.DATABASE, process.env.USERDB, process.env.PASSWORD, {
  host: process.env.SERVER,
  dialect: process.env.DATABASE_TYPE,
  define: { freezeTableName: true },
  port: process.env.PORT_SQL,
  logging: fn_logging,
  pool: oPool
});

const createConexion = async() => {

  const dbConnection = new Sequelize(process.env.DATABASE, process.env.USERDB, process.env.PASSWORD, {
    host: process.env.SERVER,
    dialect: process.env.DATABASE_TYPE,
    define: { freezeTableName: true },
    port: process.env.PORT_SQL,
    logging: fn_logging
  });

  return dbConnection;
};

const dbConnectionLog = new Sequelize(process.env.DATABASE_LOG, process.env.USERDB, process.env.PASSWORD, {
  host: process.env.SERVER,
  dialect: process.env.DATABASE_TYPE,
  define: { freezeTableName: true },
  port: process.env.PORT_SQL,
  logging: fn_logging
});

const createConexionLog = async() => {

  const dbConnectionLog = new Sequelize(process.env.DATABASE_LOG, process.env.USERDB, process.env.PASSWORD, {
    host: process.env.SERVER,
    dialect: process.env.DATABASE_TYPE,
    define: { freezeTableName: true },
    port: process.env.PORT_SQL,
    logging: fn_logging
  });

  return dbConnectionLog;
};

const dbSPConnection = mysql.createPool({
  host: process.env.SERVER,
  user: process.env.USERDB,
  password: process.env.PASSWORD,
  database: process.env.DATABASE,
  port: process.env.PORT_SQL,
  waitForConnections: true,
  connectionLimit: 30,
  queueLimit: 0
});

module.exports={
  createConexion
  , dbConnection
  
  , createConexionLog
  , dbConnectionLog
  , dbSPConnection
}