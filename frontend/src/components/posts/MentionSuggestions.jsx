import Avatar from '../ui/Avatar.jsx'
import UserName from '../ui/UserName.jsx'

// Lista de usuarios sugeridos al escribir @ (la maneja useMentionAutocomplete). Va encima de la caja de texto: su
// contenedor debe ser "relative". onMouseDown con preventDefault: elegir con el mouse no le quita el foco al texto.
// - mention: lo que devuelve useMentionAutocomplete; listId: id del listbox (para aria-controls del textarea).
function MentionSuggestions({ mention, listId }) {
  if (!mention.open) return null

  return (
    <ul
      id={listId}
      role="listbox"
      aria-label="Usuarios para mencionar"
      className="absolute bottom-full left-0 z-20 mb-1 max-h-60 w-full max-w-xs overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface py-1 shadow-[var(--shadow-float)]"
    >
      {mention.users.map((user, index) => (
        <li
          key={user.id}
          id={`${listId}-${index}`}
          role="option"
          aria-selected={index === mention.activeIndex}
          onMouseDown={(event) => {
            event.preventDefault()
            mention.select(user)
          }}
          onMouseEnter={() => mention.setActiveIndex(index)}
          className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 ${index === mention.activeIndex ? 'bg-primary-light' : ''}`}
        >
          <Avatar name={user.full_name || user.username} src={user.avatar_url} size="xs" />
          <UserName user={user} link={false} className="max-w-full" />
          <span className="ml-auto shrink-0 text-xs text-gray-500">{user.role}</span>
        </li>
      ))}
    </ul>
  )
}

export default MentionSuggestions
