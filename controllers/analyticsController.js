import { getSolanaAnalytics } from '../services/analyticsService.js';

function parsePositiveInteger(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

async function getSolanaAnalyticsController(req, res, next) {
  const currency = req.query.currency ?? 'usd';
  const page = parsePositiveInteger(req.query.page, 1);
  const perPage = parsePositiveInteger(req.query.perPage, 25);

  if (typeof currency !== 'string' || !/^[a-zA-Z]{2,10}$/.test(currency)) {
    return res.status(400).json({ error: 'currency must be a 2 to 10 letter code, such as usd.' });
  }

  if (page === null) {
    return res.status(400).json({ error: 'page must be a positive integer.' });
  }

  if (perPage === null || perPage > 250) {
    return res.status(400).json({ error: 'perPage must be an integer between 1 and 250.' });
  }

  try {
    const analytics = await getSolanaAnalytics({
      currency: currency.toLowerCase(),
      page,
      perPage,
    });
    return res.status(200).json({ ...analytics, generatedAt: new Date().toISOString() });
  } catch (error) {
    return next(error);
  }
}

export { getSolanaAnalyticsController };
