# Backend Express and MongoDB Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the entire backend to readable JavaScript CommonJS on Node 22, Express 5, and MongoDB Community through Mongoose while preserving the existing API contract and protecting any MySQL data that must be retained.

**Architecture:** Keep the existing Express middleware stack, route mount order, 404 behavior, and API boundary by moving `src/index.js` to `src/app.js` with only required compatibility edits. Separate startup into `server.js`, validate environment before loading integration modules, await MongoDB before listening, and replace TypeORM repositories with Mongoose models and explicit serializers in dependency order. Keep SQL code and dependencies until Mongo tests and callers cover the replacement; data import and production cutover remain guarded by backup, dry-run, reconciliation, and explicit authorization.

**Tech Stack:** Node.js 22, CommonJS `.js`, Express 5, MongoDB Community replica set, Mongoose, `node:test`, ESLint flat config, Prettier, npm.

**Spec:** `docs/superpowers/specs/SPECS-Backend (1).md`; design: `docs/superpowers/specs/2026-11-09-backend-express-mongodb-design.md`.

## Global Constraints

- Runtime: Node 22; `engines.node` is `>=22 <23`.
- Backend language: JavaScript `.js`, CommonJS `require`/`module.exports`; no backend `tsc`, `ts-node`, `tsx`, `tsconfig`, or `dist` dependency.
- HTTP: Express 5.x; await MongoDB before `app.listen`; startup failure exits nonzero and does not accept requests.
- Database: MongoDB Community through Mongoose; use a one-node replica set for dev/test paths that exercise transactions.
- Preserve existing endpoint paths, HTTP methods, JSON shapes, cookies, `student`/`admin`/`teacher` roles, and numeric API IDs unless a separately identified caller migration is approved and planned.
- Keep Mongo `_id` as internal ObjectId and expose the legacy numeric `id`; generate IDs with per-collection atomic `$inc` counters, never `countDocuments()+1`.
- Explicitly name snake_case plural collections; serialize by allowlist and never expose `_id`, `__v`, passwordHash, OTP, or tokens.
- Keep current integrations (PayOS, Google, email, Cloudinary) where used; preserve existing environment variable names after inventory.
- Keep password bytes unchanged; normalize email before write; validate body/query/params and never assign to Express 5 `req.query`.
- Services accept selected input and actor `{ id, role }`, do not accept `req`/`res`; controllers own HTTP behavior.
- Use 2-space indentation, semicolons, single quotes, Prettier `printWidth: 100`; use kebab-case filenames and update callers in the same change.
- Do not inspect or print `.env` values. Do not run imports, destructive migrations, or cutover against a real DB without explicit authorization.

## Review Focus

- A MySQL row with missing optional values, legacy numeric IDs, unusual but valid dates, or an existing password hash imports without changing identity, password, relationship, or money values. Test the dry-run importer against fixtures with nulls, gaps in IDs, and boundary amounts (Task 10).
- Concurrent enrollment or duplicate webhook delivery creates only one enrollment/payment effect. Test unique-index races and repeated/concurrent events on a one-node replica set (Tasks 7 and 8).
- A stale failed webhook cannot downgrade a paid order, and a retry after registration-write failure repairs registration before ACK. Test reordered events and injected transaction failure (Task 8).
- Malicious Mongo operator objects or protected fields (`role`, owner IDs, `isVerified`, paid status) cannot change a record; malformed numeric route IDs reject before DB access. Test strict request validation and ID parsing (Tasks 4–7).
- Missing env, Mongo startup outage, invalid JSON, oversized body, duplicate key, and unexpected exception yield the required startup/HTTP behavior without leaking secrets or listening early. Test startup and error mapping (Tasks 2 and 4).

---

## Repository Map and Migration Ownership

Existing backend files are grouped below; plan tasks rename kebab-case modules as they are rewritten, updating every import/caller in the same task.

