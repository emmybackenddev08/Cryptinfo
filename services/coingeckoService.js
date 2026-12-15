import axios from 'axios';
import { getCached, setCached } from '../utils/cache.js';

const cacheTtlMs = 60_000;

function createServiceError(message, status) {
  const error = new Error(message);
  error.status = status;
  error.publicMessage = message;
  return error;
}

function getCoingeckoConfig() {
  const apiKey = process.env.COINGECKO_API_KEY;
  const rawBaseUrl = process.env.COINGECKO_API_URL?.trim();

  if (!rawBaseUrl) {
    throw createServiceError('CoinGecko API URL is not configured.', 503);
  }

  const baseUrl = rawBaseUrl.replace(/\/$/, '');

  if (!apiKey) {
    throw createServiceError('CoinGecko API key is not configured.', 503);
  }

  let apiHost;
  try {
    apiHost = new URL(baseUrl).hostname;
  } catch {
    throw createServiceError('CoinGecko API URL is invalid.', 503);
  }

  const apiKeyHeader = apiHost === 'pro-api.coingecko.com'
    ? 'x-cg-pro-api-key'
    : 'x-cg-demo-api-key';

  return { apiKey, apiKeyHeader, baseUrl };
}

async function requestCoingecko(path, params, cacheKey, { fresh = false } = {}) {
  const { apiKey, apiKeyHeader, baseUrl } = getCoingeckoConfig();
  const fullCacheKey = `${baseUrl}:${cacheKey}`;
  const cached = fresh ? undefined : getCached(fullCacheKey);
  if (cached !== undefined) return cached;

  try {
    const response = await axios.get(`${baseUrl}${path}`, {
      params,
      headers: { [apiKeyHeader]: apiKey },
      timeout: 10_000,
    });

    const result = {
      data: response.data,
      retrievedAt: new Date().toISOString(),
    };
    setCached(fullCacheKey, result, cacheTtlMs);
    return result;
  } catch (error) {
    const isMediaEndpoint = path === '/news' || path === '/insights';

    if (isMediaEndpoint && [401, 403, 404].includes(error.response?.status)) {
      throw createServiceError(
        'CoinGecko News and Insights require an Analyst API plan or higher and the Pro API URL.',
        403
      );
    }

    if (error.response?.status === 404) {
      throw createServiceError('The requested resource was not found on CoinGecko.', 404);
    }

    if (error.response?.status === 401 || error.response?.status === 403) {
      throw createServiceError('CoinGecko rejected the API key. Check the key and API plan.', 502);
    }

    if (error.response?.status === 429) {
      throw createServiceError('CoinGecko rate limit reached. Try again later.', 503);
    }

    throw createServiceError('Could not retrieve data from CoinGecko.', 502);
  }
}

async function getMarkets({ currency, page, perPage, category, fresh = false }) {
  const params = {
    vs_currency: currency,
    order: 'market_cap_desc',
    per_page: perPage,
    page,
    sparkline: false,
    ...(category ? { category } : {}),
  };
  const cacheKey = `markets:${JSON.stringify(params)}`;
  const result = await requestCoingecko('/coins/markets', params, cacheKey, { fresh });

  if (!Array.isArray(result.data)) {
    throw createServiceError('CoinGecko returned an unexpected market-data response.', 502);
  }

  return result;
}

async function getCoinDetails(coinId) {
  const params = {
    localization: false,
    tickers: false,
    market_data: true,
    community_data: false,
    developer_data: false,
    sparkline: false,
  };
  return requestCoingecko(
    `/coins/${encodeURIComponent(coinId)}`,
    params,
    `coin:${coinId}`
  );
}

async function getCoinNews({ coinId, page, perPage, type }) {
  const params = {
    coin_id: coinId,
    language: 'en',
    page,
    per_page: perPage,
    type,
  };
  const result = await requestCoingecko(
    '/news',
    params,
    `news:${JSON.stringify(params)}`
  );

  if (!Array.isArray(result.data)) {
    throw createServiceError('CoinGecko returned an unexpected news response.', 502);
  }
  return result;
}

async function getCoinInsights({ coinId, page, perPage }) {
  const params = { coin_id: coinId, page, per_page: perPage };
  const result = await requestCoingecko(
    '/insights',
    params,
    `insights:${JSON.stringify(params)}`
  );

  if (!Array.isArray(result.data)) {
    throw createServiceError('CoinGecko returned an unexpected insights response.', 502);
  }
  return result;
}

export { getCoinDetails, getCoinInsights, getCoinNews };
export default getMarkets;
