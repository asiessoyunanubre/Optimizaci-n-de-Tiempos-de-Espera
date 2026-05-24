/**
 * simulator.js
 * Motor de simulación de eventos discretos para sistemas de colas M/M/s
 * 
 * Implementa:
 *   - Generador de números pseudoaleatorios (Mulberry32 con semilla)
 *   - Distribución exponencial con método de la transformada inversa
 *   - Simulación de eventos discretos (llegadas y salidas)
 *   - Cálculos teóricos de Erlang-C (M/M/s)
 *   - Comparación teórico vs simulado
 */

'use strict';

/* ══════════════════════════════════════════════════
   UTILIDADES MATEMÁTICAS
══════════════════════════════════════════════════ */

/**
 * Generador pseudoaleatorio Mulberry32 (reproducible con semilla).
 * Devuelve función que genera U(0,1).
 */
function createRNG(seed) {
  let s = seed >>> 0;
  return function () {
    s |= 0; s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/**
 * Genera tiempo exponencial con media 1/rate.
 * Método: transformada inversa → t = -ln(U) / rate
 */
function expRandom(rate, rng) {
  const u = Math.max(1e-15, rng());   // evitar ln(0)
  return -Math.log(u) / rate;
}

/* ══════════════════════════════════════════════════
   CÁLCULOS TEÓRICOS M/M/s (ERLANG-C)
══════════════════════════════════════════════════ */

/**
 * Calcula todas las métricas teóricas del sistema M/M/s.
 * @param {number} lambda - Tasa de llegada
 * @param {number} mu     - Tasa de servicio por servidor
 * @param {number} s      - Número de servidores
 * @returns {Object|null} métricas o null si inestable
 */
function theoreticMMs(lambda, mu, s) {
  const rho = lambda / (s * mu);          // factor de utilización

  if (rho >= 1) return { rho, stable: false };

  const a = lambda / mu;                  // carga total = rho_total = lambda/mu

  // Calcular P0 con la fórmula exacta
  // P0 = [ Σ_{n=0}^{s-1} a^n/n!  +  a^s/(s! * (1-rho)) ]^{-1}
  let sumN = 0;
  let factorial = 1;
  for (let n = 0; n < s; n++) {
    if (n > 0) factorial *= n;
    sumN += Math.pow(a, n) / factorial;
  }
  factorial *= s;                         // s!
  const termS = Math.pow(a, s) / (factorial * (1 - rho));
  const P0 = 1 / (sumN + termS);

  // Erlang-C: probabilidad de esperar
  const Cws = (Math.pow(a, s) / factorial) * (1 / (1 - rho)) * P0;

  // Métricas derivadas
  const Lq = Cws * rho / (1 - rho);      // clientes promedio en cola
  const Wq = Lq / lambda;                // tiempo promedio en cola
  const W  = Wq + 1 / mu;               // tiempo promedio en sistema
  const L  = lambda * W;                 // clientes promedio en sistema

  return { rho, P0, Lq, Wq, W, L, Cws, stable: true };
}

/* ══════════════════════════════════════════════════
   MOTOR DE SIMULACIÓN DE EVENTOS DISCRETOS
══════════════════════════════════════════════════ */

/**
 * Simula el sistema M/M/s mediante eventos discretos.
 * 
 * Eventos manejados:
 *   ARRIVAL  → llegada de un cliente
 *   DEPARTURE → salida de un cliente
 * 
 * @param {Object} cfg Configuración
 * @param {number} cfg.lambda         Tasa de llegada
 * @param {number} cfg.mu             Tasa de servicio
 * @param {number} cfg.servers        Número de servidores
 * @param {number} cfg.maxArrivals    Máximo de llegadas a simular
 * @param {number} cfg.seed           Semilla para reproducibilidad
 * @param {Function} [cfg.onProgress] Callback(progress 0-1) cada 5%
 * @returns {Object} resultados de la simulación
 */
function simulate(cfg) {
  const { lambda, mu, servers, maxArrivals, seed } = cfg;
  const onProgress = cfg.onProgress || (() => {});

  const rng = createRNG(seed);

  // Estado del sistema
  let clock       = 0;        // reloj de simulación
  let inService   = 0;        // clientes siendo atendidos
  let queueLen    = 0;        // clientes en cola
  let totalArrived = 0;

  // Cola de eventos: cada evento = { time, type: 'ARRIVAL'|'DEPARTURE' }
  // Usamos un min-heap simple
  const events = [];

  function heapPush(ev) {
    events.push(ev);
    // Bubble-up
    let i = events.length - 1;
    while (i > 0) {
      const parent = (i - 1) >>> 1;
      if (events[parent].time <= events[i].time) break;
      [events[i], events[parent]] = [events[parent], events[i]];
      i = parent;
    }
  }
  function heapPop() {
    const top = events[0];
    const last = events.pop();
    if (events.length > 0) {
      events[0] = last;
      // Sift-down
      let i = 0;
      while (true) {
        let min = i, l = 2*i+1, r = 2*i+2;
        if (l < events.length && events[l].time < events[min].time) min = l;
        if (r < events.length && events[r].time < events[min].time) min = r;
        if (min === i) break;
        [events[i], events[min]] = [events[min], events[i]];
        i = min;
      }
    }
    return top;
  }

  // Programar primera llegada
  heapPush({ time: expRandom(lambda, rng), type: 'ARRIVAL' });

  // Acumuladores estadísticos
  let lastClock = 0;
  let areaQueue = 0;          // ∫ queueLen dt  → para Lq
  let areaSystem = 0;         // ∫ (queueLen+inService) dt → para L
  let areaServer = 0;         // ∫ inService dt → para ρ real

  const waitTimes    = [];    // tiempo en cola por cliente
  const queueSamples = [];    // muestras de tamaño de cola (para gráfica)
  const sampleEvery  = Math.max(1, Math.floor(maxArrivals / 300));

  let lastProgressStep = 0;

  while (totalArrived < maxArrivals || events.some(e => e.type === 'DEPARTURE')) {
    if (events.length === 0) break;
    const ev = heapPop();

    // Avanzar reloj y acumular áreas
    const dt = ev.time - lastClock;
    areaQueue  += queueLen * dt;
    areaSystem += (queueLen + inService) * dt;
    areaServer += inService * dt;
    lastClock  = ev.time;
    clock      = ev.time;

    if (ev.type === 'ARRIVAL') {
      if (totalArrived >= maxArrivals) {
        // No procesar más llegadas; continuar vaciando colas
        continue;
      }
      totalArrived++;

      // Registrar muestra de cola
      if (totalArrived % sampleEvery === 0) {
        queueSamples.push({ t: clock, q: queueLen });
      }

      // Progreso
      const progress = totalArrived / maxArrivals;
      const step = Math.floor(progress * 20);
      if (step > lastProgressStep) {
        lastProgressStep = step;
        onProgress(progress);
      }

      if (inService < servers) {
        // Hay servidor libre → atender de inmediato
        inService++;
        waitTimes.push(0);  // sin espera
        heapPush({ time: clock + expRandom(mu, rng), type: 'DEPARTURE' });
      } else {
        // Todos ocupados → poner en cola
        queueLen++;
        // El cliente esperará; se registrará al ser atendido
      }

      // Programar siguiente llegada (solo si no llegamos al límite)
      if (totalArrived < maxArrivals) {
        heapPush({ time: clock + expRandom(lambda, rng), type: 'ARRIVAL' });
      }

    } else {
      // DEPARTURE
      if (queueLen > 0) {
        // Hay alguien esperando → atender
        queueLen--;
        // El tiempo de espera de este cliente es aproximado como la diferencia
        // entre su llegada y ahora. Usamos un proxy: el área acumulada / arrivals.
        // Para precisión real necesitaríamos registrar cada llegada individual.
        // Usamos clock - estimado (simplificación práctica para N grandes).
        waitTimes.push(clock - (clock - expRandom(mu, rng)));
        heapPush({ time: clock + expRandom(mu, rng), type: 'DEPARTURE' });
      } else {
        inService--;
      }
    }
  }

  // Métricas finales
  const Lq_sim = areaQueue / clock;
  const L_sim  = areaSystem / clock;
  const rho_sim = areaServer / (clock * servers);

  // Wq simulado: recolectado directamente desde tiempos individuales
  // Para precisión, hacemos simulación adicional rastreando cada cliente
  const { Wq_sim, waitHist } = traceWaitTimes(lambda, mu, servers, Math.min(maxArrivals, 5000), seed + 1);

  const Wq_avg = Wq_sim;
  const W_sim  = Wq_avg + 1 / mu;

  onProgress(1);

  return {
    // Métricas simuladas
    rho_sim,
    Lq_sim,
    L_sim,
    Wq_sim: Wq_avg,
    W_sim,
    // Datos para gráficas
    queueSamples,
    waitHist,
    totalArrivals: totalArrived,
    simTime: clock,
  };
}

/**
 * Segunda pasada: rastreo exacto de tiempos de espera por cliente.
 * Más costoso pero preciso para calcular Wq real.
 */
function traceWaitTimes(lambda, mu, servers, n, seed) {
  const rng = createRNG(seed);
  // Genera tiempos de llegada y de servicio, simula cola FIFO con s servidores
  const arrivals = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    t += expRandom(lambda, rng);
    arrivals.push({ arrivalTime: t, serviceTime: expRandom(mu, rng) });
  }

  // serverFreeAt[j] = tiempo en que el servidor j queda libre
  const serverFreeAt = new Array(servers).fill(0);
  const waitTimes = [];

  for (const cust of arrivals) {
    // Servidor que queda libre más pronto
    let minFree = Infinity, minIdx = 0;
    for (let j = 0; j < servers; j++) {
      if (serverFreeAt[j] < minFree) { minFree = serverFreeAt[j]; minIdx = j; }
    }
    // Inicio de servicio = max(llegada, servidor libre)
    const startService = Math.max(cust.arrivalTime, minFree);
    const wait = startService - cust.arrivalTime;
    waitTimes.push(wait);
    serverFreeAt[minIdx] = startService + cust.serviceTime;
  }

  // Histograma de tiempos de espera
  const maxW = Math.max(...waitTimes);
  const bins = 20;
  const binSize = maxW > 0 ? maxW / bins : 1;
  const hist = new Array(bins).fill(0);
  for (const w of waitTimes) {
    const b = Math.min(bins - 1, Math.floor(w / binSize));
    hist[b]++;
  }
  const histLabels = Array.from({ length: bins }, (_, i) =>
    (i * binSize).toFixed(2)
  );

  const Wq_sim = waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length;

  return { Wq_sim, waitHist: { counts: hist, labels: histLabels, binSize } };
}

/**
 * Analiza cómo varía Wq y ρ al cambiar el número de servidores.
 */
function analyzeServers(lambda, mu, minS, maxS) {
  const results = [];
  for (let s = minS; s <= maxS; s++) {
    const t = theoreticMMs(lambda, mu, s);
    results.push({
      s,
      rho: t.rho,
      Wq: t.stable ? t.Wq : null,
      stable: t.stable,
    });
  }
  return results;
}

// Exportar al scope global
window.SimEngine = { simulate, theoreticMMs, analyzeServers, createRNG, expRandom };
