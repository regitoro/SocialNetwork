const express = require('express');
const dotenv =require('dotenv');
const sequelize= require('./src/libs/sequelize');
const routerApi = require('./src/router');   // tu router/index.js

dotenv.config();


const app = express();

app.use(express.json());   // permite leer el JSON que envías


app.get('/', (req, res) => {
  res.send('esta es la api por defecto')
})

app.get('/version', (req, res) => {
  res.send('1.1.1')
})


routerApi(app);      // aquí se montan las tablas

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`)
})

try{
  sequelize.authenticate();
  console.log('Connection has been established successfully.');
} catch (error) {
  console.error('Unable to connect to the database:', error);
}
