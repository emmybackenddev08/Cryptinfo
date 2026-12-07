import MarketSnapshot from '../models/marketSnapshot.js';

function toFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function summarizeMarketData(records) {
  const validRecords = records.filter((record) => record && typeof record === 'object');
  const marketCaps = validRecords.map((record) => toFiniteNumber(record.market_cap)).filter((value) => value !== null);
  const volumes = validRecords.map((record) => toFiniteNumber(record.total_volume)).filter((value) => value !== null);
  const priceChanges = validRecords
    .map((record) => toFiniteNumber(record.price_change_percentage_24h))
    .filter((value) => value !== null);

  const movers = validRecords
    .map((record) => ({
      id: record.id,
      name: record.name,
      symbol: record.symbol,
      currentPrice: record.current_price,
      marketCap: record.market_cap,
      change24h: toFiniteNumber(record.price_change_percentage_24h),
    }))
    .filter((record) => record.change24h !== null)
    .sort((a, b) => b.change24h - a.change24h);

  return {
    tokenCount: validRecords.length,
    totalMarketCap: marketCaps.length
      ? marketCaps.reduce((total, value) => total + value, 0)
      : null,
    totalVolume24h: volumes.length
      ? volumes.reduce((total, value) => total + value, 0)
      : null,
    averagePriceChange24h: priceChanges.length
      ? priceChanges.reduce((total, value) => total + value, 0) / priceChanges.length
      : null,
    topGainers: movers.filter((record) => record.change24h > 0).slice(0, 5),
    topLosers: movers.filter((record) => record.change24h < 0).slice(-5).reverse(),
  };
}

async function getSolanaAnalytics({ currency, page, perPage }) {
  const filter = { category: 'solana-ecosystem', currency, page, perPage };
  const [snapshots, snapshotCount] = await Promise.all([
    MarketSnapshot.find(filter)
      .select('source category currency page perPage count retrievedAt marketData')
      .sort({ retrievedAt: -1 })
      .limit(2)
      .lean(),
    MarketSnapshot.countDocuments(filter),
  ]);

  if (snapshots.length === 0) {
    return {
      source: 'CryptInfo snapshots from CoinGecko',
      category: 'solana-ecosystem',
      currency,
      snapshotCount,
      latestSnapshot: null,
      previousSnapshot: null,
      summary: null,
      changeSincePrevious: null,
    };
  }

  const latest = snapshots[0];
  const previous = snapshots[1] ?? null;
  const summary = summarizeMarketData(latest.marketData);
  const previousSummary = previous ? summarizeMarketData(previous.marketData) : null;
  const marketCapChange = Number.isFinite(summary.totalMarketCap)
    && Number.isFinite(previousSummary?.totalMarketCap)
    && previousSummary.totalMarketCap > 0
    ? ((summary.totalMarketCap - previousSummary.totalMarketCap) / previousSummary.totalMarketCap) * 100
    : null;

  return {
    source: 'CryptInfo snapshots from CoinGecko',
    category: latest.category,
    currency,
    snapshotCount,
    latestSnapshot: {
      id: latest._id,
      retrievedAt: latest.retrievedAt,
      tokenCount: latest.count,
    },
    previousSnapshot: previous
      ? { id: previous._id, retrievedAt: previous.retrievedAt, tokenCount: previous.count }
      : null,
    summary,
    changeSincePrevious: previous
      ? {
          totalMarketCapPercent: marketCapChange,
          previousTotalMarketCap: previousSummary.totalMarketCap,
        }
      : null,
  };
}

export { getSolanaAnalytics };
