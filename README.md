# Finanzas y Tiempo

Tu asistente personal con IA para controlar dinero, tiempo, tareas y metas.
Le hablas natural ("gasté 25 mil en almuerzo", "mañana a las 3pm reunión") y la app lo registra y organiza por ti.

Funciona en tu **celular** y tu **portátil** con los mismos datos sincronizados en la nube.

---

## Lo que vas a hacer (vista general)

Vas a hacer 5 cosas, en este orden. **No saltes pasos.**

1. Instalar Node.js en tu portátil (programa que corre la app).
2. Crear cuenta en **Supabase** (la base de datos donde se guardan tus datos en la nube).
3. Crear una llave gratis de **Google Gemini** (la IA que conversa contigo).
4. Probar la app en tu portátil para confirmar que todo funciona.
5. Subirla a internet con **Vercel** (gratis) e instalarla en tu celular y portátil como app.

Tiempo estimado: **45-60 minutos** la primera vez. Después, abrir la app es 1 click.

> 💡 Si te trabas en algún paso, busca al final del README la sección **Solución de problemas**.

---

## PASO 1 — Instalar Node.js en tu portátil

Node.js es un programa gratis que necesita la app para funcionar en tu computador.

1. Entra a 👉 https://nodejs.org/es/download
2. Descarga la versión **LTS** (la recomendada, botón verde grande).
3. Instálalo dándole **Siguiente** a todo (acepta los valores por defecto).
4. Cuando termine, abre la **Terminal** (en Windows: busca `cmd` o `PowerShell`. En Mac: `Terminal`).
5. Escribe esto y dale Enter:
   ```
   node --version
   ```
   Debe aparecerte algo como `v20.x.x` o `v22.x.x`. Si aparece, perfecto. Si dice "comando no encontrado", reinicia el computador y prueba de nuevo.

---

## PASO 2 — Crear cuenta en Supabase (base de datos)

Supabase guarda todos tus datos en la nube. **Plan gratis es más que suficiente** para uso personal.

### 2.1 Crear cuenta
1. Entra a 👉 https://supabase.com/dashboard/sign-up
2. Regístrate con tu correo o con GitHub (lo que prefieras).
3. Confirma el correo si te pide.

### 2.2 Crear el proyecto
1. Dale clic al botón verde **"New project"**.
2. Llena el formulario así:
   - **Name**: `finanzas-tiempo` (o el nombre que quieras)
   - **Database Password**: inventa una contraseña segura y **guárdala** en algún lado (no la vas a usar mucho pero por si acaso).
   - **Region**: elige la más cercana — `South America (São Paulo)` es buena para Colombia.
   - **Plan**: deja el gratis.
3. Dale clic a **"Create new project"**. Va a tardar 1-2 minutos en crearse. Espera a que termine.

### 2.3 Copiar las llaves del proyecto
Cuando ya esté listo el proyecto:
1. En el menú de la izquierda, busca el ícono de engranaje **⚙️ Project Settings** (abajo).
2. Adentro, dale clic a **"API"** o **"API Keys"**.
3. Vas a ver dos cosas que necesitas. **Cópialas a un bloc de notas temporal**:
   - **Project URL** — algo como `https://abcdefghij.supabase.co`
   - **anon public** key (es una llave larga que empieza con `eyJ...`)
4. **NO COPIES** la `service_role` key. Esa es secreta y no la vas a usar.

> ⚠️ Guarda estas dos cosas en un bloc de notas. Las vas a necesitar en el Paso 4.

### 2.4 Instalar la base de datos (las tablas)
Ahora vas a crear las tablas donde se guardan tus gastos, tareas, etc.

1. En el menú de la izquierda de Supabase, busca **"SQL Editor"** (ícono `</>`).
2. Dale clic a **"+ New query"**.
3. Abre el archivo `supabase/schema.sql` que está en la carpeta del proyecto que descargaste. Ábrelo con cualquier editor de texto (Bloc de notas, TextEdit, lo que sea).
4. **Selecciona todo** el contenido del archivo (`Ctrl+A` o `Cmd+A`) y **cópialo** (`Ctrl+C` o `Cmd+C`).
5. Vuelve al SQL Editor de Supabase y **pégalo** ahí.
6. Dale clic al botón verde **"Run"** (o `Ctrl+Enter`).
7. Espera unos segundos. Si todo sale bien aparecerá `Success. No rows returned`. ✅

