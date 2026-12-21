// OpenAPI 3.1 description of the public API. Served at /api/v1/openapi.json.
const book = {
  type: "object",
  properties: {
    id: { type: "string", example: "OL893414W" }, title: { type: "string" }, subtitle: { type: ["string", "null"] },
    authors: { type: "array", items: { type: "string" } }, first_published: { type: ["integer", "null"] }, pages: { type: ["integer", "null"] },
    genres: { type: "array", items: { type: "string" } }, cover_url: { type: ["string", "null"] }, url: { type: "string" },
    open_library: { type: "object", properties: { url: { type: "string" }, rating: { type: ["number", "null"] }, ratings: { type: "integer" }, readers: { type: "integer" } } },
  },
};
const entry = {
  type: "object",
  properties: {
    id: { type: "string" }, title: { type: "string" }, authors: { type: "string" }, status: { enum: ["want", "reading", "read", "dnf"] },
    rating: { type: ["number", "null"] }, page: { type: "integer" }, pages: { type: ["integer", "null"] }, percent: { type: ["number", "null"] },
    started_at: { type: ["string", "null"], format: "date-time" }, finished_at: { type: ["string", "null"], format: "date-time" }, cover_url: { type: ["string", "null"] },
  },
};
const err = { description: "Error", content: { "application/json": { schema: { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } } } } } } } };
const ok = (schema: object, description = "OK") => ({ description, content: { "application/json": { schema } } });
const idParam = { name: "id", in: "path", required: true, schema: { type: "string", pattern: "^OL\\d+W$" } };
const userParam = { name: "username", in: "path", required: true, schema: { type: "string" } };

export const openapi = {
  openapi: "3.1.0",
  info: {
    title: "Librex API",
    version: "1.0.0",
    description: "Read the catalog and public reading activity without a key (60 requests per minute per IP). Read and write your own library with a personal key from Settings (120 requests per minute per key).",
  },
  servers: [{ url: "/api/v1" }],
  components: { securitySchemes: { key: { type: "http", scheme: "bearer", description: "A personal key that starts with lx_" } } },
  paths: {
    "/search": { get: { summary: "Search the catalog", parameters: [{ name: "q", in: "query", required: true, schema: { type: "string" } }, { name: "limit", in: "query", schema: { type: "integer", maximum: 50 } }], responses: { 200: ok({ type: "object", properties: { total: { type: "integer" }, took_ms: { type: "number" }, results: { type: "array", items: book } } }), 400: err } } },
    "/books/{id}": { get: { summary: "One book with Librex community data", parameters: [idParam], responses: { 200: ok(book), 404: err } } },
    "/books/{id}/similar": { get: { summary: "Nearest books by embedding similarity", parameters: [idParam], responses: { 200: ok({ type: "object" }), 404: err } } },
    "/isbn/{isbn}": { get: { summary: "Look a book up by ISBN-10 or ISBN-13", parameters: [{ name: "isbn", in: "path", required: true, schema: { type: "string" } }], responses: { 200: ok(book), 404: err } } },
    "/users/{username}": { get: { summary: "A public reader's profile summary", parameters: [userParam], responses: { 200: ok({ type: "object" }), 404: err } } },
    "/users/{username}/reading": { get: { summary: "What a public reader is reading now, with page progress", parameters: [userParam], responses: { 200: ok({ type: "object", properties: { reading: { type: "array", items: entry } } }), 404: err } } },
    "/me": { get: { summary: "The key owner's profile", security: [{ key: [] }], responses: { 200: ok({ type: "object" }), 401: err } } },
    "/me/display": {
      get: {
        summary: "Compact ASCII payload for small displays: up to 3 books in progress and the yearly goal with today's even-pace mark",
        security: [{ key: [] }],
        responses: {
          200: ok({
            type: "object",
            properties: {
              v: { const: 1 }, name: { type: "string" }, refresh_s: { type: "integer" },
              reading: { type: "array", maxItems: 3, items: { type: "object", properties: { title: { type: "string" }, author: { type: "string" }, page: { type: "integer" }, pages: { type: "integer" } } } },
              goal: { type: ["object", "null"], properties: { kind: { enum: ["books", "pages"] }, target: { type: "integer" }, done: { type: "integer" }, expected: { type: "number" } } },
            },
          }),
          401: err,
        },
      },
    },
    "/me/library": { get: { summary: "Your library", security: [{ key: [] }], parameters: [{ name: "status", in: "query", schema: { enum: ["want", "reading", "read", "dnf"] } }], responses: { 200: ok({ type: "object", properties: { results: { type: "array", items: entry } } }), 401: err } } },
    "/me/library/{id}": {
      put: {
        summary: "Add or update a book in your library",
        security: [{ key: [] }],
        parameters: [idParam],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["status"], properties: { status: { enum: ["want", "reading", "read", "dnf"] }, rating: { type: ["number", "null"], minimum: 0.25, maximum: 5, multipleOf: 0.25 }, page: { type: "integer", minimum: 0 } } } } } },
        responses: { 200: ok(entry), 401: err, 404: err, 422: err },
      },
      delete: { summary: "Remove a book from your library", security: [{ key: [] }], parameters: [idParam], responses: { 200: ok({ type: "object" }), 401: err, 404: err } },
    },
    "/me/export": { get: { summary: "Everything in your account as JSON", security: [{ key: [] }], responses: { 200: ok({ type: "object" }), 401: err } } },
  },
};
