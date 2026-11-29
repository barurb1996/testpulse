/**
 * `TRUST_PROXY` is the number of reverse proxies in front of the API (`true` means one, as on Railway or a single
 * nginx). Only that many `X-Forwarded-For` entries, counted from the right, are believed: everything further left
 * is written by the client, who could otherwise pick any address and dodge rate limits and login lockouts.
 */
export function trustedProxyHops(raw: string | undefined): number | false {
  const value = (raw ?? '').trim().toLowerCase()
  if (value === '' || value === 'false' || value === '0') return false
  if (value === 'true') return 1
  if (/^[1-9]\d?$/.test(value)) return Number(value)
  throw new Error('TRUST_PROXY must be "true", "false" or the number of proxies in front of the API')
}

/** Fastify `trustProxy` option: hop 0 is the connecting socket, so trusting hops below `n` believes `n` proxies. */
export function trustProxyOption(raw: string | undefined): false | ((address: string, hop: number) => boolean) {
  const hops = trustedProxyHops(raw)
  return hops === false ? false : (_address, hop) => hop < hops
}
