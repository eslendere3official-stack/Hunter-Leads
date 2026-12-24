import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 500,
    public readonly code = 'INTERNAL_ERROR',
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AppError';
  }
}

export const notFoundHandler: RequestHandler = (request, response) => {
  response.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `No existe la ruta ${request.method} ${request.path}.`,
    },
  });
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  _next,
) => {
  // Los fallos del servidor y de los proveedores deben poder diagnosticarse en los logs.
  if (!(error instanceof ZodError)) {
    if (!(error instanceof AppError) || error.statusCode >= 500) {
      request.log?.error({ err: error }, 'La solicitud falló');
    }
  }

  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Los datos enviados no son válidos.',
        details: error.issues,
      },
    });
    return;
  }

  if (error instanceof Error && error.name === 'TimeoutError') {
    response.status(504).json({
      error: {
        code: 'PROVIDER_TIMEOUT',
        message: 'El proveedor externo superó el tiempo máximo de respuesta.',
      },
    });
    return;
  }

  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      error: { code: error.code, message: error.message },
    });
    return;
  }

  response.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Se produjo un error inesperado.',
    },
  });
};