- Runtime/config: `backend/src/index.js` (Express middleware/routes/error pipeline to preserve), `backend/src/config/{env.js,database.js,cloudinary.js}`, `backend/package.json`, `backend/package-lock.json`, `backend/Dockerfile`, root `docker-compose.yml`, `backend/.env.example`, root/backend `.gitignore`.
- SQL persistence: `backend/src/models/DataSource.js`, `backend/src/models/entities/*.js` (User, Teacher, Course, Class, ClassEnrollment, Registration, Payment/Order, Schedule, CourseSyllabus, Post, Announcement), TypeORM migration, `backend/src/sample_data.sql`, `backend/scripts/check-migration-baseline.js`.
- Business modules: `backend/src/services/*.js`, `backend/src/controllers/*.js`, `backend/src/routers/*.js`, `backend/src/middlewares/*.js`, `backend/src/security/*`, `backend/src/utils/*`.
- Existing tests: `backend/tests/*.test.js`, `backend/tests/startup-contract-preload.cjs`, `backend/src/config/env.validation.test.js`, `backend/src/security/inputValidation.test.js`.
- Frontend contract callers to inspect (read-only unless a task below explicitly calls out an API contract change): `frontend/src/services/*.api.ts`, `frontend/src/services/apiClient.ts`, relevant pages/components found by searching service imports.

## Tasks

### Task 1: Capture baseline contracts and environment constraints

**Files:**
- Modify: `backend/tests/api-contract.test.js` only where current assertions omit method/path/status/body/cookie/role/ID.
- Create: `docs/superpowers/plans/backend-api-contract-inventory.md` (implementation artifact listing each existing route and caller).
- Read: all backend router/controller/service/entity files; frontend API services and their callers; `backend/.env.example`, compose, Dockerfile, and `.gitignore`.

**Interfaces:**
- Produces: route inventory columns `method`, `path`, auth/role, input, status/body, cookies, numeric IDs, frontend caller, and source file. Existing API contract is the baseline for later module tasks.

- [ ] **Step 1: Add contract assertions for unrecorded current routes**

  Assert each mounted route's method/path/order and auth boundary; capture representative response shapes and numeric route ID behavior from current controllers and frontend callers. Do not alter runtime code.

- [ ] **Step 2: Run the contract tests and record the baseline**

  Run from `backend`: `npm test -- --test-name-pattern='contract|routers|route'`.
  Expected: current route/contract tests pass, or any pre-existing failure is recorded with its exact output and not attributed to the migration.

- [ ] **Step 3: Complete the inventory**

  Inspect every router/controller/service/entity and every frontend API service. Record all route and data assumptions in `docs/superpowers/plans/backend-api-contract-inventory.md`; specifically resolve `CourseServiceGV` callers and the actual Payment/Order contract.

- [ ] **Step 4: Verify inventory coverage**

  Compare every `router.METHOD` declaration with the inventory and every frontend service URL with an inventory entry. Expected: no unaccounted route or API caller.

### Task 2: Establish Node 22 config, env validation, and safe startup boundaries

**Files:**
- Modify: `backend/src/config/env.js` (replace/normalize existing).
- Rename: `backend/src/index.js` to `backend/src/app.js`, preserving Express middleware, route order, 404 behavior, and `app` export; make only necessary compatibility edits.
- Create: `backend/src/server.js`, `backend/src/config/db.js`.
- Rename/modify: `backend/src/config/cloudinary.js` to `backend/src/config/cloudinary.config.js` and all consumers, including upload middleware.
- Modify: `backend/package.json`, `backend/package-lock.json`, `backend/.env.example`, `backend/Dockerfile`, `docker-compose.yml`, startup tests.
- Delete old path as part of rename: `backend/src/index.js`; delete `backend/src/config/database.js` after caller migration.

