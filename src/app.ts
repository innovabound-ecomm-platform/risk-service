import express, { Application, Request, Response, NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";

import { config } from "./config/index.js";
import { logger } from "./config/logger.js";
import { AppError } from "./common/errors/AppError.js";

import assessmentRoutes from "./routes/assessment.route.js";
import listsRoutes from "./routes/lists.route.js";
import rulesRoutes from "./routes/rules.route.js";
import settingsRoutes from "./routes/settings.route.js";
import { healthRoutes } from "./health/health.routes.js";

export function createApp(): Application {
  const app: Application = express();

  // Middleware
  app.use(cors({
    origin: [
      "http://localhost:3000",
      "http://localhost:3002",
      "http://localhost:3003",
      "http://localhost:3100",
    ],
    credentials: true,
  }));
  app.use(express.json());
  app.use(cookieParser());

  // Swagger/OpenAPI configuration
  const swaggerOptions: swaggerJsdoc.Options = {
    definition: {
      openapi: "3.0.3",
      info: {
        title: "Risk Service API",
        version: "1.0.0",
        description: "API for risk assessment, fraud detection, and security management for the e-commerce platform.",
        contact: {
          name: "Innovabound E-Commerce Platform",
        },
      },
      servers: [
        {
          url: `http://localhost:${config.PORT}`,
          description: "Development server",
        },
      ],
      tags: [
        { name: "Risk Assessment", description: "Order risk assessment and scoring" },
        { name: "Lists", description: "Block/Allow list management" },
        { name: "Rules", description: "Risk rule configuration" },
        { name: "Settings", description: "Risk settings configuration" },
        { name: "Health", description: "Service health endpoints" },
      ],
      components: {
        securitySchemes: {
          cookieAuth: {
            type: "apiKey",
            in: "cookie",
            name: "access_token",
          },
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
          },
        },
      },
    },
    apis: ["./src/routes/*.ts", "./src/routes/*.js"],
  };

  const swaggerSpec = swaggerJsdoc(swaggerOptions);

  // Swagger UI
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customCss: ".swagger-ui .topbar { display: none }",
    customSiteTitle: "Risk Service API Documentation",
  }));

  // JSON spec endpoint
  app.get("/api-docs.json", (_req: Request, res: Response) => {
    res.setHeader("Content-Type", "application/json");
    res.send(swaggerSpec);
  });

  // ReDoc endpoint
  app.get("/redoc", (_req: Request, res: Response) => {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Risk Service API Documentation</title>
          <meta charset="utf-8"/>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <link href="https://fonts.googleapis.com/css?family=Montserrat:300,400,700|Roboto:300,400,700" rel="stylesheet">
          <style>body { margin: 0; padding: 0; }</style>
        </head>
        <body>
          <redoc spec-url='/api-docs.json'></redoc>
          <script src="https://cdn.redoc.ly/redoc/latest/bundles/redoc.standalone.js"></script>
        </body>
      </html>
    `);
  });

  // Health endpoints
  app.use("/health", healthRoutes);

  // API Routes
  app.use("/api/risk", assessmentRoutes);
  app.use("/api/risk/lists", listsRoutes);
  app.use("/api/risk/rules", rulesRoutes);
  app.use("/api/risk/settings", settingsRoutes);

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: `Route ${req.method} ${req.path} not found`,
      },
    });
  });

  // Global error handler
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    // Handle known AppError instances
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      });
    }

    // Handle standard Error instances
    if (err instanceof Error) {
      logger.error("Unhandled error", err, {
        path: req.path,
        method: req.method,
      });

      return res.status(500).json({
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: config.NODE_ENV === "development" ? err.message : "Internal server error",
        },
      });
    }

    // Unknown error type
    logger.error("Unknown error type", new Error(String(err)));
    return res.status(500).json({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      },
    });
  });

  return app;
}
