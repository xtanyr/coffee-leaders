import { Router } from 'express';
import prisma from '../prisma';
import { isValidPipRiskForSave, normalizePipRiskHorizons } from '../services/pipRisk';
import { trackedFieldsChanged } from '../services/leaderChanges';

export const router = Router();

const parseRiskPercent = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseManualRisk = (value: unknown): number | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : null;
};

// GET /api/leaders - Get all leaders
router.get('/', async (req, res) => {
  try {
    const leaders = await prisma.leader.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(leaders);
  } catch (error) {
    console.error('Error fetching leaders:', error);
    res.status(500).json({ error: 'Failed to fetch leaders' });
  }
});

// GET /api/leaders/city/:city - Get leaders by city
router.get('/city/:city', async (req, res) => {
  try {
    const { city } = req.params;
    const leaders = await prisma.leader.findMany({
      where: { city },
      orderBy: { createdAt: 'desc' }
    });
    res.json(leaders);
  } catch (error) {
    console.error('Error fetching leaders by city:', error);
    res.status(500).json({ error: 'Failed to fetch leaders' });
  }
});

// GET /api/leaders/stats - Get statistics
router.get('/stats', async (req, res) => {
  try {
    const totalLeaders = await prisma.leader.count();

    const cityStats = await prisma.leader.groupBy({
      by: ['city'],
      _count: {
        id: true,
      },
      orderBy: {
        _count: {
          id: 'desc',
        },
      },
    });

    const stats = {
      totalLeaders,
      statsByCity: cityStats.map((stat: any) => ({
        city: stat.city,
        count: stat._count.id,
      })),
    };

    res.json(stats);
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

// POST /api/leaders - Create new leader
router.post('/', async (req, res) => {
  try {
    const { 
      name, 
      startDate, 
      endDate, 
      birthDate, 
      city, 
      coffeeShop,
      pipName,
      pipEndDate,
      pipSuccessChance,
      manualAttritionRisk,
      manualAttritionRisk6,
      manualAttritionRisk9,
      manualAttritionRisk12
    } = req.body;

    const pipNameValue = typeof pipName === 'string' && pipName.trim() ? pipName : null;
    const pipRiskValue = parseRiskPercent(pipSuccessChance);
    if (!isValidPipRiskForSave(pipNameValue, pipRiskValue)) {
      res.status(400).json({ error: 'Выберите один из уровней риска ухода по итогам ИПВ' });
      return;
    }

    const submittedHorizons = {
      manualAttritionRisk: parseManualRisk(manualAttritionRisk) ?? null,
      manualAttritionRisk6: parseManualRisk(manualAttritionRisk6) ?? null,
      manualAttritionRisk9: parseManualRisk(manualAttritionRisk9) ?? null,
      manualAttritionRisk12: parseManualRisk(manualAttritionRisk12) ?? null,
    };
    const normalizedHorizons = normalizePipRiskHorizons(
      submittedHorizons,
      pipNameValue,
      pipRiskValue,
    );

    const leader = await prisma.$transaction(async (tx) => {
    const created = await tx.leader.create({
      data: {
        name,
        startDate: new Date(startDate),
        endDate: endDate ? new Date(endDate) : null,
        birthDate: new Date(birthDate),
        city,
        coffeeShop,
        pipName: pipNameValue,
        pipEndDate: pipEndDate ? new Date(pipEndDate) : null,
        pipSuccessChance: pipRiskValue,
        ...(pipNameValue
          ? normalizedHorizons
          : {
              ...(manualAttritionRisk !== undefined && { manualAttritionRisk: parseManualRisk(manualAttritionRisk) }),
              ...(manualAttritionRisk6 !== undefined && { manualAttritionRisk6: parseManualRisk(manualAttritionRisk6) }),
              ...(manualAttritionRisk9 !== undefined && { manualAttritionRisk9: parseManualRisk(manualAttritionRisk9) }),
              ...(manualAttritionRisk12 !== undefined && { manualAttritionRisk12: parseManualRisk(manualAttritionRisk12) }),
            }),
      },
    });
    if (trackedFieldsChanged(null, created)) {
      await tx.leaderChange.create({ data: { city: created.city } });
    }
    return created;
    });

    res.status(201).json(leader);
  } catch (error) {
    console.error('Error creating leader:', error);
    res.status(500).json({ error: 'Failed to create leader' });
  }
});

// PUT /api/leaders/:id - Update leader
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      name, 
      startDate, 
      endDate, 
      birthDate, 
      city, 
      coffeeShop,
      pipName,
      pipEndDate,
      pipSuccessChance,
      manualAttritionRisk,
      manualAttritionRisk6,
      manualAttritionRisk9,
      manualAttritionRisk12
    } = req.body;

    const idValue = parseInt(id, 10);
    const existingLeader = await prisma.leader.findUnique({ where: { id: idValue } });
    if (!existingLeader) {
      res.status(404).json({ error: 'Leader not found' });
      return;
    }

    const pipNameValue =
      pipName === undefined
        ? existingLeader.pipName
        : typeof pipName === 'string' && pipName.trim()
          ? pipName
          : null;
    const pipRiskValue = pipSuccessChance === undefined
      ? existingLeader.pipSuccessChance
      : parseRiskPercent(pipSuccessChance);
    if (!isValidPipRiskForSave(
      pipNameValue,
      pipRiskValue,
      existingLeader.pipName,
      existingLeader.pipSuccessChance,
    )) {
      res.status(400).json({ error: 'Выберите один из уровней риска ухода по итогам ИПВ' });
      return;
    }

    const riskHorizonFields = [
      'manualAttritionRisk',
      'manualAttritionRisk6',
      'manualAttritionRisk9',
      'manualAttritionRisk12',
    ] as const;
    const mergedHorizons = Object.fromEntries(
      riskHorizonFields.map((field) => [
        field,
        parseManualRisk(req.body[field]) === undefined
          ? existingLeader[field]
          : parseManualRisk(req.body[field]) ?? null,
      ]),
    ) as {
      manualAttritionRisk: number | null;
      manualAttritionRisk6: number | null;
      manualAttritionRisk9: number | null;
      manualAttritionRisk12: number | null;
    };
    const normalizedHorizons = normalizePipRiskHorizons(
      mergedHorizons,
      pipNameValue,
      pipRiskValue,
    );

    const leader = await prisma.$transaction(async (tx) => {
    // Compare with the row as it is inside the transaction, not with the earlier read.
    const before = await tx.leader.findUnique({ where: { id: idValue } });
    const updated = await tx.leader.update({
      where: { id: idValue },
      data: {
        name,
        startDate: new Date(startDate),
        endDate: endDate ? new Date(endDate) : null,
        birthDate: new Date(birthDate),
        city,
        coffeeShop,
        pipName: pipName !== undefined ? pipNameValue : undefined,
        pipEndDate: pipEndDate !== undefined ? (pipEndDate ? new Date(pipEndDate) : null) : undefined,
        pipSuccessChance: pipSuccessChance !== undefined ? pipRiskValue : undefined,
        ...(pipNameValue
          ? normalizedHorizons
          : {
              ...(manualAttritionRisk !== undefined && { manualAttritionRisk: parseManualRisk(manualAttritionRisk) }),
              ...(manualAttritionRisk6 !== undefined && { manualAttritionRisk6: parseManualRisk(manualAttritionRisk6) }),
              ...(manualAttritionRisk9 !== undefined && { manualAttritionRisk9: parseManualRisk(manualAttritionRisk9) }),
              ...(manualAttritionRisk12 !== undefined && { manualAttritionRisk12: parseManualRisk(manualAttritionRisk12) }),
            }),
      },
    });
    if (trackedFieldsChanged(before, updated)) {
      await tx.leaderChange.create({ data: { city: updated.city } });
    }
    return updated;
    });

    res.json(leader);
  } catch (error) {
    console.error('Error updating leader:', error);
    res.status(500).json({ error: 'Failed to update leader' });
  }
});

// DELETE /api/leaders/:id - Delete leader
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.leader.delete({
      where: { id: parseInt(id) },
    });
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting leader:', error);
    res.status(500).json({ error: 'Failed to delete leader' });
  }
});

export default router;
