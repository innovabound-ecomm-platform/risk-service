import { Router } from "express";
import type { Router as RouterType } from "express";
import { RiskLevel } from "@innovabound-ecomm-platform/risk-db";
import { requireAuth, requireAdmin, AuthenticatedRequest } from "../middleware/auth.js";
import { parsePageParams, paginate } from "../common/http/index.js";
import { z } from "zod";
import { getRiskPrisma } from "../lib/db.js";

const prisma = getRiskPrisma();
const router: RouterType = Router();

// Schemas
const assessOrderSchema = z.object({
  orderId: z.string(),
  userId: z.string().optional(),
  sessionId: z.string().optional(),
  orderAmount: z.number().int().positive(),
  ipAddress: z.string().optional(),
  deviceFingerprint: z.string().optional(),
  billingAddress: z.object({
    country: z.string(),
    postalCode: z.string().optional(),
  }).optional(),
  shippingAddress: z.object({
    country: z.string(),
    postalCode: z.string().optional(),
  }).optional(),
});

/**
 * @openapi
 * /api/risk/assess:
 *   post:
 *     tags: [Risk Assessment]
 *     summary: Assess risk for an order
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - orderId
 *               - orderAmount
 *             properties:
 *               orderId:
 *                 type: string
 *               userId:
 *                 type: string
 *               orderAmount:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Risk assessment result
 */
router.post("/assess", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const data = assessOrderSchema.parse(req.body);
    
    // Simple risk scoring logic (placeholder)
    let riskScore = 0;
    const signals: string[] = [];
    
    // Check for high-value order
    if (data.orderAmount > 100000) { // $1000+
      riskScore += 200;
      signals.push("HIGH_VALUE_ORDER");
    }
    
    // Determine risk level
    let riskLevel: RiskLevel = "LOW";
    if (riskScore >= 600) riskLevel = "HIGH";
    else if (riskScore >= 400) riskLevel = "MEDIUM";
    
    // Create decision record
    const decision = await prisma.riskDecision.create({
      data: {
        orderId: data.orderId,
        userId: data.userId,
        sessionId: data.sessionId,
        action: riskLevel === "HIGH" ? "REVIEW" : "APPROVE",
        riskLevel,
        riskScore,
        signals: { signals },
        requiresReview: riskLevel === "HIGH",
        createdBy: req.user?.id,
      },
    });
    
    res.json({
      success: true,
      data: {
        decisionId: decision.uuid,
        action: decision.action,
        riskLevel: decision.riskLevel,
        riskScore: decision.riskScore,
        requiresReview: decision.requiresReview,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request data",
          details: error.errors,
        },
      });
    }
    throw error;
  }
});

/**
 * @openapi
 * /api/risk/decisions:
 *   get:
 *     tags: [Risk Assessment]
 *     summary: List risk decisions
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: pageSize
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Paginated list of decisions
 */
router.get("/decisions", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { page, pageSize } = parsePageParams(req.query);
  
  const [decisions, total] = await Promise.all([
    prisma.riskDecision.findMany({
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { decidedAt: "desc" },
    }),
    prisma.riskDecision.count(),
  ]);
  
  res.json(paginate(decisions, total, page, pageSize));
});

/**
 * @openapi
 * /api/risk/decisions/{id}:
 *   get:
 *     tags: [Risk Assessment]
 *     summary: Get risk decision by ID
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Risk decision details
 */
router.get("/decisions/:id", requireAuth, requireAdmin, async (req, res) => {
  const decision = await prisma.riskDecision.findUnique({
    where: { uuid: req.params.id },
  });
  
  if (!decision) {
    return res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Risk decision not found",
      },
    });
  }
  
  res.json({ success: true, data: decision });
});

export default router;
