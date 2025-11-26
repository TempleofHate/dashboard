import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';

import rotaAuth from './rotas/auth.js';
import rotaTransacoes from './rotas/transacoes.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(bodyParser.json());

// rotas
app.use('/api/auth', rotaAuth);
app.use('/api/transacoes', rotaTransacoes);

// rota simples
app.get('/', (req, res) => res.json({ mensagem: 'API Dashboard Financeiro funcionando' }));

const porta = process.env.PORT || 3000;
app.listen(porta, () => console.log(`Servidor rodando na porta ${porta}`));
