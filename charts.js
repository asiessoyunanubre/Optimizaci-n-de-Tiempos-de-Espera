/**
 * charts.js
 * Módulo de visualización para el simulador M/M/s
 * Usa Chart.js 4.x
 */

'use strict';

const COLORS = {
  accent:  '#00e5ff',
  accent2: '#7c3aed',
  accent3: '#10b981',
  warn:    '#f59e0b',
  danger:  '#ef4444',
  grid:    'rgba(31,37,53,0.8)',
  text:    '#64748b',
};

const BASE_OPTIONS = {
  responsive: true,
  maintainAspectRatio: true,
  plugins: {
    legend: { labels: { color: COLORS.text, font: { family: 'Space Mono', size: 11 } } },
    tooltip: {
      backgroundColor: '#111827',
      borderColor: '#1f2535',
      borderWidth: 1,
      titleColor: '#e2e8f0',
      bodyColor: '#94a3b8',
      titleFont: { family: 'Space Mono' },
      bodyFont: { family: 'Space Mono' },
    },
  },
  scales: {
    x: {
      ticks: { color: COLORS.text, font: { family: 'Space Mono', size: 10 } },
      grid:  { color: COLORS.grid },
    },
    y: {
      ticks: { color: COLORS.text, font: { family: 'Space Mono', size: 10 } },
      grid:  { color: COLORS.grid },
    },
  },
};

// Instancias de Chart.js (para destruirlas antes de redibujar)
const chartInstances = {};

function destroyChart(id) {
  if (chartInstances[id]) {
    chartInstances[id].destroy();
    delete chartInstances[id];
  }
}

/* ── Gráfica 1: Tamaño de cola en el tiempo ─────── */
function drawQueueTimeline(samples) {
  destroyChart('chartQueue');
  const ctx = document.getElementById('chartQueue').getContext('2d');

  // Submuestrear si hay muchos puntos
  const maxPts = 200;
  const step = Math.max(1, Math.floor(samples.length / maxPts));
  const pts = samples.filter((_, i) => i % step === 0);

  chartInstances['chartQueue'] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: pts.map(p => p.t.toFixed(1)),
      datasets: [{
        label: 'Clientes en cola',
        data: pts.map(p => p.q),
        borderColor: COLORS.accent,
        backgroundColor: 'rgba(0,229,255,0.08)',
        borderWidth: 1.5,
        pointRadius: 0,
        fill: true,
        tension: 0.2,
      }],
    },
    options: {
      ...BASE_OPTIONS,
      plugins: {
        ...BASE_OPTIONS.plugins,
        legend: { display: false },
      },
      scales: {
        ...BASE_OPTIONS.scales,
        x: { ...BASE_OPTIONS.scales.x, title: { display: true, text: 'Tiempo de simulación', color: COLORS.text, font: { family: 'Space Mono', size: 10 } } },
        y: { ...BASE_OPTIONS.scales.y, title: { display: true, text: 'N° clientes', color: COLORS.text, font: { family: 'Space Mono', size: 10 } }, beginAtZero: true },
      },
    },
  });
}

/* ── Gráfica 2: Histograma de tiempos de espera ─── */
function drawWaitHistogram(waitHist) {
  destroyChart('chartWait');
  const ctx = document.getElementById('chartWait').getContext('2d');

  chartInstances['chartWait'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: waitHist.labels.map(l => `${l}`),
      datasets: [{
        label: 'Frecuencia',
        data: waitHist.counts,
        backgroundColor: 'rgba(124,58,237,0.6)',
        borderColor: COLORS.accent2,
        borderWidth: 1,
      }],
    },
    options: {
      ...BASE_OPTIONS,
      plugins: {
        ...BASE_OPTIONS.plugins,
        legend: { display: false },
      },
      scales: {
        ...BASE_OPTIONS.scales,
        x: { ...BASE_OPTIONS.scales.x, title: { display: true, text: 'Tiempo de espera (Wq)', color: COLORS.text, font: { family: 'Space Mono', size: 10 } } },
        y: { ...BASE_OPTIONS.scales.y, title: { display: true, text: 'Frecuencia', color: COLORS.text, font: { family: 'Space Mono', size: 10 } }, beginAtZero: true },
      },
    },
  });
}

