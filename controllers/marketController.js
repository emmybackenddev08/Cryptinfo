import getMarkets from '../services/coingeckoService.js';

function getPositiveInteger(value, defaultValue) {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return null;
  }

  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

async function sendMarketData(req, res, next, category = null) {
  const currency = req.query.currency ?? 'usd';
  const page = getPositiveInteger(req.query.page, 1);
  const perPage = getPositiveInteger(req.query.perPage, 100);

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
    const marketResult = await getMarkets({ currency: currency.toLowerCase(), page, perPage, category });
    const data = marketResult.data;

    return res.status(200).json({
      source: 'CoinGecko',
      category,
      retrievedAt: marketResult.retrievedAt,
      count: data.length,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

function getMarketData(req, res, next) {
  return sendMarketData(req, res, next);
}

function getSolanaMarketData(req, res, next) {
  return sendMarketData(req, res, next, 'solana-ecosystem');
}

export { getSolanaMarketData };
export default getMarketData;
