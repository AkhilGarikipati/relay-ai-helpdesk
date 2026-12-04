// Swagger/OpenAPI setup. Endpoints are documented with @openapi comments in src/routes/*.js.
// Shared pieces (response shapes, errors, auth) live here so every route can $ref them.
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');

const definition = {
  openapi: '3.0.3',
  info: {
    title: 'Relay AI Helpdesk API',
    version: '0.1.0',
    description:
      'REST API for Relay. While mock auth is on, click "Authorize" and enter a role ' +
      '(customer, agent or admin) to test protected endpoints.',
  },
  // Applies to every endpoint unless a route sets its own `security`.
  // Ziang: when real auth lands, swap mockRole for the real scheme here (one-line change).
  security: [{ mockRole: [] }],
  components: {
    securitySchemes: {
      mockRole: {
        type: 'apiKey',
        in: 'header',
        name: 'x-mock-role',
        description: 'TEMPORARY: customer, agent or admin',
      },
    },
    parameters: {
      IdParam: {
        in: 'path',
        name: 'id',
        required: true,
        schema: { type: 'string', example: '650000000000000000000001' },
        description: 'MongoDB ObjectId',
      },
      PageParam: { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
      LimitParam: {
        in: 'query',
        name: 'limit',
        schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
      },
    },
    schemas: {
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: { description: 'The payload (object or array)' },
          meta: {
            type: 'object',
            description: 'Only on paginated lists',
            properties: {
              page: { type: 'integer' },
              limit: { type: 'integer' },
              total: { type: 'integer' },
              totalPages: { type: 'integer' },
            },
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              message: { type: 'string', example: 'Validation failed' },
              details: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { field: { type: 'string' }, message: { type: 'string' } },
                },
              },
            },
          },
        },
      },
    },
    responses: {
      BadRequest: {
        description: 'Invalid input',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      Unauthorized: {
        description: 'Not signed in',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      Forbidden: {
        description: 'Signed in, but this role is not allowed',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      NotFound: {
        description: 'Resource not found',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
    },
  },
};

module.exports = swaggerJsdoc({
  definition,
  apis: [path.join(__dirname, '../routes/*.js').split(path.sep).join('/')],
});
