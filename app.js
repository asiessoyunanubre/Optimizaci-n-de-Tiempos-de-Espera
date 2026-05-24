/**
 * app.js
 * Controlador principal de la UI del Simulador M/M/s
 */

'use strict';

/* ══════════════════════════════════════════════════
   ESTADO GLOBAL
══════════════════════════════════════════════════ */
let lastSimResult  = null;
let lastSimParams  = null;
let lastTheoretic  = null;
let isRunning      = false;

/* ══════════════════════════════════════════════════
   REFERENCIAS DOM
══════════════════════════════════════════════════ */
const $ = id => document.getElementById(id);

const inputs = {
  lambda:   $('p-lambda'),
  mu:       $('p-mu'),
  servers:  $('p-servers'),
  arrivals: $('p-arrivals'),
  seed:     $('p-seed'),
  lR: $('p-lambda-range'),
  mR: $('p-mu-range'),
  sR: $('p-servers-range'),
  aR: $('p-arrivals-range'),
};

/* ══════════════════════════════════════════════════
   SINCRONIZAR SLIDERS ↔ NÚMEROS
══════════════════════════════════════════════════ */
function syncSliders() {
  const pairs = [
    [inputs.lR, inputs.lambda],
    [inputs.mR, inputs.mu],
    [inputs.sR, inputs.servers],
    [inputs.aR, inputs.arrivals],
  ];
  pairs.forEach(([slider, num]) => {
    slider.addEventListener('input', () => {
      num.value = slider.value;
      updateLiveMetrics();
    });
    num.addEventListener('input', () => {
      slider.value = num.value;
      updateLiveMetrics();
    });
  });
}

/* ══════════════════════════════════════════════════
   LEER PARÁMETROS
══════════════════════════════════════════════════ */
function getParams() {
  return {
    lambda:   parseFloat(inputs.lambda.value)   || 3,
    mu:       parseFloat(inputs.mu.value)        || 2,
    servers:  parseInt(inputs.servers.value)     || 2,
    arrivals: parseInt(inputs.arrivals.value)    || 1000,
    seed:     parseInt($('p-seed').value)        || 42,
  };
}

/* ══════════════════════════════════════════════════
   MÉTRICAS TEÓRICAS EN VIVO (antes de simular)
══════════════════════════════════════════════════ */
function updateLiveMetrics() {
  const { lambda, mu, servers } = getParams();
  const t = SimEngine.theoreticMMs(lambda, mu, servers);

  // Hero stats
  $('hs-lambda').textContent = lambda;
  $('hs-mu').textContent     = mu;
  $('hs-servers').textContent = servers;
  $('hs-rho').textContent    = t.rho.toFixed(3);

  // Mostrar advertencia de inestabilidad
  const warn = $('stabilityWarn');
  if (!t.stable) {
    warn.style.display = 'block';
    warn.querySelector('strong').textContent = `inestable`;
    warn.innerHTML = `⚠️ Sistema <strong>inestable</strong>: ρ = ${t.rho.toFixed(3)} ≥ 1. La cola crecerá indefinidamente.`;
    setMetric('mc-rho', (t.rho * 100).toFixed(1) + '%', 'danger');
    ['mc-lq','mc-l','mc-wq','mc-w','mc-p0'].forEach(id => setMetric(id, '∞'));
    return;
  }
  warn.style.display = 'none';

  // Actualizar tarjetas de métricas
  setMetric('mc-rho',  (t.rho * 100).toFixed(2) + '%',  t.rho > 0.8 ? 'warn' : 'ok');
  setMetric('mc-lq',   t.Lq.toFixed(3));
  setMetric('mc-l',    t.L.toFixed(3));
  setMetric('mc-wq',   t.Wq.toFixed(4));
  setMetric('mc-w',    t.W.toFixed(4));
  setMetric('mc-p0',   (t.P0 * 100).toFixed(2) + '%');

  lastTheoretic = t;

  // Actualizar análisis de servidores (gráficas teóricas)
  const analysis = SimEngine.analyzeServers(lambda, mu, 1, Math.min(servers + 5, 15));
  SimCharts.drawUtilizationChart(analysis);
  SimCharts.drawWqServersChart(analysis);
}