### 2.5 (Opcional pero recomendado) Quitar la confirmación de email
Para que cuando te registres no te toque ir al email a confirmar:
1. En el menú izquierdo: **Authentication** → **Sign In / Providers** → **Email**.
2. Hay una opción **"Confirm email"**. **Apágala** (toggle off).
3. Guarda los cambios.

---

## PASO 3 — Crear la llave de Google Gemini (la IA)

Gemini es la IA que va a conversar contigo. Google da una cuota gratis muy generosa (1,500 mensajes por día) que sobra para uso personal.

1. Entra a 👉 https://aistudio.google.com/apikey
2. Inicia sesión con tu cuenta de Google.
3. Acepta los términos si te aparecen.
4. Dale clic al botón **"+ Create API key"**.
5. Si te pide elegir un proyecto, elige **"Create API key in new project"**.
6. Te va a mostrar una llave larga (empieza con `AIza...`). **Cópiala y guárdala** en el mismo bloc de notas donde tienes las llaves de Supabase.

> ⚠️ Esta llave es como una contraseña. **No la compartas con nadie ni la subas a GitHub.**

---

## PASO 4 — Probar la app en tu portátil

### 4.1 Abrir la carpeta del proyecto
1. Descomprime el archivo `.zip` que recibiste si aún no lo has hecho.
2. Abre la **Terminal** (cmd, PowerShell o Terminal según tu sistema).
3. Entra a la carpeta del proyecto. Ejemplo:
   ```
   cd Descargas/finanzas-tiempo
   ```
   (Cambia `Descargas/finanzas-tiempo` por la ruta donde lo descomprimiste).

### 4.2 Configurar las llaves
1. Dentro de la carpeta del proyecto verás un archivo llamado `.env.local.example`.
2. **Hazle una copia** y ponle de nombre `.env.local` (sin el `.example`).
   - **Windows**: clic derecho → Copiar → clic derecho → Pegar → renombra a `.env.local`.
   - **Mac/Linux**: en la terminal, dentro de la carpeta:
     ```
     cp .env.local.example .env.local
     ```
3. Abre `.env.local` con un editor de texto.
4. Pega los valores que guardaste en los pasos anteriores. Debe quedar así (con tus valores reales):

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://abcdefghij.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...muyLargo
   GEMINI_API_KEY=AIzaSy...
   GEMINI_MODEL=gemini-2.5-flash
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```
5. Guarda el archivo.

> ⚠️ Importante: **NO** pongas comillas alrededor de los valores, **NO** dejes espacios al lado del `=`, y **NO** modifiques la línea `GEMINI_MODEL`.

### 4.3 Instalar las dependencias
En la terminal, dentro de la carpeta del proyecto, escribe:
```
npm install
```
Esto descarga todo lo que la app necesita. Tarda 2-3 minutos. Verás muchas líneas pasar — eso es normal.

### 4.4 Correr la app
```
npm run dev
```
Cuando veas algo como `✓ Ready in 2.1s — Local: http://localhost:3000`, ya está corriendo.

### 4.5 Abrirla en el navegador
1. Abre Chrome (o el navegador que prefieras).
2. Ve a 👉 **http://localhost:3000**
3. Verás la pantalla de bienvenida.
4. Dale clic a **"Crear cuenta gratis"**.
5. Regístrate con tu correo y una contraseña.
6. Si todo funciona, te llevará al **Dashboard**. 🎉
7. Ve a **Chat** y prueba escribir:
   - `gasté 25 mil en almuerzo`
   - Nova debería responder confirmando que registró el gasto.

> Si todo funcionó, **felicitaciones**. Ya tienes la app funcionando local. Ahora vamos a subirla a internet para que la puedas usar también en el celular.

Para apagar la app: en la terminal donde corre, presiona `Ctrl + C`.

---

## PASO 5 — Subirla a internet (Vercel)

Vercel es donde va a vivir tu app en internet. Plan gratis y deploy en 1 click.

### 5.1 Crear cuenta en GitHub (si no tienes)
GitHub guarda el código de la app. Si ya tienes cuenta, sáltate este paso.
1. Entra a 👉 https://github.com/signup
2. Crea cuenta con tu correo.

