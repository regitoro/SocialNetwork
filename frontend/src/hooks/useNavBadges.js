import { useFriendRequests } from '../context/FriendRequestsContext.jsx'
import { useChat } from '../context/ChatContext.jsx'
import { useReports } from '../context/ReportsContext.jsx'
import { usePendingUsers } from '../context/PendingUsersContext.jsx'
import { useGroups } from '../context/GroupsContext.jsx'
import { useSports } from '../context/SportsContext.jsx'
import { NAV_BADGES } from '../constants/navigation.js'

// Valor de cada contador del menú (item.badge → número). Lo comparten el Sidebar y la barra inferior del celular.
export function useNavBadges() {
  const { unreadCount: friendRequestsCount } = useFriendRequests()
  const { unreadCount: chatUnreadCount } = useChat()
  const { pendingCount: pendingReportsCount } = useReports()
  const { pendingCount: pendingUsersCount } = usePendingUsers()
  const { unreadCount: groupsUnreadCount } = useGroups()
  const { pendingCount: pendingCourtRequests } = useSports()
  return {
    [NAV_BADGES.FRIEND_REQUESTS]: friendRequestsCount,
    [NAV_BADGES.CHAT]: chatUnreadCount,
    [NAV_BADGES.ADMIN]: pendingReportsCount + pendingUsersCount,
    [NAV_BADGES.GROUPS]: groupsUnreadCount,
    [NAV_BADGES.SPORTS]: pendingCourtRequests,
  }
}
