import { useEffect, useState } from 'react'

// 'light' or 'dark', following the class the ThemeToggle puts on <html>. Updates when the user switches.
const read = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')

export default function useTheme() {
  const [theme, setTheme] = useState(read)
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(read()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
    return () => observer.disconnect()
  }, [])
  return theme
}