function setMetric(cardId, value, status) {
  const card = $(cardId);
  if (!card) return;
  const valEl = card.querySelector('.metric-value');
  valEl.textContent = value;
  // Color según estado
  valEl.style.color = status === 'warn' ? '#f59e0b'
                    : status === 'danger' ? '#ef4444'
                    : '#00e5ff';
  // Animación de actualización
  card.classList.remove('updated');
  void card.offsetWidth;
  card.classList.add('updated');
}

/* ══════════════════════════════════════════════════
   EJECUTAR SIMULACIÓN
══════════════════════════════════════════════════ */
async function runSimulation() {
  if (isRunning) return;
  const params = getParams();
  const { lambda, mu, servers } = params;

  // Verificar estabilidad
  const rho = lambda / (servers * mu);
  if (rho >= 1) {
    alert(`Sistema inestable (ρ = ${rho.toFixed(3)} ≥ 1). Aumenta servidores o reduce λ.`);
    return;
  }

  isRunning = true;
  const btn = $('btnRun');
  btn.disabled = true;
  btn.innerHTML = '<span class="btn-run-icon">⏳</span> Simulando...';

  // Mostrar barra de progreso
  const progressWrap = $('progressWrap');
  const progressFill = $('progressFill');
  const progressLabel = $('progressLabel');
  progressWrap.style.display = 'block';
  progressFill.style.width = '0%';
  progressLabel.textContent = 'Inicializando...';

  // Dar tiempo al navegador para renderizar
  await sleep(30);

  const simCfg = {
    lambda:      params.lambda,
    mu:          params.mu,
    servers:     params.servers,
    maxArrivals: params.arrivals,
    seed:        params.seed,
    onProgress: (p) => {
      progressFill.style.width = (p * 100).toFixed(0) + '%';
      progressLabel.textContent = `Simulando... ${(p * 100).toFixed(0)}% (${Math.floor(p * params.arrivals)} llegadas)`;
    },
  };

  // Ejecutar en chunks para no bloquear UI
  let result;
  try {
    result = await runAsync(() => SimEngine.simulate(simCfg));
  } catch (e) {
    console.error('Simulation error:', e);
    alert('Error en simulación: ' + e.message);
    resetBtn();
    return;
  }

  lastSimResult = result;
  lastSimParams = params;

  // Métricas simuladas
  setMetric('mc-rho', (result.rho_sim * 100).toFixed(2) + '%', result.rho_sim > 0.8 ? 'warn' : 'ok');
  setMetric('mc-lq',  result.Lq_sim.toFixed(3));
  setMetric('mc-l',   result.L_sim.toFixed(3));
  setMetric('mc-wq',  result.Wq_sim.toFixed(4));
  setMetric('mc-w',   result.W_sim.toFixed(4));

  // Tabla de comparación
  showComparison(result, lastTheoretic);

  // Gráficas
  SimCharts.drawQueueTimeline(result.queueSamples);
  SimCharts.drawWaitHistogram(result.waitHist);

  // Análisis de servidores
  const analysis = SimEngine.analyzeServers(params.lambda, params.mu, 1, Math.min(params.servers + 6, 15));
  SimCharts.drawUtilizationChart(analysis);
  SimCharts.drawWqServersChart(analysis);

  // Habilitar exportación
  $('btnExport').disabled = false;

  progressLabel.textContent = `✅ Completado — ${result.totalArrivals} llegadas simuladas en t=${result.simTime.toFixed(2)}`;

  resetBtn();
  isRunning = false;

  // Scroll a resultados
  document.getElementById('resultados').scrollIntoView({ behavior: 'smooth' });
}