**Interfaces:**
- Produces: `loadEnv({ envFilePath, override = false })`, `validateEnv(env)`, `connectDatabase(uri)`, `createApp()`, and `startServer({ app, port, connectDatabase, disconnectDatabase })`.
- `app.js` exports the configured Express app without opening a listener and preserves current middleware/router order. `server.js` loads and validates env before requiring `app.js` (whose routers can initialize integrations), awaits DB, then listens and closes HTTP/DB on shutdown.

- [ ] **Step 1: Write failing config/startup tests**

  Assert `.env` is loaded once relative to backend using `override: false`; missing required keys fail before Cloudinary/PayOS/email clients initialize; importing `app.js` does not listen; DB rejection causes nonzero startup and no listening socket; shutdown closes HTTP and DB within timeout; the moved app preserves middleware order, route mounts, 404 contract, and CORS/CSP behavior from Task 1.

- [ ] **Step 2: Run the targeted tests and verify failure**

  Run: `npm test -- --test-name-pattern='environment|startup|listen|shutdown'`.
  Expected: DB-before-listen, env-before-integration, and import-without-listener assertions fail against current startup behavior; middleware/route preservation assertions pass after the move.

- [ ] **Step 3: Implement env/config and split app from server**

  Use `path.resolve(__dirname, '../../.env')` (or an equivalent path verified from `config/env.js`) and dotenv `override: false`. Move `index.js` to `app.js` and preserve its Express middleware, route mount order, 404, CORS/CSP and static/view setup; remove only env/startup/process-listener code that belongs in `server.js`. In `server.js`, load/validate env before requiring `app.js`, connect DB before `listen`, and own process shutdown handlers.

- [ ] **Step 4: Rename Cloudinary config and update its caller**

  Configure `cloudinary.config.js` from already validated Cloudinary variables; remove duplicate dotenv loading. Keep one CommonJS export and update `upload.middleware.js` import. Test the SDK `v2` export and upload storage configuration without printing credentials.

- [ ] **Step 5: Update scripts, Docker, compose, and env example**

  Set `main` to `src/server.js`, scripts to Node 22 direct execution, add `engines`, replace MySQL compose service/config with MongoDB Community configured as `rs0`, add a health check that waits for replica-set readiness, and use `MONGODB_URI=mongodb://mongo:27017/tuyensinh_education?replicaSet=rs0` for compose. Keep Mongo data volume named and separate; do not delete the existing MySQL volume.

- [ ] **Step 6: Run startup/config tests and inspect the diff**

  Run: `npm test -- --test-name-pattern='environment|startup|listen|shutdown|package|Docker'`.
  Expected: PASS; Mongo outage never binds port 3000. Verify route contract tests from Task 1 still pass.

### Task 3: Add common Mongoose ID, error, validation, and serialization foundations

**Files:**
- Create: `backend/src/models/counter.model.js`, `backend/src/services/id.service.js`, `backend/src/utils/app-error.js`, `backend/src/utils/response-handler.js`, `backend/src/middlewares/error.middleware.js`, `backend/src/validators/id.validator.js`, `backend/src/serializers/` module serializers as later modules require.
- Rename/modify: `backend/src/utils/responseHandler.js`, `backend/src/middlewares/validateParam.middleware.js`, input/security validation modules and their tests.
- Create tests under `backend/tests/` for counter, ID, error mapping, and serializer behavior.

**Interfaces:**
- Produces: `getNextId(collectionName, { session } = {}) -> Promise<number>` backed by atomic counter `$inc`; `parseNumericId(value) -> number`; `AppError(status, message, code)`; `successHandler(status, message, data = null)`, `errorHandler(status, message)`; `sendError(err, req, res, next)`.
- All serializers return only explicitly allowed API keys and keep legacy numeric `id`.