### 5.2 Subir el código a GitHub
1. Entra a 👉 https://github.com/new
2. Llena así:
   - **Repository name**: `finanzas-tiempo`
   - **Privacy**: marca **Private** ⚠️ (importante, así nadie ve tu código).
   - **No** marques las casillas de "Add README", ".gitignore" ni "license".
3. Dale a **"Create repository"**.
4. GitHub te muestra una página con instrucciones. **Quédate en esa página**, vamos a usar las instrucciones de la sección **"…or push an existing repository from the command line"**.

5. Vuelve a tu terminal (en la carpeta del proyecto). Si aún corre la app, apágala con `Ctrl+C`.
6. Escribe (uno por uno, dándole Enter después de cada uno):
   ```
   git init
   git add .
   git commit -m "primera version"
   git branch -M main
   ```
   Si te pide configurar un nombre/email de git la primera vez:
   ```
   git config --global user.email "tu@email.com"
   git config --global user.name "Tu Nombre"
   ```
   Y vuelve a hacer `git commit -m "primera version"`.

7. Ahora copia los comandos `git remote add origin ...` y `git push -u origin main` que te muestra GitHub en su página y pégalos en la terminal. Te va a pedir que inicies sesión en GitHub — sigue las instrucciones.

8. Cuando termine, refresca la página de GitHub y deberías ver tu código ahí.

> ⚠️ **Verifica**: Asegúrate de que el archivo `.env.local` **NO** está en GitHub. La carpeta `.gitignore` ya lo excluye, pero confirma — si lo ves en GitHub, tus llaves quedaron expuestas.

### 5.3 Conectar Vercel
1. Entra a 👉 https://vercel.com/signup
2. Regístrate con **GitHub** (es lo más fácil — un click).
3. Una vez dentro, dale clic a **"Add New..."** → **"Project"**.
4. En la lista te aparece el repositorio `finanzas-tiempo` que acabas de crear. Dale **"Import"**.
5. Vercel detecta solito que es un proyecto Next.js. **NO cambies nada** del Framework Preset.
6. Antes de darle deploy, abre la sección **"Environment Variables"** y agrega las cinco variables (las mismas que están en tu `.env.local`):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | tu URL de Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | tu anon key |
   | `GEMINI_API_KEY` | tu llave de Gemini |
   | `GEMINI_MODEL` | `gemini-2.5-flash` |
   | `NEXT_PUBLIC_APP_URL` | (déjala vacía por ahora — la actualizamos al final) |

7. Dale **"Deploy"**.
8. Espera 2-3 minutos. Cuando termine, te muestra una URL como `finanzas-tiempo-xxx.vercel.app`. **¡Esa es tu app!** ✨

### 5.4 Actualizar la URL final
1. Copia la URL de tu app (la de Vercel).
2. En Vercel, ve a tu proyecto → **Settings** → **Environment Variables**.
3. Busca `NEXT_PUBLIC_APP_URL` y editala con tu URL real (ej: `https://finanzas-tiempo-xxx.vercel.app`).
4. Ve a la pestaña **Deployments**, busca el último, dale a los tres puntitos `⋯` → **Redeploy**.

### 5.5 Configurar Supabase para aceptar tu URL de Vercel
Para que el login funcione bien desde Vercel:
1. Ve a Supabase → **Authentication** → **URL Configuration**.
2. En **Site URL**, pon tu URL de Vercel (ej: `https://finanzas-tiempo-xxx.vercel.app`).
3. En **Redirect URLs**, agrega también esa misma URL.
4. Guarda los cambios.

---

## PASO 6 — Instalar la app en tu celular y portátil

### En el celular (Android)
1. Abre **Chrome** en tu celular.
2. Ve a la URL de tu app de Vercel.
3. Inicia sesión con tu cuenta.
4. Dale al menú de Chrome (los tres puntitos) → **"Agregar a la pantalla de inicio"** o **"Instalar app"**.
5. Confirma. Listo, ya tienes el ícono en tu home como una app real.

### En el celular (iPhone / iOS)
1. Abre **Safari** (debe ser Safari, no Chrome — iOS solo permite instalar PWAs desde Safari).
2. Ve a la URL de tu app.
3. Inicia sesión.
4. Dale al botón de **Compartir** (el cuadrado con la flecha hacia arriba, abajo en el centro).
5. Baja en el menú y dale a **"Añadir a pantalla de inicio"**.
6. Listo, ya tienes el ícono.

