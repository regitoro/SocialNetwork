// Menciones (@usuario) en comentarios. MISMA regla que el backend (extractMentions en libs/engagement.js):
// un @ que no va pegado a una letra o número seguido de letras, números, "_", "." o "-"; los puntos y guiones
// del final no cuentan ("gracias @ana." → "ana").
export const MENTION_REGEX = /(?<![\p{L}\p{N}_@])@([\p{L}\p{N}_.-]+)/gu

// Un username que se puede mencionar (los que tienen espacios u otros símbolos no se reconocerían)
const MENTIONABLE = /^[\p{L}\p{N}_.-]*[\p{L}\p{N}_]$/u
export const isMentionable = (username) => MENTIONABLE.test(username)

// "ana." → "ana": quita los puntos y guiones del final, igual que el backend
export const cleanMention = (name) => name.replace(/[.-]+$/, '')

// Autocompletado: se buscan usuarios a partir de 2 letras después del @ (como el buscador del Navbar)
export const MENTION_SEARCH_MIN = 2

// El @usuario que va al inicio de una respuesta
export const mentionPrefix = (username) => `@${username} `
