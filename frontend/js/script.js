/* app.js — frontend */
const API_BASE = 'http://localhost:3000/api'; // ajuste se fizer deploy
let token = localStorage.getItem('token') || null;
let usuario = JSON.parse(localStorage.getItem('usuario') || 'null');

const el = {
  usuarioArea: document.getElementById('usuario-area'),
  modalAuth: document.getElementById('modal-auth'),
  formLogin: document.getElementById('form-login'),
  formRegistro: document.getElementById('form-registro'),
  formTransacao: document.getElementById('form-transacao'),
  lista: document.getElementById('lista'),
  ganhos: document.getElementById('ganhos'),
  gastos: document.getElementById('gastos'),
  saldo: document.getElementById('saldo'),
  filtroMes: document.getElementById('filtro-mes'),
  filtroAno: document.getElementById('filtro-ano'),
  botaoFiltrar: document.getElementById('botao-filtrar'),
  grafLinhaEl: document.getElementById('graf-linha'),
  grafPizzaEl: document.getElementById('graf-pizza') || document.getElementById('graf-pizza')
};

// Inicial - mostrar login se sem token
function mostrarAreaUsuario() {
  if (token && usuario) {
    el.usuarioArea.innerHTML = `<span>Olá, ${usuario.nome}</span> <button id="btn-logout">Sair</button>`;
    document.getElementById('btn-logout').addEventListener('click', logout);
    el.modalAuth.style.display = 'none';
  } else {
    el.usuarioArea.innerHTML = `<button id="btn-entrar">Entrar / Registrar</button>`;
    document.getElementById('btn-entrar').addEventListener('click', () => el.modalAuth.style.display = 'flex');
    el.modalAuth.style.display = 'flex';
  }
}

/* Helpers de requisição com token */
async function requisitar(endpoint, metodo = 'GET', corpo = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const op = { method: metodo, headers };
  if (corpo) op.body = JSON.stringify(corpo);
  const resp = await fetch(`${API_BASE}${endpoint}`, op);
  if (resp.status === 401) {
    // token inválido -> logout forçado
    logout();
    throw new Error('Não autenticado.');
  }
  return resp.json();
}

/* LOGIN */
document.getElementById('form-login').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const senha = document.getElementById('login-senha').value;
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ email, senha })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.erro || 'Erro no login');
    token = data.token;
    usuario = data.usuario;
    localStorage.setItem('token', token);
    localStorage.setItem('usuario', JSON.stringify(usuario));
    mostrarAreaUsuario();
    carregarTudo();
  } catch (err) { console.error(err); alert('Erro ao conectar.'); }
});

/* REGISTRO */
document.getElementById('form-registro').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const nome = document.getElementById('reg-nome').value;
  const email = document.getElementById('reg-email').value;
  const senha = document.getElementById('reg-senha').value;
  try {
    const res = await fetch(`${API_BASE}/auth/registrar`, {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ nome, email, senha })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.erro || 'Erro no registro');
    alert('Registrado! Faça login agora.');
  } catch (err) { console.error(err); alert('Erro ao registrar.'); }
});

function logout() {
  token = null;
  usuario = null;
  localStorage.removeItem('token');
  localStorage.removeItem('usuario');
  mostrarAreaUsuario();
  renderLista([]);
  atualizarIndicadores(0,0);
}

/* CARREGAR transacoes e renderizar */
let graficoLinha = null;
let graficoPizza = null;

async function carregarTransacoes(mes=null, ano=null) {
  try {
    const qs = mes && ano ? `?mes=${mes}&ano=${ano}` : '';
    const dados = await requisitar(`/transacoes${qs}`);
    renderLista(dados);
    calcularETelaRelatorios(dados, mes, ano);
  } catch (err) { console.error(err); }
}

function renderLista(transacoes) {
  el.lista.innerHTML = '';
  let ganhos=0, gastos=0;
  transacoes.forEach(t=>{
    const tr = document.createElement('tr');
    const data = new Date(t.data+'T00:00:00').toLocaleDateString();
    tr.innerHTML = `
      <td>${data}</td>
      <td>${t.descricao}</td>
      <td>${t.categoria || ''}</td>
      <td>${t.tipo}</td>
      <td>R$ ${Number(t.valor).toFixed(2)}</td>
      <td><button class="btn-excluir" data-id="${t.id}">Excluir</button></td>
    `;
    el.lista.appendChild(tr);
    if (t.tipo === 'ganho') ganhos += Number(t.valor); else gastos += Number(t.valor);
  });
  atualizarIndicadores(ganhos,gastos);

  // liga evento de exclusão
  document.querySelectorAll('.btn-excluir').forEach(b=>{
    b.addEventListener('click', async (e)=>{
      const id = e.target.dataset.id;
      if (!confirm('Confirmar exclusão?')) return;
      await requisitar(`/transacoes/${id}`, 'DELETE');
      carregarTudo();
    });
  });
}