### En el portátil (Chrome o Edge)
1. Abre tu app en Chrome o Edge.
2. En la barra de direcciones, a la derecha, te aparece un ícono pequeño de instalación (un computador con una flecha hacia abajo).
3. Dale clic → **"Instalar"**.
4. Ahora la app abre en su propia ventana, sin barras del navegador.

---

## Cómo usar Nova (la IA)

Solo háblale natural. Algunos ejemplos:

**Para registrar gastos:**
- "gasté 25 mil en almuerzo"
- "pagué 80 mil de gasolina"
- "compré mercado por 350 mil"
- "ayer pagué 50 mil de internet"

**Para registrar ingresos:**
- "me pagaron el salario, 3 millones quinientos"
- "recibí 500 mil de un freelance"

**Para preguntar:**
- "¿cómo voy este mes?"
- "¿cuánto he gastado en comida?"
- "¿qué tengo hoy?"
- "¿cuáles son mis pendientes?"

**Para crear tareas/eventos:**
- "mañana a las 3pm tengo reunión con el equipo"
- "recuérdame llamar al doctor el viernes"
- "el sábado de 9 a 12 voy a estudiar inglés"

**Para crear metas:**
- "quiero ahorrar 5 millones para diciembre"
- "mi meta es juntar 2 millones para el viaje"

---

## Solución de problemas comunes

### "npm: comando no encontrado" o `node` no funciona
No instalaste Node.js bien o no reiniciaste el computador. Vuelve al Paso 1.

### "Error: Cannot find module ..."
Olvidaste correr `npm install`. Hazlo dentro de la carpeta del proyecto.

### Al darle clic a "Crear cuenta", no pasa nada
Revisa el archivo `.env.local`:
- Que las llaves estén bien copiadas, sin espacios.
- Que el URL de Supabase termine en `.supabase.co` (sin barra `/` al final).
- Reinicia la app: `Ctrl+C` en la terminal y `npm run dev` de nuevo.

### El chat con Nova no responde / da error
- Revisa que `GEMINI_API_KEY` esté bien copiada.
- Revisa que `GEMINI_MODEL=gemini-2.5-flash` esté tal cual.
- Si superaste 1,500 mensajes en un día, espera al día siguiente o cambia a `gemini-2.5-flash-lite` (también gratis, con cuota mayor).

### En Vercel sale error al hacer deploy
- Asegúrate de que las 5 variables de entorno estén en Vercel (Settings → Environment Variables).
- Después de agregarlas, haz **Redeploy**.

### "Supabase: relation does not exist"
No corriste el SQL del Paso 2.4. Vuelve al SQL Editor y pégalo de nuevo.

### El ícono de "Instalar" no aparece en Chrome desktop
- Asegúrate de estar en HTTPS (la URL de Vercel ya lo es).
- En Chrome: menú `⋯` → si la opción "Instalar Finanzas y Tiempo..." aparece ahí, úsala.

### Cambié algo en el código, ¿cómo lo subo?
En la terminal:
```
git add .
git commit -m "lo que cambié"
git push
```
Vercel detecta el cambio y hace redeploy automático en 1-2 minutos.

---

## Costos

Todo es **gratis** para uso personal:

| Servicio | Plan gratis incluye | Cuándo te pasarías |
|---|---|---|
| Vercel | 100 GB de tráfico/mes | Casi imposible para una sola persona |
| Supabase | 500 MB de base de datos, 50,000 usuarios al mes | Imposible para uso personal |
| Gemini | 1,500 mensajes/día | Si chateas más de 60 veces por hora todo el día |

Para uso personal real, **vas a estar muy debajo de los límites**. La app no te va a cobrar nada.

---

## Privacidad

- Tus datos viven solo en **tu** cuenta de Supabase. Nadie más puede verlos.
- Las reglas de seguridad (Row Level Security) están configuradas para que cada usuario solo vea sus propios datos.
- La IA (Gemini) procesa los mensajes en el momento y no los guarda.
- **El plan gratis de Gemini puede usar tus mensajes para mejorar el modelo.** Si te importa, considera activar el plan pago (que es muy barato) o usa Gemini con menos detalles personales.

---

## ¿Algo no funciona?

Revisa las secciones "Solución de problemas" arriba. Si sigues atascado, copia el error exacto que ves y búscalo en Google — la mayoría de problemas con Next.js / Supabase tienen soluciones bien documentadas.

¡Disfruta tu nueva app! 🚀
