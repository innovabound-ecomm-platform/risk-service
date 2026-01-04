import { Router } from "express";
import type { Router as RouterType } from "express";
import { ListType, ListEntryType } from "@innovabound-ecomm-platform/risk-db";
import { requireAuth, requireAdmin, AuthenticatedRequest } from "../middleware/auth.js";
import { parsePageParams, paginate } from "../common/http/index.js";
import { z } from "zod";
import { getRiskPrisma } from "../lib/db.js";

const prisma = getRiskPrisma();
const router: RouterType = Router();

// Schemas
const createListEntrySchema = z.object({
  listType: z.enum(["BLOCKLIST", "ALLOWLIST", "GRAYLIST"]),
  entryType: z.enum([
    "IP_ADDRESS", "IP_RANGE", "EMAIL", "EMAIL_DOMAIN",
    "DEVICE_ID", "USER_ID", "CARD_BIN", "CARD_FINGERPRINT",
    "PHONE", "ADDRESS_HASH"
  ]),
  value: z.string().min(1),
  reason: z.string().optional(),
  expiresAt: z.string().datetime().optional(),
  relatedOrderId: z.string().optional(),
  relatedUserId: z.string().optional(),
});

/**
 * @openapi
 * /api/risk/lists:
 *   get:
 *     tags: [Lists]
 *     summary: List block/allow list entries
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: listType
 *         schema:
 *           type: string
 *           enum: [BLOCKLIST, ALLOWLIST, GRAYLIST]
 *       - in: query
 *         name: entryType
 *         schema:
 *           type: string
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
 *         description: Paginated list of entries
 */
router.get("/", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  const { page, pageSize } = parsePageParams(req.query);
  const { listType, entryType } = req.query;
  
  const where: Record<string, unknown> = { isActive: true };
  if (listType) where.listType = listType as ListType;
  if (entryType) where.entryType = entryType as ListEntryType;
  
  const [entries, total] = await Promise.all([
    prisma.listEntry.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
    }),
    prisma.listEntry.count({ where }),
  ]);
  
  res.json(paginate(entries, total, page, pageSize));
});

/**
 * @openapi
 * /api/risk/lists:
 *   post:
 *     tags: [Lists]
 *     summary: Add entry to block/allow list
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
 *               - listType
 *               - entryType
 *               - value
 *     responses:
 *       201:
 *         description: Entry created
 */
router.post("/", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const data = createListEntrySchema.parse(req.body);
    
    const entry = await prisma.listEntry.create({
      data: {
        ...data,
        listType: data.listType as ListType,
        entryType: data.entryType as ListEntryType,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
        addedBy: req.user?.id,
        createdBy: req.user?.id,
      },
    });
    
    res.status(201).json({ success: true, data: entry });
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
 * /api/risk/lists/{id}:
 *   delete:
 *     tags: [Lists]
 *     summary: Remove entry from list (soft delete)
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
 *         description: Entry removed
 */
router.delete("/:id", requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
  const entry = await prisma.listEntry.update({
    where: { uuid: req.params.id },
    data: {
      isActive: false,
      updatedBy: req.user?.id,
    },
  });
  
  res.json({ success: true, data: entry });
});

/**
 * @openapi
 * /api/risk/lists/check:
 *   post:
 *     tags: [Lists]
 *     summary: Check if value is in any list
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
 *               - entryType
 *               - value
 *     responses:
 *       200:
 *         description: Check result
 */
router.post("/check", requireAuth, async (req: AuthenticatedRequest, res) => {
  const { entryType, value } = req.body;
  
  const entry = await prisma.listEntry.findFirst({
    where: {
      entryType: entryType as ListEntryType,
      value,
      isActive: true,
      OR: [
        { expiresAt: null },
        { expiresAt: { gt: new Date() } },
      ],
    },
  });
  
  res.json({
    success: true,
    data: {
      found: !!entry,
      listType: entry?.listType || null,
    },
  });
});

export default router;