function atualizarIndicadores(ganhos, gastos) {
  el.ganhos.textContent = `R$ ${ganhos.toFixed(2)}`;
  el.gastos.textContent = `R$ ${gastos.toFixed(2)}`;
  el.saldo.textContent = `R$ ${(ganhos - gastos).toFixed(2)}`;
}

document.getElementById('form-transacao').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const tipo = document.getElementById('tipo').value;
  const descricao = document.getElementById('descricao').value;
  const categoria = document.getElementById('categoria').value || 'Outros';
  const valor = Number(document.getElementById('valor').value);
  const data = document.getElementById('data').value || new Date().toISOString().slice(0,10);

  await requisitar('/transacoes', 'POST', { tipo, descricao, categoria, valor, data });
  document.getElementById('form-transacao').reset();
  carregarTudo();
});

/* filtros mes/ano */
function popularMesAno() {
  const meses = [
    'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
    'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'
  ];
  const hoje = new Date();
  el.filtroMes.innerHTML = meses.map((m,i)=>`<option value="${i+1}" ${i+1===hoje.getMonth()+1?'selected':''}>${m}</option>`).join('');
  // anos baseados 2020..ano atual
  const anoAtual = hoje.getFullYear();
  const anos = [];
  for(let a=anoAtual; a>=2020; a--) anos.push(a);
  el.filtroAno.innerHTML = anos.map(a=>`<option value="${a}" ${a===anoAtual?'selected':''}>${a}</option>`).join('');
}

el.botaoFiltrar.addEventListener('click', ()=> {
  const mes = el.filtroMes.value;
  const ano = el.filtroAno.value;
  carregarTransacoes(mes,ano);
});

/* calcular dados para graficos */
function calcularETelaRelatorios(transacoes, mes, ano) {
  // agrupar por dia
  const dias = {};
  transacoes.forEach(t=>{
    const dia = new Date(t.data+'T00:00:00').getDate();
    if (!dias[dia]) dias[dia] = { ganho: 0, gasto: 0 };
    if (t.tipo === 'ganho') dias[dia].ganho += Number(t.valor);
    else dias[dia].gasto += Number(t.valor);
  });

  const diasOrdenados = Object.keys(dias).sort((a,b)=>a-b);
  const labels = diasOrdenados;
  const ganhosDia = labels.map(d => dias[d].ganho || 0);
  const gastosDia = labels.map(d => dias[d].gasto || 0);

  desenharGraficoLinha(labels, ganhosDia, gastosDia);

  // por categoria
  const mapaCat = {};
  transacoes.forEach(t=>{
    const c = t.categoria || 'Outros';
    mapaCat[c] = (mapaCat[c] || 0) + Math.abs(Number(t.valor));
  });
  const categorias = Object.keys(mapaCat);
  const valores = categorias.map(c=>mapaCat[c]);

  desenharGraficoPizza(categorias, valores);
}

function desenharGraficoLinha(labels, ganhos, gastos) {
  const ctx = document.getElementById('graf-linha').getContext('2d');
  if (graficoLinha) graficoLinha.destroy();
  graficoLinha = new Chart(ctx, {
    type:'line',
    data:{ labels, datasets:[
      { label:'Ganhos', data: ganhos, borderColor:'#10b981', fill:false, tension:0.3 },
      { label:'Gastos', data: gastos, borderColor:'#ef4444', fill:false, tension:0.3 }
    ]},
    options:{ responsive:true, plugins:{legend:{position:'top'}}}
  });
}

function desenharGraficoPizza(labels, data) {
  const ctx = document.getElementById('graf-pizza').getContext('2d');
  if (graficoPizza) graficoPizza.destroy();
  graficoPizza = new Chart(ctx, {
    type:'doughnut',
    data:{ labels, datasets:[{ data, backgroundColor:[
      '#2563eb','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4'
    ]}]},
    options:{ responsive:true, plugins:{legend:{position:'right'}}}
  });
}

/* carregar tudo */
function carregarTudo() {
  if (!token) {
    mostrarAreaUsuario();
    return;
  }
  mostrarAreaUsuario();
  popularMesAno();
  const mes = el.filtroMes.value;
  const ano = el.filtroAno.value;
  carregarTransacoes(mes, ano);
}

/* inicial */
document.addEventListener('DOMContentLoaded', carregarTudo);
