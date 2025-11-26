import express from 'express';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import jwt from 'jsonwebtoken';

const router = express.Router();

async function abrirBanco() {
  return open({ filename: './banco.db', driver: sqlite3.Database });
}

// criar tabela de transacoes (se ainda não existir)
// associa cada transação a um usuario_id
(async () => {
  const db = await abrirBanco();
  await db.exec(`
    CREATE TABLE IF NOT EXISTS transacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER,
      tipo TEXT,
      descricao TEXT,
      categoria TEXT,
      valor REAL,
      data TEXT,
      criado_em TEXT,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    )
  `);
})();

/* Verificar token JWT */
async function verificarToken(req, res, next) {
  const cab = req.headers['authorization'];
  if (!cab) return res.status(401).json({ erro: 'Token não enviado.' });

  const [tipo, token] = cab.split(' ');
  if (tipo !== 'Bearer' || !token) return res.status(401).json({ erro: 'Formato do token inválido.' });

  const segredo = process.env.JWT_SECRET || 'troque_esse_segredo';
  try {
    const payload = jwt.verify(token, segredo);
    req.usuario = payload; // { id, email, nome }
    next();
  } catch (err) {
    return res.status(401).json({ erro: 'Token inválido ou expirado.' });
  }
}

/* LISTAR transações do usuário (opcional filtrar por mês/ano) */
router.get('/', verificarToken, async (req, res) => {
  const db = await abrirBanco();
  const usuarioId = req.usuario.id;

  const { mes, ano } = req.query; // ex: ?mes=11&ano=2025
  let sql = 'SELECT * FROM transacoes WHERE usuario_id = ?';
  const params = [usuarioId];

  if (mes && ano) {
    // Filtra pelo mês e ano da coluna data (YYYY-MM-DD)
    sql += " AND strftime('%m', data) = ? AND strftime('%Y', data) = ?";
    params.push(String(mes).padStart(2, '0'), String(ano));
  }

  sql += ' ORDER BY data DESC, id DESC';
  const linhas = await db.all(sql, params);
  res.json(linhas);
});

/* CRIAR transacao (body: tipo, descricao, categoria, valor, data opcional) */
router.post('/', verificarToken, async (req, res) => {
  const db = await abrirBanco();
  const usuarioId = req.usuario.id;
  const { tipo, descricao, categoria = 'Outros', valor, data } = req.body;

  if (!tipo || !valor) return res.status(400).json({ erro: 'Tipo e valor são obrigatórios.' });

  const dataISO = data || new Date().toISOString().slice(0,10); // YYYY-MM-DD

  await db.run(
    'INSERT INTO transacoes (usuario_id, tipo, descricao, categoria, valor, data, criado_em) VALUES (?, ?, ?, ?, ?, ?, datetime("now"))',
    [usuarioId, tipo, descricao || '', categoria, valor, dataISO]
  );

  res.json({ mensagem: 'Transação cadastrada.' });
});

/* DELETAR transacao por id (verifica pertence ao usuário) */
router.delete('/:id', verificarToken, async (req, res) => {
  const db = await abrirBanco();
  const usuarioId = req.usuario.id;
  const id = req.params.id;

  // opcional: verificar que pertence antes de deletar
  const t = await db.get('SELECT usuario_id FROM transacoes WHERE id = ?', [id]);
  if (!t) return res.status(404).json({ erro: 'Transação não encontrada.' });
  if (t.usuario_id !== usuarioId) return res.status(403).json({ erro: 'Não autorizado.' });

  await db.run('DELETE FROM transacoes WHERE id = ?', [id]);
  res.json({ mensagem: 'Transação removida.' });
});

/* ROTA: resumo /relatorio (opcional) - retorna indicadores e dados por categoria/dia */
router.get('/relatorio/resumo', verificarToken, async (req, res) => {
  const db = await abrirBanco();
  const usuarioId = req.usuario.id;
  const { mes, ano } = req.query;

  let sqlBase = 'SELECT * FROM transacoes WHERE usuario_id = ?';
  const params = [usuarioId];

  if (mes && ano) {
    sqlBase += " AND strftime('%m', data) = ? AND strftime('%Y', data) = ?";
    params.push(String(mes).padStart(2,'0'), String(ano));
  }

  const linhas = await db.all(sqlBase, params);

  let totalReceita = 0, totalDespesa = 0;
  const porCategoria = {};

  linhas.forEach(t => {
    if (t.tipo === 'ganho' || t.tipo === 'receita') totalReceita += t.valor;
    else totalDespesa += t.valor;

    const cat = t.categoria || 'Outros';
    if (!porCategoria[cat]) porCategoria[cat] = 0;
    porCategoria[cat] += Math.abs(t.valor);
  });

  res.json({
    receita: totalReceita,
    despesa: totalDespesa,
    saldo: totalReceita - totalDespesa,
    totalTransacoes: linhas.length,
    porCategoria
  });
});

export default router;
