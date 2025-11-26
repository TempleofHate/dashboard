import express from 'express';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const router = express.Router();

async function abrirBanco() {
  return open({ filename: './banco.db', driver: sqlite3.Database });
}

// criar tabela de usuários
(async () => {
  const db = await abrirBanco();
  await db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT,
      email TEXT UNIQUE,
      senha TEXT,
      criado_em TEXT
    )
  `);
})();

// ROTA: registro
router.post('/registrar', async (req, res) => {
  const { nome, email, senha } = req.body;
  if (!email || !senha) return res.status(400).json({ erro: 'Email e senha são obrigatórios.' });

  const db = await abrirBanco();

  const existente = await db.get('SELECT id FROM usuarios WHERE email = ?', [email]);
  if (existente) return res.status(409).json({ erro: 'Email já cadastrado.' });

  const saltRounds = 10;
  const senhaHash = await bcrypt.hash(senha, saltRounds);

  await db.run(
    'INSERT INTO usuarios (nome, email, senha, criado_em) VALUES (?, ?, ?, datetime("now"))',
    [nome || '', email, senhaHash]
  );

  res.json({ mensagem: 'Usuário registrado com sucesso.' });
});

// ROTA: login
router.post('/login', async (req, res) => {
  const { email, senha } = req.body;
  if (!email || !senha) return res.status(400).json({ erro: 'Email e senha são obrigatórios.' });

  const db = await abrirBanco();
  const usuario = await db.get('SELECT * FROM usuarios WHERE email = ?', [email]);
  if (!usuario) return res.status(401).json({ erro: 'Credenciais inválidas.' });

  const senhaValida = await bcrypt.compare(senha, usuario.senha);
  if (!senhaValida) return res.status(401).json({ erro: 'Credenciais inválidas.' });

  const segredo = process.env.JWT_SECRET || 'troque_esse_segredo';
  const expiracao = process.env.TOKEN_EXPIRY || '7d';

  const token = jwt.sign({ id: usuario.id, email: usuario.email, nome: usuario.nome }, segredo, { expiresIn: expiracao });

  res.json({ token, usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email } });
});

export default router;
