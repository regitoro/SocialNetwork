import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FileText, Lock, RefreshCw, UserX } from 'lucide-react'
import * as usersApi from '../api/users.js'
import { FRIENDSHIP } from '../constants/friends.js'
import { getErrorMessage } from '../api/axios.js'
import { useFeed } from '../hooks/useFeed.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import ProfileHeader from '../components/users/ProfileHeader.jsx'
import EditProfileModal from '../components/users/EditProfileModal.jsx'
import PostList from '../components/posts/PostList.jsx'
import PostComposer from '../components/posts/PostComposer.jsx'
import DelayedSkeleton from '../components/ui/DelayedSkeleton.jsx'
import { displayName } from '../utils/username.js'

// Página /u/:username: perfil público con sus publicaciones.
// key={username}: al pasar de un perfil a otro, todo el estado empieza de cero.
function ProfilePage() {
  const { username } = useParams()
  return <Profile key={username} username={username} />
}

function Profile({ username }) {
  const [profile, setProfile] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | notfound | error
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [postsVersion, setPostsVersion] = useState(0) // al cambiarlo se recargan los posts

  usePageTitle(profile ? displayName(profile) : 'Perfil')

  const applyProfile = useCallback((data) => {
    setProfile(data)
    setStatus('ready')
  }, [])
  const applyError = useCallback((err) => {
    setStatus(err.response?.status === 404 ? 'notfound' : 'error')
    setError(getErrorMessage(err))
  }, [])

  // Primera carga (status ya empieza en 'loading')
  useEffect(() => {
    let cancelled = false
    usersApi.getProfile(username).then(
      (data) => !cancelled && applyProfile(data),
      (err) => !cancelled && applyError(err),
    )
    return () => {
      cancelled = true
    }
  }, [username, applyProfile, applyError])

  const retry = () => {
    setStatus('loading')
    usersApi.getProfile(username).then(applyProfile, applyError)
  }

  // Después de editar: se recargan el encabezado y los posts (para que muestren el avatar nuevo)
  const handleSaved = () => {
    usersApi.getProfile(username).then(applyProfile, () => {})
    setPostsVersion((version) => version + 1)
  }

  // El botón de amistad cambió: se pinta el estado nuevo al momento y luego se recarga el perfil
  // (friends_count y posts_count reales). Si se ganó o se perdió la amistad, cambian los posts visibles.
  const handleFriendshipChange = (result) => {
    const wasFriend = profile.friendship_status === FRIENDSHIP.FRIENDS
    const isFriend = result.friendship_status === FRIENDSHIP.FRIENDS
    setProfile((prev) => ({ ...prev, friendship_status: result.friendship_status, request_id: result.request_id }))
    usersApi.getProfile(username).then(applyProfile, () => {})
    if (wasFriend !== isFriend) setPostsVersion((version) => version + 1)
  }

  // Al publicar desde tu perfil, sube el contador sin recargar
  const handlePostCreated = () => {
    setProfile((prev) => ({ ...prev, posts_count: prev.posts_count + 1 }))
  }

  // Al borrar uno de sus posts desde aquí, baja el contador sin recargar
  const handlePostDeleted = () => {
    setProfile((prev) => ({ ...prev, posts_count: Math.max(prev.posts_count - 1, 0) }))
  }

  // DelayedSkeleton: si el perfil llega rápido, el skeleton no alcanza a parpadear
  if (status === 'loading') {
    return (
      <DelayedSkeleton>
      <div className="animate-pulse rounded-xl border border-gray-200 bg-surface p-5 shadow-sm" aria-busy="true">
        <div className="flex items-center gap-4">
          <div className="size-20 rounded-full bg-gray-200 sm:size-24" />
          <div className="flex-1 space-y-3">
            <div className="h-5 w-40 rounded bg-gray-200" />
            <div className="h-3 w-24 rounded bg-gray-200" />
            <div className="h-3 w-56 rounded bg-gray-200" />
          </div>
        </div>
      </div>
      </DelayedSkeleton>
    )
  }

  if (status === 'notfound') {
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <UserX className="size-12 text-gray-400" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold text-gray-900">Usuario no encontrado</h1>
        <p className="mt-2 text-gray-600">Este usuario no existe o su cuenta no está disponible.</p>
        <Link to="/feed" className="mt-6 rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-dark">
          Volver al inicio
        </Link>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">No se pudo cargar el perfil. {error}</p>
        <button
          type="button"
          onClick={retry}
          className="flex items-center gap-2 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Reintentar
        </button>
      </div>
    )
  }

  // El perfil entra con un fade corto (en lugar de aparecer de golpe)
  return (
    <div className="motion-safe:animate-fade-in">
      <ProfileHeader
        profile={profile}
        onEdit={() => setEditing(true)}
        onFriendshipChange={handleFriendshipChange}
      />

      {isLockedFor(profile) && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-gray-200 bg-surface p-4 text-sm text-gray-700 shadow-sm">
          <Lock className="mt-0.5 size-5 shrink-0 text-gray-500" aria-hidden="true" />
          <p>Esta cuenta es privada. Agrégala como amigo para ver sus publicaciones.</p>
        </div>
      )}

      <h2 className="mt-8 mb-4 text-lg font-semibold text-gray-900">Publicaciones</h2>
      <ProfilePosts
        key={postsVersion}
        username={profile.username}
        empty={emptyStateFor(profile)}
        canPost={profile.is_me}
        onCreated={handlePostCreated}
        onDeleted={handlePostDeleted}
      />

      {profile.is_me && (
        <EditProfileModal open={editing} onClose={() => setEditing(false)} onSaved={handleSaved} />
      )}
    </div>
  )
}

// Cuenta privada de alguien que no es tu amigo: solo ves sus publicaciones Institucionales
function isLockedFor(profile) {
  return !profile.is_me && profile.is_private && profile.friendship_status !== FRIENDSHIP.FRIENDS
}

// Mensaje cuando no hay publicaciones visibles
function emptyStateFor(profile) {
  if (profile.is_me) {
    return { icon: FileText, title: 'Aún no has publicado nada', text: 'Escribe algo arriba para hacer tu primera publicación.' }
  }
  if (isLockedFor(profile)) {
    return {
      icon: Lock,
      title: 'No hay publicaciones visibles',
      text: 'Cuando sean amigos podrás ver sus publicaciones de nivel Amigos.',
    }
  }
  return { icon: FileText, title: 'Aún no hay publicaciones', text: `${displayName(profile)} todavía no ha publicado.` }
}

// Posts del usuario: el mismo useFeed y la misma PostList que el feed general.
// canPost (solo en tu propio perfil, cualquier rol): el mismo PostComposer del Feed arriba de la lista. Publica con
// POST /posts igual que el Feed (con el nivel que elijas); el post nuevo entra arriba de tu lista porque todos tus
// posts se ven en tu perfil, también los Privados.
function ProfilePosts({ username, empty, canPost, onCreated, onDeleted }) {
  const fetchPage = useCallback((options) => usersApi.getUserPosts(username, options), [username])
  const feed = useFeed(fetchPage)

  const handleCreate = async (data, options) => {
    const post = await feed.createPost(data, options)
    onCreated?.(post)
    return post
  }

  return (
    <>
      {canPost && (
        <div className="mb-4">
          <PostComposer onSubmit={handleCreate} />
        </div>
      )}
      <PostList feed={feed} empty={empty} onDeleted={onDeleted} />
    </>
  )
}

export default ProfilePage
