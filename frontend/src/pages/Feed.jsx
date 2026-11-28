import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BadgeCheck, Search, UserRoundPlus, UsersRound } from 'lucide-react'
import * as postsApi from '../api/posts.js'
import * as friendsApi from '../api/friends.js'
import { useFeed } from '../hooks/useFeed.js'
import {
  FEED_FILTERS,
  FEED_FILTER_OPTIONS,
  FEED_FILTER_PARAM,
  feedFilterFromParam,
  postMatchesFeedFilter,
} from '../constants/posts.js'
import { requestUserSearchFocus } from '../utils/userSearchFocus.js'
import PageHeader from '../components/PageHeader.jsx'
import PostComposer from '../components/posts/PostComposer.jsx'
import PostList from '../components/posts/PostList.jsx'
import HighlightedNotice from '../components/notices/HighlightedNotice.jsx'
import UpcomingEvents from '../components/calendar/UpcomingEvents.jsx'
import RecentNoticesWidget from '../components/feed/RecentNoticesWidget.jsx'
import FriendsWidget from '../components/feed/FriendsWidget.jsx'
import QuickLinksWidget from '../components/feed/QuickLinksWidget.jsx'
import SegmentedControl from '../components/ui/SegmentedControl.jsx'
import Toast from '../components/ui/Toast.jsx'
import { useMediaQuery } from '../hooks/useMediaQuery.js'

// Desde xl el Feed tiene columna de widgets a la derecha (antes, los widgets extra no se cargan)
const WIDE_QUERY = '(min-width: 80rem)'
// Filtros del Feed como texto solo (en el control segmentado los íconos sobran)
const FILTER_OPTIONS = FEED_FILTER_OPTIONS.map(({ id, label }) => ({ id, label }))

// Estado vacío de cada filtro (el de "Todos" es el que trae PostList por defecto)
const EMPTY_NO_FRIENDS = {
  icon: UserRoundPlus,
  title: 'Aún no tienes amigos. Busca personas para conectar.',
  action: { label: 'Buscar personas', icon: Search, onClick: requestUserSearchFocus },
}
const EMPTY_FRIENDS = { icon: UsersRound, title: 'Tus amigos aún no han publicado nada.' }
const EMPTY_OFFICIAL = { icon: BadgeCheck, title: 'No hay publicaciones oficiales por ahora.' }

// Feed general. Layout (ver DESIGN.md → Feed):
// - xl+: dos columnas. A la izquierda (máx. 680px, para que el texto se lea bien) el composer, los filtros
//   (Todos · Amigos · Oficial) y las publicaciones con scroll infinito; a la derecha los widgets (aviso importante,
//   próximos eventos, noticias, amigos y accesos rápidos). En pantallas muy anchas los widgets van en dos
//   columnas (bento) para no dejar huecos.
// - Menos de xl: el aviso importante y los próximos eventos van ARRIBA del composer (abajo no se verían nunca: la
//   lista no termina) y los demás widgets no se muestran (sus secciones están en el menú).
// - El filtro vive en la URL (?filtro=amigos | oficial), así se conserva al recargar o al volver atrás.
// - Toda la lógica de la lista vive en useFeed (que reinicia la lista y cancela la petición anterior al cambiar de
//   filtro); la lista (tarjetas, carga, error, vacío) en PostList.
function Feed() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filter = feedFilterFromParam(searchParams.get(FEED_FILTER_PARAM))

  // Un post recién publicado solo se agrega a la lista si corresponde al filtro activo
  const accepts = useCallback((post) => postMatchesFeedFilter(post, filter), [filter])
  const feed = useFeed(postsApi.getFeed, { filter, accepts })

  // Aviso "Publicado. Cámbiate a Todos para verlo" (id: para reiniciar su tiempo con cada publicación)
  const [hiddenPostToast, setHiddenPostToast] = useState(null)
  const closeToast = useCallback(() => setHiddenPostToast(null), [])

  const changeFilter = useCallback(
    (id) => {
      const option = FEED_FILTER_OPTIONS.find((o) => o.id === id)
      setSearchParams(option?.param ? { [FEED_FILTER_PARAM]: option.param } : {}, { replace: true })
    },
    [setSearchParams],
  )

  const handleCreate = async (data, options) => {
    const post = await feed.createPost(data, options)
    if (!postMatchesFeedFilter(post, filter)) setHiddenPostToast({ id: post.id })
    return post
  }

  const showAll = () => {
    closeToast()
    changeFilter(FEED_FILTERS.ALL)
  }

  // Amigos sin publicaciones: ¿no tiene amigos o sus amigos no han publicado? Se pregunta solo si la lista quedó
  // vacía (una petición con limit 1). Si falla, se muestra el mensaje de "aún no han publicado".
  const needsFriendsCheck = filter === FEED_FILTERS.FRIENDS && feed.isEmpty
  const [hasFriends, setHasFriends] = useState(null)
  useEffect(() => {
    if (!needsFriendsCheck) return
    let cancelled = false
    friendsApi.getFriends({ limit: 1 }).then(
      (data) => !cancelled && setHasFriends(data.friends.length > 0),
      () => !cancelled && setHasFriends(true),
    )
    return () => {
      cancelled = true
    }
  }, [needsFriendsCheck])

  let empty
  if (filter === FEED_FILTERS.FRIENDS) empty = hasFriends === false ? EMPTY_NO_FRIENDS : EMPTY_FRIENDS
  else if (filter === FEED_FILTERS.OFFICIAL) empty = EMPTY_OFFICIAL
  // Mientras no se sabe si tiene amigos, no se muestra ningún mensaje (así no cambia de uno a otro)
  const listFeed = needsFriendsCheck && hasFriends === null ? { ...feed, isEmpty: false } : feed

  const isWide = useMediaQuery(WIDE_QUERY)

  return (
    <>
      <PageHeader title="Feed" description="Lo más reciente de tu comunidad universitaria." />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,680px)_minmax(300px,1fr)] xl:items-start">
        {/* Widgets: arriba del feed en celular y tablet, columna derecha desde xl */}
        {isWide ? (
          // Columnas CSS: se balancean solas aunque falte algún widget (p. ej. sin eventos próximos), sin huecos
          <aside
            aria-label="Resumen"
            className="order-last gap-4 min-[1700px]:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid"
          >
            <HighlightedNotice />
            <UpcomingEvents />
            <RecentNoticesWidget />
            <FriendsWidget />
            <QuickLinksWidget />
          </aside>
        ) : (
          // Celular y tablet: solo lo urgente, arriba (en tablet, lado a lado; si hay uno solo, ocupa todo)
          <aside aria-label="Resumen" className="grid gap-4 empty:hidden md:auto-cols-fr md:grid-flow-col">
            <HighlightedNotice />
            <UpcomingEvents />
          </aside>
        )}

        <div className="min-w-0">
          <PostComposer onSubmit={handleCreate} />
          <SegmentedControl
            options={FILTER_OPTIONS}
            value={filter}
            onChange={changeFilter}
            label="Filtrar publicaciones"
            className="mt-6 mb-4"
          />
          <PostList feed={listFeed} empty={empty} />
        </div>
      </div>

      {hiddenPostToast && (
        <Toast key={hiddenPostToast.id} onClose={closeToast}>
          <span className="min-w-0 flex-1 text-sm font-medium text-gray-900">Publicado. Cámbiate a Todos para verlo</span>
          <button
            type="button"
            onClick={showAll}
            className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-link hover:bg-primary/10"
          >
            Ver en Todos
          </button>
        </Toast>
      )}
    </>
  )
}

export default Feed
