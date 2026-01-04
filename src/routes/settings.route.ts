import { Router } from "express";
import type { Router as RouterType } from "express";
import { requireAuth, requireAdmin, AuthenticatedRequest } from "../middleware/auth.js";
import { z } from "zod";
import { getRiskPrisma } from "../lib/db.js";

const prisma = getRiskPrisma();
const router: RouterType = Router();

// Schemas
const updateSettingsSchema = z.object({
  declineThreshold: z.number().int().min(0).max(1000).optional(),
  reviewThreshold: z.number().int().min(0).max(1000).optional(),
  challengeThreshold: z.number().int().min(0).max(1000).optional(),
  maxOrdersPerHour: z.number().int().positive().optional(),
  maxOrdersPerDay: z.number().int().positive().optional(),
  maxValuePerHour: z.number().int().positive().optional(),
  maxValuePerDay: z.number().int().positive().optional(),
  enableDeviceFingerprinting: z.boolean().optional(),
  enableIPIntelligence: z.boolean().optional(),
  enableVelocityChecks: z.boolean().optional(),
  enable3DS: z.boolean().optional(),
  mlModelEnabled: z.boolean().optional(),
  mlModelVersion: z.string().optional(),
  mlModelEndpoint: z.string().url().optional(),
});

/**
 * @openapi
 * /api/risk/settings:
 *   get:
 *     tags: [Settings]
 *     summary: Get risk settings
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Risk settings
 */
router.get("/", requireAuth, requireAdmin, async (req, res) => {
  let settings = await prisma.riskSettings.findFirst({
    orderBy: { id: "desc" },
  });
  
  if (!settings) {
    // Create default settings
    settings = await prisma.riskSettings.create({
      data: {},
    });
  }
  
  res.json({ success: true, data: settings });
});

/**
 * @openapi
 * /api/risk/settings:
 *   patch:
 *     tags: [Settings]
 *     summary: Update risk settings
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Settings updated
 */
router.patch("/", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const data = updateSettingsSchema.parse(req.body);
    
    let settings = await prisma.riskSettings.findFirst({
      orderBy: { id: "desc" },
    });
    
    if (!settings) {
      settings = await prisma.riskSettings.create({
        data: {
          ...data,
          createdBy: req.user?.id,
        },
      });
    } else {
      settings = await prisma.riskSettings.update({
        where: { id: settings.id },
        data: {
          ...data,
          updatedBy: req.user?.id,
        },
      });
    }
    
    res.json({ success: true, data: settings });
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

export default router;