/* ── Gráfica 3: Utilización vs N° servidores ─────── */
function drawUtilizationChart(serverAnalysis) {
  destroyChart('chartUtil');
  const ctx = document.getElementById('chartUtil').getContext('2d');

  const labels = serverAnalysis.map(r => `s=${r.s}`);
  const rhos   = serverAnalysis.map(r => +(r.rho * 100).toFixed(2));
  const threshold = serverAnalysis.map(() => 100); // línea en ρ=1

  chartInstances['chartUtil'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Utilización ρ (%)',
          data: rhos,
          backgroundColor: rhos.map(v => v >= 100 ? 'rgba(239,68,68,0.6)' : 'rgba(16,185,129,0.6)'),
          borderColor: rhos.map(v => v >= 100 ? COLORS.danger : COLORS.accent3),
          borderWidth: 1,
        },
      ],
    },
    options: {
      ...BASE_OPTIONS,
      scales: {
        ...BASE_OPTIONS.scales,
        y: {
          ...BASE_OPTIONS.scales.y,
          max: Math.min(150, Math.max(...rhos) * 1.2),
          title: { display: true, text: 'ρ (%)', color: COLORS.text, font: { family: 'Space Mono', size: 10 } },
          beginAtZero: true,
        },
      },
    },
  });
}

/* ── Gráfica 4: Wq vs N° servidores ─────────────── */
function drawWqServersChart(serverAnalysis) {
  destroyChart('chartWqServers');
  const ctx = document.getElementById('chartWqServers').getContext('2d');

  const stableResults = serverAnalysis.filter(r => r.stable && r.Wq !== null);

  chartInstances['chartWqServers'] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: stableResults.map(r => `s=${r.s}`),
      datasets: [{
        label: 'Wq teórico',
        data: stableResults.map(r => +r.Wq.toFixed(4)),
        borderColor: COLORS.warn,
        backgroundColor: 'rgba(245,158,11,0.08)',
        borderWidth: 2,
        pointBackgroundColor: COLORS.warn,
        pointRadius: 4,
        fill: true,
        tension: 0.3,
      }],
    },
    options: {
      ...BASE_OPTIONS,
      scales: {
        ...BASE_OPTIONS.scales,
        x: { ...BASE_OPTIONS.scales.x, title: { display: true, text: 'N° servidores', color: COLORS.text, font: { family: 'Space Mono', size: 10 } } },
        y: { ...BASE_OPTIONS.scales.y, title: { display: true, text: 'Tiempo de espera promedio', color: COLORS.text, font: { family: 'Space Mono', size: 10 } }, beginAtZero: true },
      },
    },
  });
}

