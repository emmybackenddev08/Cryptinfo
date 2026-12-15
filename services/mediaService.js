import getMarkets, { getCoinInsights, getCoinNews } from './coingeckoService.js';
import { getAnalystCommentary } from './mediaCommentaryService.js';

const solanaCoinId = 'solana';

function toFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sumField(records, field) {
  const values = records.map((record) => toFiniteNumber(record[field])).filter((value) => value !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
}

function mapArticle(article, fallbackType) {
  return {
    type: fallbackType,
    title: article.title,
    url: article.url,
    imageUrl: article.image ?? null,
    author: article.author ?? null,
    publisher: article.source_name ?? 'Unknown publisher',
    publishedAt: article.posted_at ?? null,
    relatedCoinIds: Array.isArray(article.related_coin_ids) ? article.related_coin_ids : [],
    summary: null,
  };
}

function mapMediaSection(result, source, mapper) {
  if (result.status === 'rejected') {
    return {
      source,
      status: 'unavailable',
      error: result.reason.publicMessage || 'This media source is temporarily unavailable.',
      retrievedAt: null,
      items: [],
    };
  }

  return {
    source,
    status: 'available',
    retrievedAt: result.value.retrievedAt,
    items: result.value.data.map(mapper),
  };
}

async function getSolanaMedia({ currency, page, perPage }) {
  const marketPerPage = 25;
  const results = await Promise.allSettled([
    getMarkets({
      currency,
      page: 1,
      perPage: marketPerPage,
      category: 'solana-ecosystem',
    }),
    getCoinNews({ coinId: solanaCoinId, page, perPage, type: 'news' }),
    getCoinNews({ coinId: solanaCoinId, page, perPage, type: 'guides' }),
    getCoinInsights({ coinId: solanaCoinId, page, perPage }),
    getAnalystCommentary({ limit: 5, coinId: solanaCoinId }),
  ]);

  const [marketResult, newsResult, articlesResult, insightsResult, commentaryResult] = results;
  if (marketResult.status === 'rejected') throw marketResult.reason;
  if (commentaryResult.status === 'rejected') throw commentaryResult.reason;

  const marketData = marketResult.value.data;
  const priceChanges = marketData
    .map((record) => toFiniteNumber(record.price_change_percentage_24h))
    .filter((value) => value !== null);

  return {
    source: 'CoinGecko',
    assembledAt: new Date().toISOString(),
    marketContext: {
      currency,
      category: 'solana-ecosystem',
      retrievedAt: marketResult.value.retrievedAt,
      tokenCount: marketData.length,
      totalMarketCap: sumField(marketData, 'market_cap'),
      totalVolume24h: sumField(marketData, 'total_volume'),
      averagePriceChange24h: priceChanges.length
        ? priceChanges.reduce((sum, value) => sum + value, 0) / priceChanges.length
        : null,
      topAssets: marketData.slice(0, 10).map((record) => ({
        id: record.id,
        name: record.name,
        symbol: record.symbol,
        currentPrice: record.current_price,
        marketCap: record.market_cap,
        totalVolume24h: record.total_volume,
        priceChange24h: record.price_change_percentage_24h ?? null,
      })),
    },
    news: mapMediaSection(newsResult, 'CoinGecko News', (item) => mapArticle(item, 'news')),
    articles: mapMediaSection(articlesResult, 'CoinGecko Guides', (item) => mapArticle(item, 'guide')),
    analystCommentary: {
      authoredByCryptInfo: {
        source: 'CryptInfo editorial submissions',
        attributionNote: 'Author details are supplied by the CryptInfo editor who published the commentary.',
        items: commentaryResult.value.map((item) => ({
          id: item._id,
          type: 'cryptinfo_commentary',
          title: item.title,
          summary: item.content,
          author: { name: item.authorName, role: item.authorRole },
          publisher: 'CryptInfo',
          publishedAt: item.publishedAt,
          relatedCoinIds: item.relatedCoinIds,
          fingerprint: item.fingerprint,
          copyrightNotice: item.copyrightNotice,
          license: item.license,
          sourceLinks: item.sourceLinks,
          solanaRegistration: item.solanaTransactionSignature
            ? {
                cluster: item.solanaCluster,
                transactionSignature: item.solanaTransactionSignature,
                explorerUrl: `https://explorer.solana.com/tx/${item.solanaTransactionSignature}?cluster=devnet`,
              }
            : null,
        })),
      },
      providerInsights: {
        ...mapMediaSection(insightsResult, 'CoinGecko Insights', (item) => ({
        type: 'provider_insight',
        title: item.title,
        summary: item.description,
        author: null,
        publisher: 'CoinGecko Insights',
        publishedAt: item.posted_at ?? null,
        relatedCoinIds: Array.isArray(item.related_coin_ids) ? item.related_coin_ids : [],
        })),
        attributionNote: 'These provider-published insights do not include a named analyst byline.',
      },
    },
  };
}

export { getSolanaMedia };