- [ ] **Step 1: Write failing tests for ID parsing/counters/response/error serialization**

  Cover positive safe integer strings, zero, negative, decimals, whitespace, non-digits, overflow; page/limit default 1/10, limit max 100, stable sort tie-breaker and filter/sort allowlists; concurrent counter increments yield unique increasing values; counters can participate in a session; response helper signatures and legacy JSON shape; no serializer emits `_id`, `__v`, `passwordHash`, OTP, or token; errors map JSON parse to 400, payload too large to 413, validation to 400, duplicate key 11000 to 409, rate limit to 429, unknown error to generic 500, and `headersSent` delegates to `next`.

- [ ] **Step 2: Run targeted tests and verify failure**

  Run: `npm test -- --test-name-pattern='numeric id|counter|serializer|error middleware|response handler'`.
  Expected: new tests fail because these Mongoose interfaces do not exist yet.

- [ ] **Step 3: Implement counter model and ID validator**

  Use explicit `counters` collection; unique counter key; atomic `findOneAndUpdate({ _id: collectionName }, { $inc: { sequence: 1 } }, { upsert: true, new: true, session })`. Never derive an ID from a document count.

- [ ] **Step 4: Implement AppError, response helpers, and error middleware**

  Trust only `AppError`/known application errors, redact secrets, add/use requestId in logs, and preserve `{ status, message, data? }` response convention and matching HTTP status.

- [ ] **Step 5: Implement numeric ID and serializer tests to green**

  Run the targeted tests from Step 2. Expected: PASS; malformed route IDs reject before model calls.

### Task 4: Convert User, Teacher, authentication, and upload identity paths

**Files:**
- Create: `backend/src/models/user.model.js`, `teacher.model.js`; `backend/src/serializers/user.serializer.js`, `teacher.serializer.js`; `backend/src/validators/auth.validator.js`, `user.validator.js`, `teacher.validator.js`.
- Rename/modify: `backend/src/services/AuthService.js`, `UserService.js`, `TeacherService.js`; `backend/src/controllers/AuthControllers.js`, `UserController.js`, `TeacherController.js`; `backend/src/routers/auth.router.js`, `user.router.js`, `teacher.router.js`; auth middleware, email service, Google integration as needed.
- Replace corresponding `backend/src/models/entities/User.js` and `Teacher.js` only after no active SQL caller remains.
- Tests: auth route contracts, user/teacher/auth service tests, serializer tests, validation tests.

**Interfaces:**
- Models use `id: Number` unique and required, internal ObjectId `_id`, explicit `users`/`teachers` collections, timestamps only where current behavior needs them; preserve all current fields.
- Services accept selected DTOs and actor `{ id, role }`; no service receives Express `req`/`res`.

- [ ] **Step 1: Add failing model/auth contract and security tests**

  Test password hash preservation, email normalization/unique index, optional `googleId` partial unique index (missing values remain absent), OTP hashing/expiry/attempt bounds, login/OTP/refresh rate limits, role/owner fields cannot be client-set, CSRF protection on cookie-authenticated state changes, cookie names/options/refresh/logout behavior match inventory, and user serializers omit secret fields after create and query.

- [ ] **Step 2: Run auth tests and verify failure**

  Run: `npm test -- --test-name-pattern='auth|user|teacher|OTP|Google|cookie'`.
  Expected: newly added model/security assertions fail before conversion.

- [ ] **Step 3: Implement user/teacher schemas and serializers**

  Explicitly map fields from current entities; add unique email and partial unique `googleId` indexes; turn off Mongoose virtual `id`; define methods only for model-level helpers.

- [ ] **Step 4: Convert auth/user/teacher services and controllers**

  Replace repository calls with Mongoose queries; keep bcrypt hashes, Google identity behavior, email and OTP flows; apply input allowlists and actor-based authorization. Keep route methods/paths and response contracts from Task 1.

- [ ] **Step 5: Run auth and route tests**

  Run: `npm test -- --test-name-pattern='auth|user|teacher|OTP|Google|cookie|route'`.
  Expected: PASS using isolated Mongo fixtures; all secret-field assertions pass.

### Task 5: Convert learning catalog and enrollment models/services

