import * as postsApi from '../api/posts.js'
import { useFeed } from '../hooks/useFeed.js'
import PageHeader from '../components/PageHeader.jsx'
import PostComposer from '../components/posts/PostComposer.jsx'
import PostList from '../components/posts/PostList.jsx'
import HighlightedNotice from '../components/notices/HighlightedNotice.jsx'
import UpcomingEvents from '../components/calendar/UpcomingEvents.jsx'

// Feed general: aviso importante (si hay), próximos eventos (si hay), composer y publicaciones debajo con scroll
// infinito.
// Toda la lógica vive en useFeed; la lista (tarjetas, carga, error, vacío) en PostList.
function Feed() {
  const feed = useFeed(postsApi.getFeed)

  return (
    <>
      <PageHeader title="Feed" />
      <HighlightedNotice />
      <UpcomingEvents />
      <PostComposer onSubmit={feed.createPost} />
      <div className="mt-6">
        <PostList feed={feed} />
      </div>
    </>
  )
}

export default Feed
