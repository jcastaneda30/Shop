# Fase 0 — Separación del monorepo: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar el repo como monorepo con `backend/` (NestJS) y `frontend/` (React + Vite), cada uno con Jest funcionando, umbral de cobertura del 80 % y su README, más un README raíz y `docs/`.

**Architecture:** Dos proyectos npm independientes, sin workspaces ni herramientas de monorepo. La raíz solo tiene la documentación, el `.gitignore` y el README general.

**Tech Stack:** Node 26 / npm 11, NestJS (CLI), React + TypeScript (Vite), Jest + ts-jest, Testing Library.

**Spec:** `application_requeriments.md` (pasa a `docs/requirements.md` en la tarea 1). Hoja de ruta: `docs/superpowers/plans/2026-12-09-roadmap.md`.

## Global Constraints

- Tests con **Jest** en los dos proyectos (lo exige la spec; no usar Vitest).
- Umbral de cobertura global de **80** (lines, branches, functions, statements) en cada `package.json` o `jest.config`.
- El nombre de la pasarela no aparece en ningún archivo: `git grep -i <nombre-pasarela>` debe salir vacío.
- Sin `.env` versionados; solo `.env.example`.
- Rama de trabajo: `chore/monorepo-setup` (sale de `main` cuando se haga merge de `docs/requirements`).

## Review Focus

1. **Artefactos dentro de subcarpetas** (`backend/dist`, `frontend/dist`, `*/coverage`, `*/.env`): deben quedar ignorados. Lo comprueba el paso de `git check-ignore` de la tarea 1.
2. **Nombre de la pasarela filtrado** en los archivos generados por los CLI o en los README: se comprueba con `git grep -i <nombre-pasarela>` antes de cada commit.
3. **Cobertura por debajo del 80 %:** `npm run test:cov` debe fallar. Lo comprueban las tareas 2 y 3, que verifican que el umbral está activo.
4. **Jest en un proyecto Vite:** `tsconfig.app.json` usa `moduleResolution: bundler` y `verbatimModuleSyntax`, que rompen ts-jest. Por eso hay un `tsconfig.jest.json` propio (tarea 3).
5. **Instrucciones del README que no funcionan:** cada comando documentado se ejecuta desde una copia limpia (`npm ci`) en el paso de verificación de su tarea.

---

### Task 1: Estructura del repo y documentación raíz

**Files:**
- Move: `application_requeriments.md` → `docs/requirements.md`
- Modify: `.gitignore`
- Create: `README.md`

**Interfaces:**
- Produces: las rutas `backend/` y `frontend/` (vacías hasta las tareas 2 y 3) y las secciones del README raíz `## Backend` y `## Frontend`, donde las tareas 2 y 3 añaden su enlace.

- [ ] **Step 1: Mover los requisitos**

Run: `git mv application_requeriments.md docs/requirements.md`

- [ ] **Step 2: Corregir `.gitignore` para subcarpetas**

Quitar la `/` inicial de `/dist`, `/node_modules`, `/build` y `/tmp`, y añadir:

```gitignore
coverage
.env
.env.*
!.env.example
```

- [ ] **Step 3: Verificar que se ignoran los artefactos anidados**

Run: `mkdir -p backend frontend && git check-ignore backend/dist frontend/dist backend/node_modules frontend/coverage backend/.env frontend/.env.local`
Expected: imprime las 6 rutas. Luego `git check-ignore backend/.env.example` no imprime nada (exit 1).

- [ ] **Step 4: Crear el README raíz esqueleto**

Secciones: título "Shop Checkout", descripción de una línea (sin el nombre de la pasarela), `## Architecture` (monorepo, enlace a `docs/requirements.md`), `## Backend` → `backend/README.md`, `## Frontend` → `frontend/README.md`, `## Test coverage` (pendiente), `## Deployment` (pendiente), `## AI assistance` (se usó un asistente de IA para programar).

- [ ] **Step 5: Comprobar que no aparece el nombre de la pasarela y hacer commit**

Run: `git grep -i <nombre-pasarela>` → sin salida.

```bash
git add -A && git commit -m "chore: set up monorepo layout, docs folder and gitignore"
```

---

### Task 2: Scaffold del backend (NestJS) con endpoint de salud

**Files:**
- Create: `backend/` (generado por el CLI)
- Create: `backend/src/health/health.controller.ts`, `backend/src/health/health.controller.spec.ts`
- Modify: `backend/src/app.module.ts`, `backend/package.json` (configuración de Jest), `backend/test/app.e2e-spec.ts`
- Create: `backend/README.md`, `backend/.env.example`

**Interfaces:**
- Produces: `GET /health` → `200 { "status": "ok" }`, que usará el despliegue (fase 6). Scripts `npm test`, `npm run test:cov`, `npm run test:e2e`, `npm run start:dev`.

- [ ] **Step 1: Generar el proyecto**

Run: `npx @nestjs/cli@latest new backend --package-manager npm --skip-git --strict`
Expected: carpeta `backend/` creada; `cd backend && npm test` en PASS.

- [ ] **Step 2: Quitar el ejemplo del template**

Borrar `app.controller.ts`, `app.service.ts`, `app.controller.spec.ts` y sus referencias en `app.module.ts`. Borrar `backend/.gitignore` si el CLI lo creó (manda el de la raíz).

- [ ] **Step 3: Escribir el test fallido**