**Files:**
- Create: Mongoose models and serializers for `course`, `class`, `class-enrollment`, `course-syllabus`, `schedule`; validators for each resource.
- Rename/modify: `CourseService.js`, `CourseServiceGV.js`, `ClassService.js`, `ClassEnrollmentService.js`, `CourseSyllabusService.js`, `ScheduleService.js`; matching controllers and routers; `CourseController.js`, `ClassController.js`, `ClassEnrollmentController.js`, `CourseSyllabusController.js`, `ScheduleController.js`.
- Replace SQL entity files for Course, Class, ClassEnrollment, CourseSyllabus, Schedule once callers move.
- Tests: learning route contracts, entity/schema metadata equivalents, catalog/service authorization and enrollment tests.

**Interfaces:**
- Models use numeric legacy references (`teacherId`, `courseId`, `classId`, `userId`) and explicit plural snake_case collections; `ClassEnrollment` has unique compound index `(classId, userId)`.
- Export one service object per module with `findAll`, `findById`, `create`, `update`, `remove` where route semantics require them; preserve specialized current method names only for existing callers.

- [ ] **Step 1: Add failing schema, DTO, API, and authorization tests**

  Cover all current fields/enums and numeric references; `CourseServiceGV` route caller behavior; class/course ownership checks reused by read/update/delete/bulk; concurrent duplicate enrollment maps to conflict; enrollment uniqueness remains enforced by Mongo index; legacy route IDs reject malformed values before querying.

- [ ] **Step 2: Run learning tests and verify failure**

  Run: `npm test -- --test-name-pattern='learning|course|class|enrollment|schedule|syllabus|entity'`.
  Expected: new Mongoose contract assertions fail; baseline route tests remain attributable to existing code.

- [ ] **Step 3: Implement schemas, indexes, and serializers**

  Preserve entity fields and API relations; use numeric local/foreign fields or explicit virtual populate; do not populate numeric IDs as ObjectIds. Use `.lean()` only where document methods/getters/virtuals are not required.

- [ ] **Step 4: Convert catalog, class, syllabus, and schedule services**

  Replace TypeORM operators with safe Mongoose query builders; allowlist sort/filter fields; use stable sort with numeric `id` as tie breaker; preserve authorization and date behavior. Keep request validation in validators and business checks in services.

- [ ] **Step 5: Convert enrollment create/remove flows and test concurrent uniqueness**

  Create enrollment with unique compound index and catch duplicate key 11000 as application conflict; verify no check-then-insert race is relied upon.

- [ ] **Step 6: Run learning, route, and schema tests**

  Run: `npm test -- --test-name-pattern='learning|course|class|enrollment|schedule|syllabus|entity|route'`.
  Expected: PASS with Mongo test DB; route inventory assertions are unchanged.

### Task 6: Convert Registration, Payment, and PayOS transaction flows

**Files:**
- Create: `backend/src/models/registration.model.js`, `payment.model.js`; serializers and validators for registration/payment/webhook.
- Rename/modify: `RegistrationService.js`, `PaymentService.js`, `RegistrationController.js`, `PaymentController.js`, `registration.router.js`, `payment.router.js`; PayOS configuration/service helpers.
- Replace SQL entity files for Registration and Payment/Order after all callers move.
- Tests: commerce route contracts, payment service/webhook idempotency and transaction integration tests.

**Interfaces:**
- Keep current Payment API JSON and existing internal `Order` naming until inventory establishes a safe consistent rename; document mapping to `Payment` model if normalized.
- `processVerifiedWebhook(event)` verifies provider signature first, then applies state transition and registration creation in one Mongo session transaction; only a verified event can reach it.

- [ ] **Step 1: Add failing payment transaction and webhook tests**

  Cover verified signature, matching stored `orderCode` and amount, unique orderCode, idempotent repeated/concurrent webhook, stale failure cannot downgrade paid, paid event repairs missing registration before ACK, transaction rollback when registration write fails, provider timeout/retry, and no success based only on browser return URL. Use one-node replica-set Mongo test service.

