<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — Arranca tu Yarn Loop" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.en.md">English</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <b>Español</b> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bo.md">བོད་ཡིག</a> ·
  <a href="README.mn.md">Монгол</a> ·
  <a href="README.ug.md">ئۇيغۇرچە</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.th.md">ไทย</a> ·
  <a href="README.eo.md">Esperanto</a> ·
  <a href="README.tr.md">Türkçe</a>
</p>

<br/>

[![Versión](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=VERSI%C3%93N)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=VERIFICACI%C3%93N%20CI)](https://github.com/Yabuki0707/Yoop/actions)
[![Licencia](https://img.shields.io/badge/LICENCIA-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Impulsado por Pi](https://img.shields.io/badge/MOTOR-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Idiomas](https://img.shields.io/badge/IDIOMAS-17-6366F1?style=for-the-badge)](#siete-fortalezas-prácticas)

<br/>

[![⚡ Instalación en una línea](https://img.shields.io/badge/%E2%9A%A1_Instalaci%C3%B3n_en_una_l%C3%ADnea-F59E0B?style=for-the-badge&logoColor=black)](#-instalación-en-una-línea)
[![🔥 Por qué existe Yoop](https://img.shields.io/badge/%F0%9F%94%A5_Por_qu%C3%A9_Yoop-18181B?style=for-the-badge)](#-por-qué-existe-yoop)
[![🧱 Prompt de 6 capas](https://img.shields.io/badge/%F0%9F%A7%B1_Prompt_de_6_capas-18181B?style=for-the-badge)](#1-prompt-modular-de-6-capas-con-recarga-en-caliente-prompt)
[![🧠 Cadena de pensamiento nativa](https://img.shields.io/badge/%F0%9F%A7%A0_Pensamiento_nativo-18181B?style=for-the-badge)](#2-cadena-de-pensamiento-en-lengua-materna--think-clean-para-preservar-la-pureza-del-idioma)
[![🪝 Hooks](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks-18181B?style=for-the-badge)](#3-hooks-deterministas-de-ciclo-de-vida-hooks)
[![📦 Release v1.1.1](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.1.1-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)

<br/>

> **Agente de escritura independiente en terminal para creadores libres.**
> **Sin burocracia de aprobaciones, sin parásitos de lore que devoran el contexto, sin censura, mutilaciones ni sermones morales — para que no tengas que pasar diez años puliendo oficio antes de convertir las ideas y sueños de tu cabeza en tu mejor obra.**

</div>

---

## 🔥 ¿Por qué existe Yoop?

Tras escribir cientos de miles de palabras de novela con IA, descubres que casi todas las herramientas del mercado han caído en dos callejones sin salida:

| Dimensión | Webs comerciales de escritura con IA (fábrica de precocinados) | Pipelines pesados de código abierto (burocracia de oficina) | **Yoop (YarnLoop)** |
|---|---|---|---|
| **Flujo creativo** | Cientos de plantillas de «tres primeros capítulos de oro» que escupen texto prefabricado en serie | Obligan a pasar «9 puertas de aprobación; prohibido avanzar sin permiso» | **Cero flujo impuesto**: ármalo a medida según el género y la extensión |
| **Ambientación y contexto** | Recorte opaco en caja negra; amnesia en historias largas | Antes de escribir una línea te obligan a crear *worldbook*, contratos de personaje y bases de estado; **la polilla del lore se come el contexto** | **El autor manda en la historia**: el trasfondo ligero crece bajo demanda, sin torres de marfil |
| **Transparencia del prompt** | Caja negra absoluta; ni siquiera dejan ver el modelo base | Miles de palabras de reglas rígidas soldadas al pipeline, muy difíciles de cambiar | **6 capas JSON/MD estilo Lego con recarga en caliente**: ni una palabra oculta y vista previa en vivo |
| **Libertad creativa** | Censura estricta, negativas constantes y sermones moralistas | Atado a un único *host* y dependencias pesadas | **Interruptor sin censura y extensión de desbloqueo** (`/setting` + módulos a demanda), devolviendo el control al autor |
| **Prosa y «calidez humana»** | Fuerte sabor a traducción mecánica y tono robótico de IA | Meter listas de palabras prohibidas en el prompt ahoga al modelo y provoca frases rotas | **Cadena de pensamiento nativa en 17 idiomas + limpieza `/think-clean`** + **escaneo por niveles tras escribir** |
| **Apertura y modificación** | Cerrado y con doble cobro (suscripción + créditos) | Parásito de un *host* pesado, difícil de bifurcar | **Código abierto (`MITNC-1.1`) + motor ligero Pi**: TypeScript puro fácil de modificar e incluso Skill externa para que la IA edite Yoop por ti |

> [!IMPORTANT]
> **Yoop no está pensado para una «máquina automática de escupir novelas sin cerebro».**
> Nuestra única convicción cabe en una frase: **proteger el estado de flujo del creador, el Yarn Loop entre la inspiración y la historia.** Te damos piezas cómodas, pero nunca usaremos reglas rígidas para secuestrar tu libertad creativa.

---

## ⚡ Instalación en una línea

> Requisito previo: **Node.js >= 22.19** (el script detecta e instala automáticamente el motor base Pi `@earendil-works/pi-coding-agent`).

> El instalador (`install.ps1` / `install.sh`) y la configuración del primer inicio detectan automáticamente el idioma del sistema entre los 17 idiomas integrados (con `zh-CN` como respaldo).

### Windows (Recomendado · Una línea en PowerShell, sin permisos de administrador)

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux (Una sola línea)

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### ¿No te apetece la terminal? Descarga el ZIP de la Release

Ve a [**Releases v1.1.1**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1), descarga `yoop-v1.1.1.zip`, descomprímelo y haz doble clic en **`双击安装-Windows.cmd`** para completar la instalación.

### Desarrolladores / Instalación desde código fuente

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## Siete fortalezas prácticas

### 1. Prompt modular de 6 capas con recarga en caliente (`/prompt`)

Todas las reglas están divididas en archivos JSON / Markdown independientes; los cambios surten efecto al instante sin reiniciar y puedes previsualizar el system prompt final en cualquier momento:

```mermaid
flowchart LR
    L1["1. Definición de identidad<br/>identity.json<br/>(incluye interruptor sin censura / identidad de subagentes)"]
    L2["2. Base estándar de escritura<br/>craft-base.json<br/>(montada solo bajo demanda; los presets libres no atan)"]
    L3["3. Preset de estilo principal<br/>Anticliché / Sin prosa pretenciosa / Conciso y libre..."]
    L4["4. Bloques modulares activables<br/>Pensamiento nativo / Calidez humana / Desbloqueo / Palabras prohibidas / Varios borradores"]
    L5["5. Gusto personal global<br/>~/.yoop/prompts/taste.md"]
    L6["6. Tema de cada libro<br/><proyecto>/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **A medida y bajo demanda**: activa o desactiva módulos con la barra espaciadora y edita en modo dual (editor integrado en terminal o editor externo).
- **Escritura sin censura y extensión de desbloqueo**: incorpora un **interruptor de desbloqueo en la definición de identidad** (activa la interfaz de extensión `identity.json` con un toque en `/setting`), un módulo independiente de escritura sin censura (seleccionable en `/prompt`) y un punto de extensión separado `subagent-identity.json` para subagentes — rompe sermones morales absurdos y tabúes temáticos para liberar por completo la imaginación en la ficción adulta.
- **Sabe conversar**: en charla casual sigue tu ritmo, sin arrastrarte a la fuerza al trabajo, sin dar lecciones y sin cerrar como si redactara un ensayo.

---

### 2. Cadena de pensamiento en lengua materna + `/think-clean` para preservar la pureza del idioma

> [!TIP]
> **La verdad práctica más importante al escribir ficción con IA**: si el modelo escribe en tu idioma, **debe pensar en tu idioma**. Si razona en inglés y luego vierte el texto a tu lengua, en esencia produce traducción automática rígida: resabio traductoide por todas partes, olor a IA y frases forzadas.

Yoop incluye un doble seguro exclusivo:
1. **Módulo de lengua materna para el razonamiento**: soporta **17 idiomas** (chino simplificado y tradicional, japonés, inglés, coreano, tibetano, mongol, uigur, etc.) y exige al modelo razonar desde el principio en ese idioma para afinar tono, ritmo y diálogo.
2. **Limpieza nativa `/think-clean`**: tras varias rondas seguidas, el razonamiento histórico desordenado va minando en silencio la «calidez humana» del texto posterior. `/think-clean` (admite `/think-clean [n]` para limpiar las últimas `n` rondas, `/think-clean --strip` para vaciarlo por completo y limpieza automática al acabar cada ronda) barre la basura del contexto de razonamiento **sin romper el hilo de la conversación** y fija estrictamente tu lengua materna — **preservando la pureza del idioma para que ni media frase traducida contamine el siguiente capítulo**.

---

### 3. Hooks deterministas de ciclo de vida (`/hooks`)

Delega el trabajo mecánico en scripts deterministas de cero tokens para no gastar la cabeza del modelo. Vienen todos apagados por defecto; desde `/hooks` puedes añadirlos bajo demanda, activarlos con espacio, probarlos para depurar y editar `hooks.json` y los scripts `.mjs` dentro de la terminal o en un editor externo:

- **Informe de conteo de palabras y ritmo tras escribir** (`post_write` · avisa a la IA): no satura cada `.md` indiscriminadamente, sino que pide a la IA **decidir por sí misma si lo escrito es cuerpo narrativo** (omite escaletas, fichas o trasfondo); solo entonces llama a `text_stats` para informar palabras netas según las reglas de Fanqie junto con la media y desviación estándar de los párrafos.
- **Revisión ligera de puntuación china** (`post_write` · avisa a la IA): script puro de cero tokens que detecta comillas/paréntesis sin cerrar y signos repetidos; permanece en silencio si no hay fallos.
- **Aviso por cambios excesivos sin confirmar en Git** (`turn_end` · **avisa solo al autor, jamás molesta a la IA**): únicamente cuando se supera el umbral (por defecto ≥3 archivos o ≥80 líneas, configurable) te recuerda con tacto organizar un commit limpio; **nunca hace auto-commit ni llena Git de basura**.
- **Sonido o notificación de escritorio al terminar** (`turn_end`): ideal cuando esperas un capítulo largo o una ronda paralela de subagentes.

---

### 4. Escaneo por niveles de palabras prohibidas y análisis de ritmo según Fanqie

- **Palabras prohibidas por niveles tras escribir**: en lugar de atiborrar el prompt con cientos de vetos que encorsetan la prosa, escanea automáticamente después de redactar en tres niveles: **Prohibición estricta / Prohibición por repetición (≥2) / Prohibición de alta frecuencia**, con modos Ninguno / Avisar / Devolver para reescribir y paquetes predefinidos contra muletillas de IA.
- **Herramienta integrada `text_stats`**: calcula palabras netas bajo las reglas de novela web de Fanqie e imprime extremos de párrafo, media, varianza, desviación estándar y distribución por rangos, dejando al descubierto «ladrillos» de texto o frases excesivamente picadas.

---

### 5. Paralelismo que protege el flujo y salvaguardas

- **Bifurcación narrativa y dos terminales en paralelo**: `/branch` bifurca sin pérdidas una nueva sesión desde cualquier punto del historial; `/btw` abre una segunda terminal en paralelo para consultar trasfondo o revisar otro capítulo; cada sesión tiene un identificador único y los agentes de ambas ventanas pueden comunicarse mediante `send_message`.
- **Concurso visual de borradores con subagentes**: el agente principal prepara el contexto y la lista obligatoria de lectura, y lanza subagentes en paralelo para entregar 2–4 candidatos entre los que elegir; tres ranuras independientes para modelo principal, subagentes y respaldo.
- **Edición sin ansiedad**: autocompletado difuso `@archivo` en el proyecto, **vista previa Diff línea a línea en rojo y verde** sobre la entrada, tres modos de permiso (solo lectura / preguntar / autónomo), `/undo` con puntos de restauración por archivo y **bloqueo de huella de archivo al estilo oh-my-pi** (si editas a mano, la IA jamás sobrescribirá tus cambios sin avisar).

---

### 6. Habilidades integradas listas para usar (`/skills`)

Diseñadas con revelación progresiva, cero dependencias externas y activación solo cuando hacen falta:

- **Mejores prácticas de Yoop (`yoop-best-practices`)**: te ayuda a montar tu propio flujo de escritura — parte de la premisa de que una Skill por sí sola no borra el sabor a IA del modelo; distingue los modos **copiloto / automático total / aprendiz** según tu modelo, ajusta la firmeza del prompt, recuerda revisar los documentos a ojo para evitar caos, separa inspiración viva de novela web de la ambientación fija y promueve tirar **múltiples borradores tipo *gacha*** como en los modelos de difusión.
- **Escritura por entrevista (`oil-write`)**: adaptada de [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write) (MIT); no inventa opiniones ni giros por el autor — formula 1–2 preguntas clave por turno, guarda citas textuales bajo demanda (en textos breves se queda en el chat sin forzar archivos), fija primero el eje y el esquema, y pide al autor reformular los huecos antes de redactar; cubre tanto **no ficción** (ensayos de opinión / tutoriales / retrospectivas / hilos largos) como **entrevistas ligeras de historia o capítulo**, apoyándose en `web-search` para contrastar hechos de primera mano.
- **Análisis y disección de libros (`book-deconstruction`)**: como un amigo lector y editor experimentado hojeando la obra contigo — los fragmentos cortos se desmenuzan en el chat sin crear archivos muertos; elige lente según la obra (estructura general / voz y calidez humana + citas textuales + métrica de ritmo con `text_stats` / serial comercial / giro de relato corto); solo en obras largas activa `split-chapters.mjs` (sin dependencias) para indexar y tomar notas por lotes sin reescanear todo el libro.
- **Búsqueda web (`web-search`)**: prioriza Tavily con respaldo en DeepSeek Search API (si falta la clave avisa cómo configurarla y nunca inventa resultados).
- **Auditoría ligera de estructura (`novel-structure-audit`)**: el autor manda en la historia y rechaza torres de marfil llenas de fichas; solo se activa cuando pides revisar trasfondo, pistas o continuidad.

---

### 7. Código abierto, ligero, muy modificable y amigo de otros agentes

- **Arquitectura clara de tres capas en TypeScript puro** (`core → agent → ui`, cero dependencias externas en ejecución, verificada por script con límite de ≤380 líneas por archivo y cero `any`) sobre el ligero motor Pi, sin cajas negras.
- **Modo tubería no interactivo (`-p` / `--print` / `--json`)** y Skill estándar para agentes externos ([`external-skill/yoop`](../../external-skill/yoop/SKILL.md)): escribe `/agent-prompt` en la terminal para copiar una instrucción lista y dejar que Claude Code u otros agentes instalen, usen o incluso modifiquen Yoop por ti.

---

## 📋 Lista detallada (haz clic para desplegar)

<details>
<summary><b>⌨️ Referencia rápida de comandos con barra (20 comandos clave)</b></summary>

| Comando | Descripción |
|---|---|
| `/prompt` | Orquestación del prompt de 6 capas (identidad / identidad de subagente / base / preset principal / módulos / gusto personal / tema de obra / vista previa) |
| `/hooks` | Gestión de hooks de ciclo de vida (activar/desactivar / añadir preajuste / crear / editar campo a campo / probar / edición dual de JSON y scripts) |
| `/skills` | Gestión de habilidades y llamada directa `/skill:<nombre>` (entrevista, disección de libros, búsqueda web, auditoría ligera, mejores prácticas) |
| `/model` | Preajustes de 18 proveedores + cambio entre 3 ranuras: modelo principal / subagente / respaldo |
| `/thinking` | Ajuste de intensidad de razonamiento (off / minimal / low / medium / high / xhigh) |
| `/think-clean` | Limpia la cadena de pensamiento nativa del historial (`/think-clean [n] [--strip]`) |
| `/mode` | Cambio entre 3 niveles de permiso (solo lectura / preguntar / autónomo) |
| `/agents` | Consulta y gestiona los subagentes visuales en ejecución |
| `/branch` | Bifurca sin pérdidas hacia una nueva línea narrativa desde el historial o retrocede para reescribir |
| `/btw` | Abre una terminal nueva con el contexto actual para trabajar en paralelo |
| `/resume` | Retoma sesiones anteriores |
| `/undo` | Revierte cambios de la sesión actual por punto de control de archivo |
| `/compact` | Compactación de contexto diseñada para novela |
| `/retry` | Reintenta la última petición fallida (`/retry -f` cambia al modelo de respaldo) |
| `/project` | Cambia o crea el directorio del proyecto de novela |
| `/setting` | Ajustes globales (interfaz en 17 idiomas, permisos por defecto, despliegue del razonamiento, interruptor sin censura, editor externo, etc.) |
| `/agent-prompt` | Genera y copia en un clic la instrucción para que un agente externo instale y use la skill de Yoop |
| `/new` / `/help` / `/quit` | Nueva sesión / Ayuda / Salir (también `Ctrl+Q` o `Ctrl+D` con entrada vacía; `Ctrl+C` queda liberado para copiar) |

</details>

<details>
<summary><b>🔌 18 proveedores y pasarelas de modelos preconfigurados</b></summary>

`DeepSeek` · `MiMo (API/Suscripción)` · `MiniMax (API/Suscripción)` · `GLM Zhipu (API/Suscripción)` · `Alibaba Bailian (China/Global/Suscripción)` · `Kimi (China/Global/Suscripción)` · `StepFun (阶跃星辰)` · `OpenRouter` · `SiliconFlow (硅基流动)` · `OpenCode Go / Zen` · `Tencent Hunyuan` · `Gemini API` · `Volcengine Ark (API/Plan)` · `Ollama` · `LM Studio` · `Magpie AI Gateway` · `CCSwitch AI Gateway` · `Endpoint personalizado compatible con OpenAI/Anthropic/Gemini`

</details>

<details>
<summary><b>🌍 17 idiomas compatibles en interfaz y cadena de pensamiento nativa</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་སྐད (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 Más documentación de personalización y arquitectura</b></summary>

- [Guía de personalización (prompts / módulos / palabras prohibidas / extensión de desbloqueo)](../../docs/customization.md)
- [Arquitectura y normas de desarrollo (AGENTS.md)](../../AGENTS.md)
- [Skill de Yoop para agentes externos](../../external-skill/yoop/SKILL.md)
- [Registro de cambios (CHANGELOG.md)](../../CHANGELOG.md)

</details>

---

## 📄 Licencia

Este proyecto adopta la versión más reciente de [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`):
- Para la gran mayoría de creadores individuales, comunidades de código abierto y usos comerciales legítimos, ofrece la misma libertad que MIT para usar, modificar, distribuir y comercializar gratuitamente;
- Reserva expresamente todos los derechos frente a «entidades de IA que capturan conocimiento público para entrenar modelos pero imponen bloqueos asimétricos o accesos privilegiados al público».

---

<div align="center">

**Si Yoop te ha devuelto la fluidez y el gusto por escribir novelas, ¡déjanos una ⭐ Star!**

*Arranca tu Yarn Loop.*

</div>