```ts
// backend/src/health/health.controller.spec.ts
describe('HealthController', () => {
  it('returns status ok', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok' });
  });
});
```

Y en `test/app.e2e-spec.ts`: `GET /health` espera `200` y body `{ status: 'ok' }`.

- [ ] **Step 4: Verificar que falla**

Run: `cd backend && npm test -- health`
Expected: FAIL, "Cannot find module './health.controller'".

- [ ] **Step 5: Implementar `HealthController.check(): { status: 'ok' }`**

Controller `@Controller('health')` con `@Get()`, registrado en `AppModule`.

- [ ] **Step 6: Verificar que pasa**

Run: `npm test && npm run test:e2e`
Expected: PASS en los dos.

- [ ] **Step 7: Activar el umbral de cobertura**

En `package.json` → `jest`: `coverageThreshold.global` = 80 para `lines`, `branches`, `functions` y `statements`; `collectCoverageFrom` excluye `main.ts`, `*.module.ts` y `*.spec.ts`.
Run: `npm run test:cov` → PASS con 100 %. Para comprobar el umbral, sube temporalmente `lines` a 101: debe fallar. Devuélvelo a 80.

- [ ] **Step 8: README y `.env.example`**

`backend/README.md`: requisitos (Node 26), `npm ci`, `npm run start:dev`, `npm test`, `npm run test:cov`. `.env.example`: `PORT=3000` (en la fase 1 se añaden las variables de la base de datos y de la pasarela). Añadir el enlace en la sección `## Backend` del README raíz.

- [ ] **Step 9: Verificación limpia y commit**

Run: `rm -rf node_modules && npm ci && npm run test:cov && npm run build` → todo en PASS; `git grep -i <nombre-pasarela>` → sin salida.

```bash
git add backend README.md && git commit -m "feat(backend): scaffold NestJS app with health endpoint and coverage threshold"
```

---

### Task 3: Scaffold del frontend (React + Vite) con Jest

**Files:**
- Create: `frontend/` (generado con create-vite, template `react-ts`)
- Create: `frontend/jest.config.cjs`, `frontend/tsconfig.jest.json`, `frontend/src/setupTests.ts`, `frontend/src/App.test.tsx`
- Modify: `frontend/src/App.tsx`, `frontend/package.json`
- Create: `frontend/README.md`, `frontend/.env.example`

**Interfaces:**
- Produces: `App` renderiza un `<h1>` con el texto "Shop" (lo sustituye el router en la fase 3). Scripts `npm test`, `npm run test:cov`, `npm run dev`, `npm run build`.

- [ ] **Step 1: Generar el proyecto**

Run: `npm create vite@latest frontend -- --template react-ts` (si pregunta si instalar y arrancar, responder No). Después: `cd frontend && npm install`.

- [ ] **Step 2: Instalar Jest y Testing Library**

Run: `npm i -D jest ts-jest jest-environment-jsdom @types/jest @testing-library/react @testing-library/jest-dom @testing-library/user-event identity-obj-proxy`

- [ ] **Step 3: Configurar Jest**

- `tsconfig.jest.json`: extiende `tsconfig.app.json` y sobrescribe `module: "commonjs"`, `moduleResolution: "node"`, `verbatimModuleSyntax: false`, `allowImportingTsExtensions: false`, `jsx: "react-jsx"` y `types: ["jest", "@testing-library/jest-dom"]`.
- `jest.config.cjs`: `testEnvironment: 'jsdom'`, transform `ts-jest` con `tsconfig: 'tsconfig.jest.json'`, `setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts']`, `moduleNameMapper` para `\\.(css|less|scss)$` → `identity-obj-proxy`, imágenes y SVG → un stub, y `^@/(.*)$` → `<rootDir>/src/$1` (el alias de shadcn). Umbral de cobertura global en 80; `collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/main.tsx', '!src/**/*.d.ts']`.
- `setupTests.ts`: `import '@testing-library/jest-dom';`
- `package.json` scripts: `"test": "jest"`, `"test:cov": "jest --coverage"`.

- [ ] **Step 4: Escribir el test fallido**

```tsx
// frontend/src/App.test.tsx
it('renders the shop title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Shop' })).toBeInTheDocument();
});
```

- [ ] **Step 5: Verificar que falla**

Run: `npm test`
Expected: FAIL, no encuentra el heading "Shop" (el template muestra "Vite + React").

- [ ] **Step 6: Reemplazar `App` por `<h1>Shop</h1>`**

Borrar del template los assets y el CSS de ejemplo que dejen de usarse.

- [ ] **Step 7: Verificar que pasa y que el umbral está activo**

Run: `npm run test:cov` → PASS. Para comprobar el umbral, sube temporalmente `lines` a 101: debe fallar. Devuélvelo a 80.

- [ ] **Step 8: README y `.env.example`**

`frontend/README.md`: `npm ci`, `npm run dev`, `npm test`, `npm run test:cov`, `npm run build`. `.env.example`: `VITE_API_URL=http://localhost:3000`. Añadir el enlace en la sección `## Frontend` del README raíz.

- [ ] **Step 9: Verificación limpia y commit**

Run: `rm -rf node_modules && npm ci && npm run test:cov && npm run build && npm run lint` → todo en PASS; `git grep -i <nombre-pasarela>` → sin salida.

```bash
git add frontend README.md && git commit -m "feat(frontend): scaffold React app with Jest and coverage threshold"
```