- [ ] **Step 2: Run commerce tests and verify failure**

  Run: `npm test -- --test-name-pattern='payment|registration|webhook|commerce'`.
  Expected: transaction behavior tests fail until Mongoose session path is implemented.

- [ ] **Step 3: Implement payment and registration schemas/indexes**

  Add unique numeric `id`, unique `orderCode`, payment lookup index on `{ userId, createdAt }`, and a unique payment-source key for registrations created from payments. Do not add global unique `(userId, courseId)` registration index without proving guest/history semantics permit it.

- [ ] **Step 4: Convert registration and payment services/controllers**

  Keep provider link creation outside DB transaction; store idempotency/state before provider call and reconcile provider-success/DB-failure cases. Verify webhook with SDK before comparing persisted orderCode/amount and entering transaction. Use the same Mongo session for Payment and Registration updates.

- [ ] **Step 5: Run commerce tests on replica-set Mongo**

  Run: `npm test -- --test-name-pattern='payment|registration|webhook|commerce'`.
  Expected: PASS including concurrent and injected-failure integration cases; test runner must fail clearly if configured Mongo is standalone.

### Task 7: Convert posts, announcements, file upload, and remaining modules

**Files:**
- Create: `post.model.js`, `announcement.model.js`, corresponding serializers and validators.
- Rename/modify: Post and Announcement service/controller/router modules, `UploadController.js`, upload middlewares, `sanitize-html` policy, and response helpers.
- Replace SQL entity files for Post and Announcement after callers move.
- Tests: content route/service, upload validation and Cloudinary storage, XSS sanitizer contract.

**Interfaces:**
- Keep existing upload route and Cloudinary URL response shape; Multer storage consumes the renamed `cloudinary.config.js` export.
- Service methods receive validated values and actor, never request/response objects.

- [ ] **Step 1: Add failing post/announcement/upload tests**

  Cover HTML allowlist, scripts/event handlers/javascript URLs removed, upload file count/size limit, content sniff/extension/MIME validation (do not trust client MIME alone), upload errors mapped safely, allowed role behavior and output serializer allowlists. If Express serves HTML from `public`, assert CSP protects those HTML responses; do not treat API CSP as frontend protection.

- [ ] **Step 2: Run targeted tests and verify failure**

  Run: `npm test -- --test-name-pattern='post|announcement|upload|sanitize|Cloudinary'`.
  Expected: new validation/integration assertions fail before implementation.

- [ ] **Step 3: Implement content schemas/services/serializers**

  Preserve current fields and route response shapes; use explicit collection names and allowlist filters/sorts; retain sanitize-html allowlist.

- [ ] **Step 4: Implement upload checks and update renamed config import**

  Enforce maximum size/file count before Cloudinary transfer, validate actual file content plus extension and declared MIME, and return the existing upload DTO.

- [ ] **Step 5: Run targeted and route tests**

  Run: `npm test -- --test-name-pattern='post|announcement|upload|sanitize|Cloudinary|route'`.
  Expected: PASS, including no secret/config values in errors.

### Task 8: Replace SQL data tooling with guarded Mongo import/seed tooling

**Files:**
- Create only if Task 1 confirms retained MySQL data: `backend/scripts/migrate-mysql-to-mongo.js`, importer modules under `backend/scripts/migration/`, fixture tests, and backup/import instructions in `backend/README.md`.
- Modify: `backend/src/sample_data.sql` disposition; remove `backend/src/models/migrations/*`, `backend/scripts/check-migration-baseline.js`, and SQL-only tests only after Mongo equivalents pass.
- Add tests under `backend/tests/` for dry-run and repeatable import.

**Interfaces:**
- Import CLI has explicit `--dry-run` default, requires explicit source/target connection arguments or env, never drops collections, upserts by legacy numeric ID, reports per-collection counts/errors/relations/totals, initializes counters to imported max IDs, and exits nonzero on mismatch.

