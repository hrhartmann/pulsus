# Pulsus 1.0 — plan

> 17-dic-2026. Major version: cambia la arquitectura (Firebase) y la estructura de la app.

## Estado

**Hecho (v0.9, en GitHub Pages):** entrenamientos por bloques con sus 6 tipos de timer, Plan semanal, vista general,
sesión por tarjetas con swipe, anotar reps con botones rápidos editables, "La última vez", historial con calendario
y evaluación semanal, peso rápido, barra nueva, barra superior sólida, `pulsus-pack/2` y guía para el agente de rutinas.

**Pendiente:** Firebase (Hosting + Firestore + login con Google) y sincronización PC ↔ teléfono; editor de
entrenamientos dentro de la app (hoy se crean importando paquetes).

**Decisiones de Hans:** barra Historial · Ejercicios · Cuerpo · Plan; semana fija A, B, C, A, B; check por día
(se marca solo al terminar una sesión); evaluación 0 ⁇ rojo · 1 ? · 2 ⁉ amarillo · 3 ✓ · 4 ! azul · 5+ ‼ celeste;
anotar reps con valores predeterminados editables; peso pensado para más adelante; proyecto Firebase nuevo.
El detalle del diseño de bloques viene del documento de requisitos de Hans (no se copió aquí).

---


## 1. Arquitectura

### Propuesta: Firebase (Hosting + Firestore + Auth), con el código en GitHub

| Pieza | Para qué |
|---|---|
| **GitHub** | Sigue siendo donde vive el código. `main` = producción. |
| **Firebase Hosting** | Publica la app (reemplaza a GitHub Pages). Deploy automático desde GitHub Actions en cada push a `main`. |
| **Canales de preview de Hosting** | Cada rama o PR genera una URL temporal para probar en el iPhone antes de publicar. |
| **Firestore** | Rutinas, planes, historial, peso y mediciones **sincronizados** entre el PC y el teléfono. Con caché offline: en el gimnasio funciona sin señal y sincroniza al volver. |
| **Auth (Google)** | Cada persona ve solo sus datos. Necesario si después la usan amigos. |

**Por qué Firebase y no seguir solo en el teléfono:** el problema de hoy es que editas rutinas seguido y quieres
revisarlas en el navegador del PC antes de usarlas en el teléfono. Con datos locales eso obliga a exportar/importar
archivos cada vez. Con Firestore, lo que guardas en el PC aparece en el teléfono.

**Consumo / costo:** plan Spark (gratis, sin tarjeta). Un uso personal queda muy lejos de los límites:
Firestore 1 GiB guardado, 50 000 lecturas y 20 000 escrituras al día; Hosting 10 GB de almacenamiento. La app pesa ~1 MB.
Las cuotas son **por proyecto**, así que un proyecto nuevo no le quita cuota al que ya tienes.
❓ Recomendación: **proyecto Firebase nuevo** (`pulsus`), separado del otro.

**Alternativas consideradas**
- *Seguir en GitHub Pages sin backend:* gratis y simple, pero sin sincronización: el flujo PC → teléfono sigue siendo por archivo.
- *Supabase:* equivalente, pero ya conoces Firebase. No aporta.

**Lo que necesito de Hans (una vez):** crear el proyecto en la consola de Firebase, activar Firestore y el login con
Google, y correr `firebase init hosting:github` (deja el secreto del deploy en GitHub). Con eso publico solo desde aquí.

**Migración:** al entrar por primera vez con Google, la app sube lo que ya hay en el teléfono (rutinas viejas,
historial, mediciones). Nada se pierde. GitHub Pages queda apuntando a la nueva URL.

## 2. Estructura nueva

Barra inferior (❓ confirmar orden, de izquierda a derecha): **Plan · Cuerpo · Ejercicios · Historial**.
Ajustes pasa a un ícono ⚙️ arriba a la derecha.

### Plan (pantalla de inicio)
- Semana lunes → domingo. **Hoy** destacado arriba, con su plan del día (A, B, Bici, Trote…) y un botón grande para empezar.
- Editable: tocar un día permite cambiarle el plan.
- ❓ Semana fija (lun = A, mar = B, …) o rotación (A, B, A, B sin importar el día)?

