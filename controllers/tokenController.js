import { getCoinDetails } from '../services/coingeckoService.js';

function cleanDescription(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function getTokenDetails(req, res, next) {
  const coinId = req.params.id;
  const currencyValue = req.query.currency ?? 'usd';

  if (!/^[a-z\d-]{1,100}$/i.test(coinId)) {
    return res.status(400).json({ error: 'Token id must contain only letters, numbers, and hyphens.' });
  }

  if (typeof currencyValue !== 'string' || !/^[a-zA-Z]{2,10}$/.test(currencyValue)) {
    return res.status(400).json({ error: 'currency must be a 2 to 10 letter code, such as usd.' });
  }

  const currency = currencyValue.toLowerCase();

  try {
    const coinResult = await getCoinDetails(coinId);
    const coin = coinResult.data;
    const marketData = coin.market_data ?? {};
    const currencyValueFor = (field) => marketData[field]?.[currency] ?? null;

    return res.status(200).json({
      source: 'CoinGecko',
      retrievedAt: coinResult.retrievedAt,
      data: {
        id: coin.id,
        name: coin.name,
        symbol: coin.symbol,
        currency,
        description: cleanDescription(coin.description?.en),
        homepage: coin.links?.homepage?.find(Boolean) ?? null,
        blockchainExplorers: coin.links?.blockchain_site?.filter(Boolean) ?? [],
        marketCapRank: coin.market_cap_rank ?? null,
        currentPrice: currencyValueFor('current_price'),
        marketCap: currencyValueFor('market_cap'),
        totalVolume24h: currencyValueFor('total_volume'),
        priceChange24h: marketData.price_change_percentage_24h ?? null,
        allTimeHigh: currencyValueFor('ath'),
        allTimeLow: currencyValueFor('atl'),
        lastUpdated: marketData.last_updated ?? coin.last_updated ?? null,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export { getTokenDetails };