- [ ] **Step 1: Establish retained-data decision from read-only inventory**

  Determine whether real MySQL datasets require preservation without exposing credentials. Until verified, implement the preservation path. Do not connect to or mutate production DB as part of this task.

- [ ] **Step 2: Write fixture-based failing importer tests**

  Test null/optional fields, numeric ID gaps, password hash unchanged, dates/status/relationships preserved, VND totals unchanged, orphan/duplicate reporting, dry-run writes nothing, rerun is idempotent, counter starts at max legacy ID, and mismatch exits nonzero.

- [ ] **Step 3: Run importer tests and verify failure**

  Run: `npm test -- --test-name-pattern='mysql import|migration dry run|legacy data'`.
  Expected: importer interface tests fail before implementation.

- [ ] **Step 4: Implement dry-run and idempotent upsert path if data must be kept**

  Read source records in bounded batches; transform each legacy entity explicitly; upsert by numeric `id`; collect counts/checksums/relationship and amount totals; initialize counters after import; use a dedicated target DB name. Never delete or overwrite source SQL data.

- [ ] **Step 5: If only reproducible sample data exists, add explicit Mongo seed instead**

  Convert seed data only when Task 1 confirms it is authorized to recreate. Never auto-seed production at app startup.

- [ ] **Step 6: Run dry-run/repeatability tests**

  Run: `npm test -- --test-name-pattern='mysql import|migration dry run|legacy data'`.
  Expected: PASS; second import produces no duplicate records or monetary/relationship drift.

### Task 9: Remove SQL path and finish JavaScript/CommonJS naming cleanup

**Files:**
- Modify: all converted modules and callers in `backend/src/`, `backend/scripts/`, tests, `backend/package.json`, `backend/package-lock.json`.
- Delete after `rg` and tests prove unused: `backend/src/models/DataSource.js`, `backend/src/models/entities/*.js`, TypeORM migrations and baseline checker, SQL-only test fixtures, old `backend/src/config/database.js`. `src/index.js` is renamed to `src/app.js` in Task 2, not discarded.
- Rename remaining PascalCase/underscore layer files to kebab-case, including routers/controllers/services/middlewares/utils/tests as needed; update all `require()` callers.

**Interfaces:**
- No production backend source imports `typeorm`, `mysql2`, or `reflect-metadata`; package entry is `src/server.js` and Express app is `src/app.js`; source exports use intentional CommonJS and have no generated `__importDefault`/`__esModule` wrappers.

- [ ] **Step 1: Add failing static migration-cleanup assertions**

  Assert no backend runtime path references TypeORM/MySQL/DataSource, no script uses `tsc`/`ts-node`/`tsx`/`dist`, source names follow kebab-case except documented migration timestamp files, package dependencies omit SQL/runtime compiler packages, and all old require paths are absent.

- [ ] **Step 2: Run static assertions and verify the remaining references**

  Run: `npm test -- --test-name-pattern='package scripts|Docker starts|no TypeORM|CommonJS naming'`; run `rg -n 'typeorm|mysql2|reflect-metadata|__importDefault|__esModule|ts-node|\btsc\b|tsx|dist/' backend`.
  Expected before cleanup: failures/references identify only paths scheduled in this task or data archival docs.

- [ ] **Step 3: Rename remaining modules and repair callers**

  Use lowercase kebab-case names (`auth.controller.js`, `course.service.js`, `auth.middleware.js`, `response-handler.js`); preserve module interface and route order. Keep data archive/export separate from app runtime.

- [ ] **Step 4: Remove obsolete SQL/compiler dependencies and scripts**

  Remove TypeORM, mysql2, reflect-metadata and any direct TypeScript compiler packages only after no runtime/test caller requires them; update lockfile with npm install/ci workflow. Set `npm test` to `node --test --test-concurrency=1`, add lint/format scripts, add ESLint flat config and `.prettierrc` per spec.

