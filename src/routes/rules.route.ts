import { Router } from "express";
import type { Router as RouterType } from "express";
import { RuleStatus, RiskLevel, RiskDecisionAction, Prisma } from "@innovabound-ecomm-platform/risk-db";
import { requireAuth, requireAdmin, AuthenticatedRequest } from "../middleware/auth.js";
import { parsePageParams, paginate } from "../common/http/index.js";
import { z } from "zod";
import { getRiskPrisma } from "../lib/db.js";

const prisma = getRiskPrisma();
const router: RouterType = Router();

// Schemas
const createRuleSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1),
  description: z.string().optional(),
  conditions: z.record(z.unknown()),
  riskLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  scoreImpact: z.number().int(),
  action: z.enum(["APPROVE", "DECLINE", "REVIEW", "CHALLENGE", "RATE_LIMIT"]).optional(),
  priority: z.number().int().default(100),
  status: z.enum(["ACTIVE", "INACTIVE", "TEST_MODE"]).default("INACTIVE"),
});

/**
 * @openapi
 * /api/risk/rules:
 *   get:
 *     tags: [Rules]
 *     summary: List risk rules
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ACTIVE, INACTIVE, TEST_MODE]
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
 *         description: Paginated list of rules
 */
router.get("/", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { page, pageSize } = parsePageParams(req.query);
  const { status } = req.query;
  
  const where: Record<string, unknown> = {};
  if (status) where.status = status as RuleStatus;
  
  const [rules, total] = await Promise.all([
    prisma.riskRule.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { priority: "asc" },
    }),
    prisma.riskRule.count({ where }),
  ]);
  
  res.json(paginate(rules, total, page, pageSize));
});

/**
 * @openapi
 * /api/risk/rules:
 *   post:
 *     tags: [Rules]
 *     summary: Create a risk rule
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
 *               - name
 *               - code
 *               - conditions
 *               - riskLevel
 *               - scoreImpact
 *     responses:
 *       201:
 *         description: Rule created
 */
router.post("/", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const data = createRuleSchema.parse(req.body);
    
    const rule = await prisma.riskRule.create({
      data: {
        code: data.code,
        name: data.name,
        description: data.description,
        conditions: data.conditions as Prisma.InputJsonValue,
        riskLevel: data.riskLevel as RiskLevel,
        scoreImpact: data.scoreImpact,
        action: data.action as RiskDecisionAction | undefined,
        priority: data.priority,
        status: data.status as RuleStatus,
        createdBy: req.user?.id,
      },
    });
    
    res.status(201).json({ success: true, data: rule });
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
 * /api/risk/rules/{id}:
 *   get:
 *     tags: [Rules]
 *     summary: Get rule by ID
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
 *         description: Rule details
 */
router.get("/:id", requireAuth, requireAdmin, async (req, res) => {
  const rule = await prisma.riskRule.findUnique({
    where: { uuid: req.params.id },
  });
  
  if (!rule) {
    return res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Rule not found",
      },
    });
  }
  
  res.json({ success: true, data: rule });
});

/**
 * @openapi
 * /api/risk/rules/{id}:
 *   patch:
 *     tags: [Rules]
 *     summary: Update a rule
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
 *         description: Rule updated
 */
router.patch("/:id", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const data = createRuleSchema.partial().parse(req.body);
    
    const rule = await prisma.riskRule.update({
      where: { uuid: req.params.id },
      data: {
        code: data.code,
        name: data.name,
        description: data.description,
        conditions: data.conditions ? data.conditions as Prisma.InputJsonValue : undefined,
        riskLevel: data.riskLevel as RiskLevel | undefined,
        scoreImpact: data.scoreImpact,
        action: data.action as RiskDecisionAction | undefined,
        priority: data.priority,
        status: data.status as RuleStatus | undefined,
        updatedBy: req.user?.id,
      },
    });
    
    res.json({ success: true, data: rule });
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
 * /api/risk/rules/{id}:
 *   delete:
 *     tags: [Rules]
 *     summary: Delete a rule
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
 *         description: Rule deleted
 */
router.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  await prisma.riskRule.delete({
    where: { uuid: req.params.id },
  });
  
  res.json({ success: true, message: "Rule deleted" });
});

export default router;
