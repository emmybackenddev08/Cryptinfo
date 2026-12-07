import { getSolanaMedia } from '../services/mediaService.js';

function parsePositiveInteger(value, fallback, maxValue) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= maxValue ? number : null;
}

async function getSolanaMediaController(req, res, next) {
  const currency = req.query.currency ?? 'usd';
  const page = parsePositiveInteger(req.query.page, 1, 20);
  const perPage = parsePositiveInteger(req.query.perPage, 10, 20);

  if (typeof currency !== 'string' || !/^[a-zA-Z]{2,10}$/.test(currency)) {
    return res.status(400).json({ error: 'currency must be a 2 to 10 letter code, such as usd.' });
  }
  if (page === null) {
    return res.status(400).json({ error: 'page must be an integer between 1 and 20.' });
  }
  if (perPage === null) {
    return res.status(400).json({ error: 'perPage must be an integer between 1 and 20.' });
  }

  try {
    const result = await getSolanaMedia({
      currency: currency.toLowerCase(),
      page,
      perPage,
    });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

export { getSolanaMediaController };
