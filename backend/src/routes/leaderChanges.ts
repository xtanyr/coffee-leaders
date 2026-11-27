import { Router } from 'express';
import prisma from '../prisma';

export const router = Router();

const RECENT_LIMIT = 5;

// GET /api/leader-changes?city=... - the latest changes of tracked leader fields in a city
router.get('/', async (req, res) => {
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
  if (!city) {
    res.status(400).json({ error: 'City is required' });
    return;
  }
  try {
    const entries = await prisma.leaderChange.findMany({
      where: { city },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: RECENT_LIMIT,
    });
    res.json(entries);
  } catch (error) {
    console.error('Error fetching leader changes:', error);
    res.status(500).json({ error: 'Failed to fetch leader changes' });
  }
});

export default router;