function showComparison(sim, th) {
  if (!th || !th.stable) return;
  const block = $('comparisonBlock');
  const body  = $('cmpBody');
  block.style.display = 'block';

  const rows = [
    { name: 'Utilización (ρ)', t: th.rho,  s: sim.rho_sim, fmt: v => (v*100).toFixed(2)+'%' },
    { name: 'Clientes en cola (Lq)', t: th.Lq, s: sim.Lq_sim, fmt: v => v.toFixed(3) },
    { name: 'Clientes en sistema (L)',t: th.L,  s: sim.L_sim,  fmt: v => v.toFixed(3) },
    { name: 'Tiempo en cola (Wq)',    t: th.Wq, s: sim.Wq_sim, fmt: v => v.toFixed(4) },
    { name: 'Tiempo en sistema (W)',  t: th.W,  s: sim.W_sim,  fmt: v => v.toFixed(4) },
  ];

  body.innerHTML = rows.map(r => {
    const err = Math.abs((r.s - r.t) / r.t) * 100;
    const cls = err < 5 ? 'err-ok' : err < 15 ? 'err-warn' : 'err-bad';
    return `<tr>
      <td>${r.name}</td>
      <td>${r.fmt(r.t)}</td>
      <td>${r.fmt(r.s)}</td>
      <td class="${cls}">${err.toFixed(1)}%</td>
    </tr>`;
  }).join('');
}

/* ══════════════════════════════════════════════════
   EXPORTAR CSV
══════════════════════════════════════════════════ */
function exportCSV() {
  if (!lastSimResult || !lastSimParams) return;
  const p = lastSimParams;
  const r = lastSimResult;
  const t = lastTheoretic;

  const rows = [
    ['Parámetro', 'Valor'],
    ['lambda (λ)', p.lambda],
    ['mu (μ)', p.mu],
    ['servidores (s)', p.servers],
    ['llegadas simuladas', p.arrivals],
    ['semilla', p.seed],
    ['', ''],
    ['Métrica', 'Teórico', 'Simulado', 'Error (%)'],
    metricRow('Utilización ρ', t?.rho, r.rho_sim),
    metricRow('Lq (cola)', t?.Lq, r.Lq_sim),
    metricRow('L (sistema)', t?.L, r.L_sim),
    metricRow('Wq (espera)', t?.Wq, r.Wq_sim),
    metricRow('W (sistema)', t?.W, r.W_sim),
    ['', ''],
    ['Tiempo simulado', r.simTime.toFixed(4)],
    ['Total llegadas', r.totalArrivals],
  ];

  const csv = rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `simulacion_mms_λ${p.lambda}_μ${p.mu}_s${p.servers}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function metricRow(name, teorico, simulado) {
  if (teorico == null) return [name, 'N/A', simulado?.toFixed(4) || 'N/A', 'N/A'];
  const err = Math.abs((simulado - teorico) / teorico * 100).toFixed(2);
  return [name, teorico.toFixed(4), simulado.toFixed(4), err + '%'];
}

/* ══════════════════════════════════════════════════
   UTILIDADES
══════════════════════════════════════════════════ */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Ejecutar función pesada sin bloquear el hilo principal (macro-task)
function runAsync(fn) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try { resolve(fn()); }
      catch(e) { reject(e); }
    }, 16);
  });
}

function resetBtn() {
  const btn = $('btnRun');
  btn.disabled = false;
  btn.innerHTML = '<span class="btn-run-icon">▶</span> Ejecutar simulación';
  isRunning = false;
}

/* ══════════════════════════════════════════════════
   NAVBAR (scroll + hamburger)
══════════════════════════════════════════════════ */
function initNavbar() {
  const navbar = $('navbar');
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 40);
  });
  $('hamburger').addEventListener('click', () => {
    $('navMobile').classList.toggle('open');
  });
  // Cerrar al hacer click en enlace
  document.querySelectorAll('.nav-mobile a').forEach(a => {
    a.addEventListener('click', () => $('navMobile').classList.remove('open'));
  });
}

/* ══════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  syncSliders();
  initNavbar();
  updateLiveMetrics();
  SimCharts.initHeroCanvas();

  $('btnRun').addEventListener('click', runSimulation);
  $('btnExport').addEventListener('click', exportCSV);

  // Disparar primera actualización de gráficas teóricas
  setTimeout(updateLiveMetrics, 200);
});