### Reproductor por tarjetas (nuevo tipo de rutina)
Cada bloque es una **tarjeta** que muestra todos sus ejercicios a la vez. Se avanza de tarjeta en tarjeta, no de ejercicio en ejercicio.

```
┌───────────────────────────────┐
│ 2 · FUERZA — SUPERSERIE   2/3 │  ← bloque, tipo, ronda
│ Alterna A1 y A2 sin descanso; │  ← explicación del bloque
│ descansa 90 s después del par │
├───────────────────────────────┤
│ A1 Dominada pronada   6 reps  │  ☐☐☐  ← series marcables
│ A2 Fondos             10 reps │  ☐☐☐
│ B  Plancha lateral  [▶ 0:30]  │  ← timer dentro de la tarjeta
├───────────────────────────────┤
│ 💡 Tip: …                     │
│      [ Descanso 1:30 ▶ ]      │
└───────────────────────────────┘
        [ Siguiente bloque → ]
```
- Tipos de bloque: **normal** (ejercicio por ejercicio), **superserie** (A1/A2 encadenados), **circuito**.
- Los ejercicios con tiempo tienen su timer en la misma tarjeta. Los bips siguen igual.
- Timer general arriba, como hoy.
- Días simples (bici, trote): tarjeta con duración y un “Listo”.

### Cuerpo
- **Entrada rápida de peso**: un campo y Guardar, sin más datos. Gráfico de peso en el tiempo.
- **Medición de grasa** (plicómetro) sigue igual, como acción aparte. Toma el último peso registrado.

### Historial
- **Calendario mensual.** Cada día se marca con un check o queda en blanco (nunca X).
- Un check = “hice deporte ese día”, no necesariamente una rutina de la app. Terminar una rutina marca el día solo.
- Al final de cada semana, una evaluación:

| Días con deporte | Marca |
|---|---|
| 0 | ⁇ rojo |
| 1 | ! amarillo |
| 2 | ❓ (no definido) |
| 3 | ✓ (mínimo) |
| 4 | ! azul (objetivo) |
| 5+ | ‼ celeste |

- La lista de sesiones actual sigue disponible al tocar un día.

### Ejercicios
- Biblioteca como hoy. Las rutinas antiguas pasan a una sección “Rutinas anteriores” (no se borran).

### Visual
- Barra superior sólida (sin difuminado).
- Se revisa en tamaño iPhone 16 (393 × 852) en cada cambio.

## 3. Formato de planes (para el agente de rutinas)

Paquete `pulsus-pack/2`. Mantiene la biblioteca de ejercicios de la v1 y agrega planes y tarjetas.
El contenido (ejercicios, dosis, tips) lo escribe otro agente; aquí solo se define la forma.

```jsonc
{
  "format": "pulsus-pack/2",
  "exercises": [ /* igual que v1 */ ],
  "workouts": [{
    "id": "a", "name": "Día A · Tracción + piernas", "emoji": "🔴",
    "blocks": [{
      "name": "Fuerza", "kind": "superset",        // normal | superset | circuit
      "rounds": 3, "restAfterRound": 90,
      "about": "Alterna A1 y A2 sin descanso…",
      "tip": "…",
      "items": [
        { "label": "A1", "exercise": "dominada-pronada", "reps": 6, "note": "6–8" },
        { "label": "A2", "exercise": "fondos", "reps": 10 },
        { "exercise": "plancha-lateral", "seconds": 30, "perSide": true }
      ]
    }]
  }],
  "week": { "mon": "a", "tue": "b", "wed": "bici", "thu": "a", "fri": "b" }
}
```
La especificación final (con validador) se escribe cuando estén cerradas las preguntas de la §2.

## 4. Orden de trabajo

1. Infra: proyecto Firebase, Auth, Firestore, deploy desde GitHub Actions y previews. Migración de datos locales.
2. Barra nueva, barra superior sólida, Ajustes arriba.
3. Cuerpo: entrada rápida de peso + gráfico.
4. Historial: calendario con checks y evaluación semanal.
5. Formato `pulsus-pack/2` + validador + guía para el agente de rutinas.
6. Plan semanal + reproductor por tarjetas.
7. Rutinas antiguas a “Rutinas anteriores”.

Cada paso se publica por separado.