/* ── Animación del canvas hero ───────────────────── */
function initHeroCanvas() {
  const canvas = document.getElementById('heroCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const W = canvas.width;
  const H = canvas.height;

  // Nodos que representan clientes y servidores
  const SERVERS = 3;
  const serverX = W * 0.72;
  const serverYs = [H * 0.25, H * 0.5, H * 0.75];
  const queueX = W * 0.38;

  let particles = [];
  let frame = 0;

  function spawnParticle() {
    particles.push({
      x: 30, y: H * 0.5 + (Math.random() - 0.5) * 60,
      tx: queueX, ty: H * 0.5,
      vx: 0, vy: 0,
      state: 'toQueue', // toQueue → inQueue → toServer → done
      server: Math.floor(Math.random() * SERVERS),
      life: 0,
      maxLife: 120 + Math.random() * 80,
      size: 4 + Math.random() * 2,
      hue: Math.random() > 0.3 ? '#00e5ff' : '#7c3aed',
    });
  }

  function drawServer(x, y, busy) {
    ctx.save();
    ctx.strokeStyle = busy ? '#00e5ff' : '#1f2535';
    ctx.lineWidth = 2;
    ctx.shadowColor = busy ? '#00e5ff' : 'transparent';
    ctx.shadowBlur = busy ? 10 : 0;
    ctx.strokeRect(x - 22, y - 18, 44, 36);

    ctx.fillStyle = busy ? 'rgba(0,229,255,0.1)' : 'rgba(15,17,23,0.8)';
    ctx.fillRect(x - 22, y - 18, 44, 36);

    // Label
    ctx.fillStyle = busy ? '#00e5ff' : '#1f2535';
    ctx.font = '10px Space Mono';
    ctx.textAlign = 'center';
    ctx.fillText('SRV', x, y + 4);
    ctx.restore();
  }

  function drawQueue(len) {
    for (let i = 0; i < Math.min(len, 8); i++) {
      const qy = H * 0.5 - (i - Math.min(len,8)/2) * 18;
      ctx.save();
      ctx.fillStyle = 'rgba(0,229,255,0.3)';
      ctx.beginPath();
      ctx.arc(queueX - 40 + (i % 3) * 0, qy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  let busyServers = [false, false, false];
  let queueSize = 0;

  function update() {
    frame++;
    if (frame % 40 === 0) spawnParticle();

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life++;

      if (p.state === 'toQueue') {
        p.x += (p.tx - p.x) * 0.08;
        p.y += (p.ty - p.y) * 0.08;
        if (Math.abs(p.x - p.tx) < 4) {
          p.state = 'inQueue';
          queueSize = Math.min(8, queueSize + 1);
        }
      } else if (p.state === 'inQueue') {
        if (p.life > 40) {
          p.state = 'toServer';
          p.tx = serverX;
          p.ty = serverYs[p.server];
          if (queueSize > 0) queueSize--;
          busyServers[p.server] = true;
        }
      } else if (p.state === 'toServer') {
        p.x += (p.tx - p.x) * 0.06;
        p.y += (p.ty - p.y) * 0.06;
        if (Math.abs(p.x - p.tx) < 4) {
          p.state = 'done';
        }
      } else if (p.state === 'done') {
        p.x += 2.5;
        p.size *= 0.97;
        if (p.x > W - 10 || p.size < 0.5) {
          busyServers[p.server] = false;
          particles.splice(i, 1);
        }
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Fondo suave
    ctx.fillStyle = 'rgba(8,9,12,0.95)';
    ctx.fillRect(0, 0, W, H);

    // Grid sutil
    ctx.strokeStyle = 'rgba(31,37,53,0.4)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
    for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }

    // Línea de cola → servidores
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(31,37,53,0.8)';
    ctx.lineWidth = 1;
    for (let j = 0; j < SERVERS; j++) {
      ctx.beginPath();
      ctx.moveTo(queueX, H * 0.5);
      ctx.lineTo(serverX - 22, serverYs[j]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Fuente de llegadas
    ctx.fillStyle = '#1f2535';
    ctx.fillRect(10, H*0.5 - 20, 40, 40);
    ctx.fillStyle = '#64748b';
    ctx.font = '9px Space Mono';
    ctx.textAlign = 'center';
    ctx.fillText('λ', 30, H*0.5+3);

    // Cola visual
    ctx.strokeStyle = 'rgba(0,229,255,0.2)';
    ctx.strokeRect(queueX - 50, H*0.5 - 60, 36, 120);
    ctx.fillStyle = '#64748b';
    ctx.font = '9px Space Mono';
    ctx.fillText('COLA', queueX - 32, H*0.5 + 76);

    drawQueue(queueSize);

    // Servidores
    for (let j = 0; j < SERVERS; j++) {
      drawServer(serverX, serverYs[j], busyServers[j]);
    }

    // Partículas (clientes)
    for (const p of particles) {
      ctx.save();
      ctx.fillStyle = p.hue;
      ctx.shadowColor = p.hue;
      ctx.shadowBlur = 8;
      ctx.globalAlpha = Math.min(1, p.size / 4);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Etiqueta λ y μ
    ctx.fillStyle = '#64748b';
    ctx.font = '10px Space Mono';
    ctx.textAlign = 'left';
    ctx.fillText('λ → Llegadas (Poisson)', 14, H - 30);
    ctx.fillText('μ → Servicio (Exponencial)', 14, H - 14);
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }
  loop();
}

window.SimCharts = {
  drawQueueTimeline,
  drawWaitHistogram,
  drawUtilizationChart,
  drawWqServersChart,
  initHeroCanvas,
};
