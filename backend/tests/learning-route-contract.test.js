const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

// Captured from the TypeScript routers before conversion, including declaration order.
const routes = {
  "course": [
    "GET /courses/lecturer",
    "POST /courses/draft",
    "GET /courses/draft/:courseGroupId",
    "PUT /courses/draft/:courseGroupId",
    "POST /courses/:courseGroupId/publish",
    "DELETE /courses/draft/:courseGroupId",
    "PATCH /courses/draft/:courseGroupId/unpublish",
    "GET /courses",
    "GET /courses/pagination",
    "GET /courses/:id",
    "POST /courses",
    "PUT /courses/:id",
    "DELETE /courses/:id",
    "GET /admin/courses"
  ],
  "class": [
    "GET /classes",
    "GET /classes/:id",
    "POST /classes",
    "PUT /classes/:id"
  ],
  "syllabus": [
    "GET /syllabi",
    "GET /syllabi/:id",
    "GET /courses/:courseId/syllabi",
    "POST /syllabi",
    "PUT /syllabi/:id",
    "POST /courses/:courseId/syllabi/bulk",
    "PUT /courses/:courseId/syllabus",
    "DELETE /syllabi/:id"
  ],
  "schedule": [
    "GET /schedules/my-upcoming",
    "GET /schedules",
    "GET /schedules/:id",
    "POST /schedules",
    "POST /schedules/bulk",
    "PUT /schedules/:id",
    "DELETE /schedules/:id"
  ],
  "classenrollment": [
    "GET /class-enrollments/myclasses",
    "GET /class-enrollments",
    "POST /class-enrollments",
    "POST /class-enrollments/bulk",
    "PUT /class-enrollments/:id",
    "DELETE /class-enrollments/:id"
  ],
  "announcement": [
    "GET /announcements/my",
    "GET /announcements",
    "GET /announcements/:id",
    "POST /announcements",
    "PUT /announcements/:id",
    "DELETE /announcements/:id"
  ]
};
const routerPath = name => path.join(__dirname, '../src/routers', name + '.router.js');
function loadRouter(name) {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (/controllers\/(CourseController|ClassController|CourseSyllabusController|ScheduleController|ClassEnrollmentController|AnnouncementController)$/.test(request)) {
      const handler = () => { throw new Error('controller boundary reached'); };
      return new Proxy({}, { get: () => new Proxy({}, { get: () => handler }) });
    }
    if (request.endsWith('/upload.middleware')) return { uploadCourseImage: { single: () => (req, res, next) => next() } };
    return original.call(this, request, parent, ...rest);
  };
  try { return require(routerPath(name)); } finally { Module._load = original; }
}

// The course, class, enrollment, schedule and syllabus routes are now served by one staging/learning router,
// in the same per-domain order as the captured routes above.
const learningRouterPath = path.join(__dirname, '../src/routers/learning.router.js');
const learningRoutes = [...routes.course, ...routes.class, ...routes.classenrollment, ...routes.schedule, ...routes.syllabus];
function loadLearningRouter() {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (request.endsWith('/upload.middleware')) return { uploadCourseImage: { single: () => (req, res, next) => next() }, };
    return original.call(this, request, parent, ...rest);
  };
  try { return require(learningRouterPath); } finally { Module._load = original; }
}

test('learning routers retain TypeScript route methods, paths, and order', () => {
  assert.ok(fs.existsSync(learningRouterPath), 'staging learning router must exist');
  const actual = loadLearningRouter().stack.filter(layer => layer.route).map(({route}) => Object.keys(route.methods)[0].toUpperCase() + ' ' + route.path);
  assert.deepEqual(actual, learningRoutes);
  const announcement = loadRouter('announcement').stack.filter(layer => layer.route).map(({route}) => Object.keys(route.methods)[0].toUpperCase() + ' ' + route.path);
  assert.deepEqual(announcement, routes.announcement);
});

