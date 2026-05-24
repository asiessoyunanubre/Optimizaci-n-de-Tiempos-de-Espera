# 🟦 SimColas M/M/s — Simulador de Optimización de Tiempos de Espera

**Línea de investigación:** Modelado y Simulación de Sistemas  
**Repositorio:** [github.com/asiessoyunanubre/Rrubrica-corte2](https://github.com/asiessoyunanubre/Rrubrica-corte2)

---

## 📌 Descripción del Proyecto

Simulador estocástico de **eventos discretos** para sistemas de colas **M/M/s** (Markoviano-Markoviano con *s* servidores). El sistema modela el comportamiento de una cola con llegadas tipo Poisson y tiempos de servicio exponencialmente distribuidos, calculando métricas de desempeño tanto **teóricas** (fórmulas de Erlang-C) como **simuladas**.

---

## 🚀 Cómo ejecutar

No requiere instalación. Solo abre el archivo `index.html` en cualquier navegador moderno:

```bash
# Opción 1: abrir directamente
open index.html

# Opción 2: servidor local (recomendado)
npx serve .
# o
python3 -m http.server 8080
```

Luego visita `http://localhost:8080`

---

## 📂 Estructura del Proyecto

```
simulador-colas-mms/
├── index.html       ← Interfaz principal (HTML semántico)
├── style.css        ← Estilos (variables CSS, responsive)
├── simulator.js     ← Motor de simulación + cálculos teóricos M/M/s
├── charts.js        ← Módulo de gráficas (Chart.js 4.x)
├── app.js           ← Controlador de UI e interacciones
└── README.md        ← Este archivo
```

---

## ⚙️ Parámetros del Sistema

| Parámetro | Símbolo | Descripción |
|-----------|---------|-------------|
| Tasa de llegada | λ | Clientes por unidad de tiempo (distribución Poisson) |
| Tasa de servicio | μ | Clientes atendidos por servidor por unidad de tiempo |
| Número de servidores | s | Canales paralelos de atención |
| Llegadas a simular | N | Tamaño de la muestra de simulación |
| Semilla aleatoria | — | Para reproducibilidad de experimentos |

---

## 📊 Métricas Calculadas

| Métrica | Descripción | Fórmula |
|---------|-------------|---------|
| **ρ** | Factor de utilización | λ / (s · μ) |
| **P₀** | Probabilidad de sistema vacío | Erlang-C |
| **Lq** | Clientes promedio en cola | P₀ · (λ/μ)ˢ · ρ / (s! · (1-ρ)²) |
| **L** | Clientes promedio en sistema | Lq + λ/μ |
| **Wq** | Tiempo promedio en cola | Lq / λ |
| **W** | Tiempo promedio en sistema | Wq + 1/μ |

---

## 🧮 Fundamentos Teóricos

### Proceso de Llegada (Poisson)
Los tiempos entre llegadas siguen una distribución exponencial:
```
T_llegada ~ Exp(λ),  P(T > t) = e^{-λt}
```

### Tiempos de Servicio (Exponencial)
```
T_servicio ~ Exp(μ),  E[T] = 1/μ
```

### Condición de Estabilidad
El sistema es estable si y solo si:
```
ρ = λ / (s · μ) < 1
```

### Ley de Little
```
L = λ · W    →    Lq = λ · Wq
```

---

## 🔬 Implementación Técnica

### Motor de Simulación (`simulator.js`)
- **Generador RNG:** Mulberry32 con semilla configurable
- **Distribución exponencial:** Método de la transformada inversa `t = -ln(U) / rate`
- **Min-heap:** Para gestión eficiente de eventos futuros (O(log n))
- **Dos pasadas:** Acumuladores de área para métricas estadísticas + rastreo exacto de Wq

### Cálculos Teóricos
- **Erlang-C:** Fórmula exacta para P₀ con suma de serie hasta s-1
- **Análisis de sensibilidad:** Gráfica Wq vs número de servidores

---

## ✅ Requerimientos Funcionales Implementados

- [x] Configurar número de servidores (s)
- [x] Tiempos entre llegadas exponencialmente distribuidos (λ)
- [x] Reporte con tiempo promedio en cola (Wq) y utilización (ρ)
- [x] Comparación teórico vs simulado con % de error
- [x] Exportación de resultados a CSV
- [x] Análisis de sensibilidad: ρ y Wq vs número de servidores

## ✅ Requerimientos No Funcionales

- [x] **Precisión:** Convergencia a valores estables con N ≥ 1000 iteraciones
- [x] **Modularidad:** `simulator.js`, `charts.js`, `app.js` independientes
- [x] **Reproducibilidad:** Semilla aleatoria configurable

---

## 🛠️ Tecnologías Utilizadas

| Categoría | Herramienta |
|-----------|-------------|
| Lenguaje | JavaScript ES6+ |
| Interfaz | HTML5 + CSS3 |
| Gráficas | Chart.js 4.x |
| Tipografía | Google Fonts (Space Mono, Syne) |
| Control de Versiones | Git / GitHub |

---

## 📈 Ejemplo de Resultados

Con λ=3, μ=2, s=2:

| Métrica | Teórico | Simulado |
|---------|---------|---------|
| ρ | 75.00% | ~74.8% |
| Lq | 1.929 | ~1.91 |
| Wq | 0.643 | ~0.64 |
| W | 1.143 | ~1.14 |

---

## 👨‍💻 Autor

Proyecto de simulación — Modelado y Simulación de Sistemas  
[github.com/asiessoyunanubre/Rrubrica-corte2](https://github.com/asiessoyunanubre/Rrubrica-corte2)
