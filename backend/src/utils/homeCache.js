const cache = new Map();

const withCache = async (key, ttlMs, fetcher) => {
  const hit = cache.get(key);

  if (hit && hit.expires > Date.now()) {
    return hit.data;
  }

  const data = await fetcher();

  if (cache.size > 200) cache.clear();

  cache.set(key, {
    data,
    expires: Date.now() + ttlMs,
  });

  return data;
};

const invalidateHomeCache = () => {
  cache.clear();
};

export { withCache, invalidateHomeCache };