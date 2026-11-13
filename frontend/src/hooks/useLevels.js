import { useEffect, useState } from 'react'
import * as postsApi from '../api/posts.js'
import { getErrorMessage } from '../api/axios.js'

// Los niveles casi nunca cambian: se piden una sola vez y se comparten entre todos los selectores.
let levelsPromise = null

// → { levels: [{ id, name }], error }
export function useLevels() {
  const [levels, setLevels] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    levelsPromise ??= postsApi.getLevels()
    levelsPromise
      .then((data) => {
        if (!cancelled) setLevels(data)
      })
      .catch((err) => {
        levelsPromise = null // permite reintentar la próxima vez
        if (!cancelled) setError(getErrorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { levels, error }
}
