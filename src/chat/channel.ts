// A channel's 7TV / BTTV / FFZ emotes straight from each provider's public API, for chat that isn't tied to a VOD
// (vods-core's `loadEmotes` reads the sets the archive saved instead). Twitch badges need a Twitch token, so
// `loadBadges` reads them from the site's backend.
import { defaultFetch, getJson, type Fetch } from '../fetch'
import { EmoteSet, SEVENTV_GLOBAL } from './emotes'
import type { RawBadges, RawThirdPartyEmote } from './types'

export type { Fetch }

export const EMOTE_API = {
  seventvUser: (twitchId: string) => `https://7tv.io/v3/users/twitch/${encodeURIComponent(twitchId)}`,
  seventvGlobal: SEVENTV_GLOBAL,
  bttvUser: (twitchId: string) => `https://api.betterttv.net/3/cached/users/twitch/${encodeURIComponent(twitchId)}`,
  bttvGlobal: 'https://api.betterttv.net/3/cached/emotes/global',
  ffzRoom: (twitchId: string) => `https://api.frankerfacez.com/v1/room/id/${encodeURIComponent(twitchId)}`,
  ffzGlobal: 'https://api.frankerfacez.com/v1/set/global',
} as const

export interface LoadChannelEmotesOptions {
  fetch?: Fetch
  signal?: AbortSignal
  /** Also load each provider's global set (default true). */
  globals?: boolean
}

type FfzSets = { sets?: Record<string, { emoticons?: RawThirdPartyEmote[] }>; default_sets?: number[] }

const ffzEmotes = (body: FfzSets | null, only?: number[]) =>
  Object.entries(body?.sets ?? {})
    .filter(([id]) => !only || only.includes(Number(id)))
    .flatMap(([, s]) => s.emoticons ?? [])

/**
 * A channel's current emotes, by its Twitch user id: the channel's 7TV, FFZ and BTTV sets first, then the global
 * ones. A provider that fails (or doesn't know the channel) is left out rather than failing chat.
 */
export async function loadChannelEmotes(twitchId: string, opts: LoadChannelEmotesOptions = {}): Promise<EmoteSet> {
  const fetcher = opts.fetch ?? defaultFetch
  const get = <T,>(url: string) => getJson<T>(fetcher, url, { signal: opts.signal })
  const globals = opts.globals ?? true
  const none = Promise.resolve(null)
  const [stvUser, stvGlobal, bttvUser, bttvGlobal, ffzRoom, ffzGlobal] = await Promise.all([
    get<{ emote_set?: { emotes?: RawThirdPartyEmote[] } }>(EMOTE_API.seventvUser(twitchId)),
    globals ? get<{ emotes?: RawThirdPartyEmote[] }>(EMOTE_API.seventvGlobal) : none,
    get<{ channelEmotes?: RawThirdPartyEmote[]; sharedEmotes?: RawThirdPartyEmote[] }>(EMOTE_API.bttvUser(twitchId)),
    globals ? get<RawThirdPartyEmote[]>(EMOTE_API.bttvGlobal) : none,
    get<FfzSets>(EMOTE_API.ffzRoom(twitchId)),
    globals ? get<FfzSets>(EMOTE_API.ffzGlobal) : none,
  ])
  return new EmoteSet()
    .add('7tv', stvUser?.emote_set?.emotes)
    .add('ffz', ffzEmotes(ffzRoom))
    .add('bttv', [...(bttvUser?.channelEmotes ?? []), ...(bttvUser?.sharedEmotes ?? [])])
    .add('7tv', stvGlobal?.emotes)
    .add('ffz', ffzEmotes(ffzGlobal, ffzGlobal?.default_sets))
    .add('bttv', Array.isArray(bttvGlobal) ? bttvGlobal : null)
}

/**
 * A channel's Twitch badges from a backend that passes Helix's through as `{channel, global}` (doomtp-bot's
 * `/api/v2/channels/{login}/badges`). Null when it fails: chat then shows no badge images.
 */
export async function loadBadges(
  url: string,
  opts: Pick<LoadChannelEmotesOptions, 'fetch' | 'signal'> & { credentials?: RequestCredentials } = {},
): Promise<RawBadges | null> {
  const init = { signal: opts.signal, credentials: opts.credentials ?? ('same-origin' as const), headers: { accept: 'application/json' } }
  return getJson<RawBadges>(opts.fetch ?? defaultFetch, url, init)
}
