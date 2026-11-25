import { Link } from 'react-router-dom'
import { MENTION_REGEX, cleanMention } from '../../constants/mentions.js'
import { profilePath } from '../../constants/users.js'

// Texto de un usuario (comentarios...) que respeta los saltos de línea y parte las palabras largas.
// Los @usuario que vienen en mentions ([{ id, username }], los usuarios que existen según el backend) se convierten
// en enlaces a su perfil; un @ de alguien que no existe se queda como texto normal.
// <RichText text={comment.content} mentions={comment.mentions} className="text-sm text-gray-800" />
function RichText({ text, mentions = [], className = '' }) {
  const known = new Set(mentions.map((mention) => mention.username))
  const parts = []
  let last = 0

  if (known.size > 0) {
    for (const match of text.matchAll(MENTION_REGEX)) {
      const name = cleanMention(match[1])
      if (!known.has(name)) continue
      const start = match.index // posición del @ (el lookbehind no ocupa caracteres)
      parts.push(text.slice(last, start))
      parts.push(
        <Link key={start} to={profilePath(name)} className="font-semibold text-primary hover:underline">
          @{name}
        </Link>,
      )
      last = start + 1 + name.length
    }
  }
  parts.push(text.slice(last))

  return <p className={`break-words whitespace-pre-wrap ${className}`}>{parts}</p>
}

export default RichText