- [ ] **Step 5: Run static checks and complete cleanup**

  Run: `npm run lint`; `npm run format:check`; `rg -n 'typeorm|mysql2|reflect-metadata|__importDefault|__esModule|ts-node|\btsc\b|tsx|dist/' backend`.
  Expected: lint/format pass; `rg` has no production/runtime match (data archive references must be explicitly documented and isolated).

### Task 10: Update documentation and environment examples

**Files:**
- Create/modify: `backend/README.md`, `backend/.env.example`, root `README.md` only where it describes backend stack/run commands, `docker-compose.yml`.
- Review: root `README.md` currently describes TypeORM/MySQL in project tree; keep frontend documentation unchanged.

**Interfaces:**
- Documents provide verified Node 22, Mongo replica set, env variable, npm command, import/backup, and integration setup matching implementation.

- [ ] **Step 1: Add documentation contract assertions or checklist**

  Check that example env names match `validateEnv`, package scripts exist, compose Mongo URI resolves from backend container, and migration docs clearly distinguish dry-run, local import, and guarded real cutover.

- [ ] **Step 2: Update docs and examples**

  Document `npm ci`, `npm run dev`, `npm run lint`, `npm run format:check`, `npm test`, `npm start`; replica-set initialization once per fresh local Mongo instance; backup/restore and importer command; no secret values. Remove stale TypeORM/MySQL running instructions while describing retained SQL backup only if applicable.

- [ ] **Step 3: Verify docs against runtime config**

  Run the documentation config assertion from Step 1. Expected: PASS; no stale backend instruction points to `src/index.js`, MySQL env, or TypeORM.

### Task 11: Full acceptance and cutover readiness review

**Files:**
- Modify any failing contract/integration tests in `backend/tests/` and `backend/src/**/__tests__` equivalent locations.
- No production DB writes in this task.

**Interfaces:**
- The acceptance surface is the complete current API contract inventory plus the spec's Mongo/startup/security/transaction requirements.

- [ ] **Step 1: Run all unit, contract, and integration tests on isolated replica-set Mongo**

  Run from `backend`: `npm test`.
  Expected: every existing contract meaning is retained, every Mongo integration test passes, and failures due to absent credentials/DB are reported separately rather than skipped silently.

- [ ] **Step 2: Run lint and formatting checks**

  Run: `npm run lint`; `npm run format:check`.
  Expected: both exit 0.

- [ ] **Step 3: Run fresh-install and startup smoke checks**

  Run: `npm ci`; start compose Mongo replica set; `npm start`; request a health/API route; stop process and verify clean HTTP/DB shutdown. Also stop Mongo and verify backend exits nonzero without binding port 3000.
  Expected: clean install and healthy startup succeed, DB outage never accepts requests.

- [ ] **Step 4: Review security, API compatibility, and migration reconciliation**

  Compare implementation against Task 1 inventory; inspect serializer output for all create/list/detail/populate paths; verify no protected field can be mass-assigned; if retained-data import exists, review dry-run reconciliation output and backup/rollback procedure.
  Expected: all routes accounted for, no leaked secrets, totals/relationships reconcile, and no destructive action has occurred on production.

- [ ] **Step 5: Report cutover prerequisites without performing production cutover**

  Record whether data retention was needed, backup status, reconciliation result, outstanding integrations/credentials, and exact rollback path. Production cutover or writes require explicit authorization and an agreed downtime/rollback window.

## Dependency Order

`Task 1 → Task 2 → Task 3 → Task 4 → Task 5 → Task 6 → Task 7 → Task 8 → Task 9 → Task 10 → Task 11`.

Within Tasks 4–7, model/serializer/validator tests precede service/controller conversion. Do not remove SQL entities/dependencies before their final callers and tests have moved. Data import can be implemented alongside code conversion, but real DB access/cutover is outside this plan until separately authorized.
